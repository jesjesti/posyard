const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
const {
  requireText,
  optionalText,
  parseNumber,
  parseDateOrToday,
  NON_CREDIT_PAYMENT_MODES,
  CUSTOMER_TYPES,
  round2,
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/customers - list customers with billed, upfront paid, settlement paid, and credit balance
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'c.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customerType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';

    const where = [scope.clause];
    const params = [...scope.params];

    if (search) {
      where.push(`(c.name LIKE ? OR c.phone LIKE ? OR c.company_name LIKE ? OR c.vehicle_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (CUSTOMER_TYPES.includes(customerType)) {
      where.push(`c.customer_type = ?`);
      params.push(customerType);
    }

    const [rows] = await pool.query(
      `SELECT
         c.*,
         u.business_name AS tenant_name,
         COALESCE(s_agg.total_billed, 0) AS total_billed,
         COALESCE(s_agg.total_upfront_paid, 0) AS total_upfront_paid,
         COALESCE(s_agg.sale_count, 0) AS sale_count,
         COALESCE(cp_agg.total_settlement_paid, 0) AS total_settlement_paid,
         COALESCE(cp_agg.payment_count, 0) AS payment_count,
         (COALESCE(s_agg.total_upfront_paid, 0) + COALESCE(cp_agg.total_settlement_paid, 0)) AS total_paid,
         (COALESCE(s_agg.total_billed, 0) - COALESCE(s_agg.total_upfront_paid, 0) - COALESCE(cp_agg.total_settlement_paid, 0)) AS credit_balance
       FROM customers c
       JOIN users u ON u.id = c.tenant_id
       LEFT JOIN (
         SELECT customer_id, SUM(final_amount) AS total_billed, SUM(paid_amount) AS total_upfront_paid, COUNT(*) AS sale_count
         FROM sales
         WHERE status = 'COMPLETED' AND customer_id IS NOT NULL
         GROUP BY customer_id
       ) s_agg ON s_agg.customer_id = c.id
       LEFT JOIN (
         SELECT customer_id, SUM(amount) AS total_settlement_paid, COUNT(*) AS payment_count
         FROM customer_payments
         GROUP BY customer_id
       ) cp_agg ON cp_agg.customer_id = c.id
       WHERE ${where.join(' AND ')}
       ORDER BY c.name ASC`,
      params
    );

    res.json({ customers: rows });
  })
);

// POST /api/customers
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const name = requireText(req.body.name, 'Customer name', 180);
    const customerType = String(req.body.customer_type || 'WALK_IN').toUpperCase();
    if (!CUSTOMER_TYPES.includes(customerType)) {
      throw new HttpError(400, 'Customer type must be WALK_IN, REGISTERED, or DRIVER.');
    }
    const companyName = optionalText(req.body.company_name, 200);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);
    const vehicleNumber = optionalText(req.body.vehicle_number, 60);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO customers
       (tenant_id, name, customer_type, company_name, phone, email, address, gst_number, vehicle_number, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenantId, name, customerType, companyName, phone, email, address, gstNumber, vehicleNumber, notes]
    );

    const [rows] = await pool.query(`SELECT * FROM customers WHERE id = ?`, [result.insertId]);
    res.status(201).json({ customer: rows[0] });
  })
);

// PUT /api/customers/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM customers WHERE id = ? AND ${guard.clause}`, [customerId, ...guard.params]);
    if (!existing.length) throw new HttpError(404, 'Customer not found.');

    const name = requireText(req.body.name, 'Customer name', 180);
    const customerType = String(req.body.customer_type || existing[0].customer_type).toUpperCase();
    if (!CUSTOMER_TYPES.includes(customerType)) {
      throw new HttpError(400, 'Customer type must be WALK_IN, REGISTERED, or DRIVER.');
    }
    const companyName = optionalText(req.body.company_name, 200);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);
    const vehicleNumber = optionalText(req.body.vehicle_number, 60);
    const notes = optionalText(req.body.notes, 1000);
    const isActive = req.body.is_active === undefined ? existing[0].is_active : req.body.is_active ? 1 : 0;

    await pool.query(
      `UPDATE customers
       SET name = ?, customer_type = ?, company_name = ?, phone = ?, email = ?, address = ?,
           gst_number = ?, vehicle_number = ?, notes = ?, is_active = ?
       WHERE id = ? AND ${guard.clause}`,
      [name, customerType, companyName, phone, email, address, gstNumber, vehicleNumber, notes, isActive, customerId, ...guard.params]
    );

    const [rows] = await pool.query(`SELECT * FROM customers WHERE id = ?`, [customerId]);
    res.json({ customer: rows[0] });
  })
);

// DELETE /api/customers/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(`DELETE FROM customers WHERE id = ? AND ${guard.clause}`, [customerId, ...guard.params]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Customer not found.');
    res.json({ message: 'Customer deleted.' });
  })
);

// GET /api/customers/:id/ledger - credit sales + manual settlement history
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const cGuard = getRecordTenantGuard(req, 'c.tenant_id');
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [customers] = await pool.query(
      `SELECT c.*, u.business_name AS tenant_name
       FROM customers c
       JOIN users u ON u.id = c.tenant_id
       WHERE c.id = ? AND ${cGuard.clause}`,
      [customerId, ...cGuard.params]
    );
    if (!customers.length) throw new HttpError(404, 'Customer not found.');

    const [sales] = await pool.query(
      `SELECT id, invoice_number, sale_date, final_amount, paid_amount, balance_amount, payment_mode, payment_status, is_gst_applied, status
       FROM sales
       WHERE customer_id = ? AND ${guard.clause}
       ORDER BY sale_date DESC, id DESC`,
      [customerId, ...guard.params]
    );

    const [payments] = await pool.query(
      `SELECT * FROM customer_payments
       WHERE customer_id = ? AND ${guard.clause}
       ORDER BY payment_date DESC, id DESC`,
      [customerId, ...guard.params]
    );

    const completedSales = sales.filter((s) => s.status === 'COMPLETED');
    const totalBilled = completedSales.reduce((sum, s) => sum + Number(s.final_amount), 0);
    const totalUpfrontPaid = completedSales.reduce((sum, s) => sum + Number(s.paid_amount), 0);
    const totalSettlementPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalPaid = totalUpfrontPaid + totalSettlementPaid;

    res.json({
      customer: customers[0],
      summary: {
        total_billed: round2(totalBilled),
        total_upfront_paid: round2(totalUpfrontPaid),
        total_settlement_paid: round2(totalSettlementPaid),
        total_paid: round2(totalPaid),
        credit_balance: round2(totalBilled - totalPaid),
      },
      sales,
      payments,
    });
  })
);

// POST /api/customers/:id/payments - record manual single-time settlement payment
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [customers] = await pool.query(`SELECT id, tenant_id FROM customers WHERE id = ? AND ${guard.clause}`, [
      customerId,
      ...guard.params,
    ]);
    if (!customers.length) throw new HttpError(404, 'Customer not found.');

    const amount = round2(parseNumber(req.body.amount, 'Settlement amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!NON_CREDIT_PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const saleId = req.body.sale_id ? Number(req.body.sale_id) : null;
    if (saleId !== null) {
      const [saleRows] = await pool.query(
        `SELECT id FROM sales WHERE id = ? AND customer_id = ? AND tenant_id = ?`,
        [saleId, customerId, customers[0].tenant_id]
      );
      if (!saleRows.length) throw new HttpError(400, 'Selected invoice does not belong to this customer.');
    }
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO customer_payments (tenant_id, customer_id, sale_id, payment_date, amount, payment_mode, reference_no, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [customers[0].tenant_id, customerId, saleId, paymentDate, amount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM customer_payments WHERE id = ?`, [result.insertId]);
    res.status(201).json({ payment: rows[0] });
  })
);

// DELETE /api/customers/payments/:paymentId
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(`DELETE FROM customer_payments WHERE id = ? AND ${guard.clause}`, [
      paymentId,
      ...guard.params,
    ]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Settlement record not found.');
    res.json({ message: 'Settlement payment deleted.' });
  })
);

module.exports = router;
