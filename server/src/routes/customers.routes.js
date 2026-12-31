const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, resolvePaymentTenantId } = require('../utils/tenant');
const {
  requireText,
  optionalText,
  parseNumber,
  parseDateOrToday,
  PAYMENT_MODES,
  CUSTOMER_TYPES,
  round2,
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/customers - common customers with yard-scoped OR consolidated credit balances
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customerType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = ['c.is_deleted = 0'];
    const params = [];

    if (search) {
      where.push(`(c.name LIKE ? OR c.phone LIKE ? OR c.company_name LIKE ? OR c.vehicle_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (CUSTOMER_TYPES.includes(customerType)) {
      where.push(`c.customer_type = ?`);
      params.push(customerType);
    }

    const salesWhereParts = ['is_deleted = 0', 'status = "COMPLETED"', 'customer_id IS NOT NULL'];
    const salesParams = [];
    if (!scope.isAllTenants) { salesWhereParts.push('tenant_id = ?'); salesParams.push(scope.tenantId); }
    if (from) { salesWhereParts.push('sale_date >= ?'); salesParams.push(from); }
    if (to) { salesWhereParts.push('sale_date <= ?'); salesParams.push(to); }

    const cpWhereParts = ['is_deleted = 0'];
    const cpParams = [];
    if (!scope.isAllTenants) { cpWhereParts.push('tenant_id = ?'); cpParams.push(scope.tenantId); }
    if (from) { cpWhereParts.push('payment_date >= ?'); cpParams.push(from); }
    if (to) { cpWhereParts.push('payment_date <= ?'); cpParams.push(to); }

    const salesWhere = salesWhereParts.join(' AND ');
    const cpWhere = cpWhereParts.join(' AND ');
    const subParams = [...salesParams, ...cpParams];

    const [rows] = await pool.query(
      `SELECT
         c.id, c.name, c.customer_type, c.company_name, c.phone, c.email, c.address, c.vehicle_number, c.notes, c.is_active, c.created_at,
         COALESCE(s_agg.total_billed, 0) AS total_billed,
         COALESCE(s_agg.total_upfront_paid, 0) AS total_upfront_paid,
         COALESCE(s_agg.sale_count, 0) AS sale_count,
         COALESCE(cp_agg.total_settlement_paid, 0) AS total_settlement_paid,
         COALESCE(cp_agg.payment_count, 0) AS payment_count,
         (COALESCE(s_agg.total_upfront_paid, 0) + COALESCE(cp_agg.total_settlement_paid, 0)) AS total_paid,
         (COALESCE(s_agg.total_billed, 0) - COALESCE(s_agg.total_upfront_paid, 0) - COALESCE(cp_agg.total_settlement_paid, 0)) AS credit_balance
       FROM customers c
       LEFT JOIN (
         SELECT customer_id, SUM(final_amount) AS total_billed, SUM(paid_amount) AS total_upfront_paid, COUNT(*) AS sale_count
         FROM sales
         WHERE ${salesWhere}
         GROUP BY customer_id
       ) s_agg ON s_agg.customer_id = c.id
       LEFT JOIN (
         SELECT customer_id, SUM(amount) AS total_settlement_paid, COUNT(*) AS payment_count
         FROM customer_payments
         WHERE ${cpWhere}
         GROUP BY customer_id
       ) cp_agg ON cp_agg.customer_id = c.id
       WHERE ${where.join(' AND ')}
       ORDER BY c.name ASC`,
      [...subParams, ...params]
    );

    res.json({ customers: rows });
  })
);

// POST /api/customers (Common across all yards)
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Customer name', 180);
    const customerType = String(req.body.customer_type || 'WALK_IN').toUpperCase();
    if (!CUSTOMER_TYPES.includes(customerType)) {
      throw new HttpError(400, 'Customer type must be WALK_IN, REGISTERED, or DRIVER.');
    }
    const companyName = optionalText(req.body.company_name, 200);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const vehicleNumber = optionalText(req.body.vehicle_number, 60);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO customers
       (tenant_id, name, customer_type, company_name, phone, email, address, gst_number, vehicle_number, notes, is_deleted)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0)`,
      [name, customerType, companyName, phone, email, address, vehicleNumber, notes]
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
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM customers WHERE id = ? AND is_deleted = 0`, [customerId]);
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
    const vehicleNumber = optionalText(req.body.vehicle_number, 60);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE customers
       SET name = ?, customer_type = ?, company_name = ?, phone = ?, email = ?, address = ?, vehicle_number = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [name, customerType, companyName, phone, email, address, vehicleNumber, notes, customerId]
    );

    const [rows] = await pool.query(`SELECT * FROM customers WHERE id = ?`, [customerId]);
    res.json({ customer: rows[0] });
  })
);

// DELETE /api/customers/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE customers SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE id = ? AND is_deleted = 0`,
      [req.user.id, customerId]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Customer not found.');
    res.json({ message: 'Customer deleted.' });
  })
);

// GET /api/customers/:id/ledger
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const [customers] = await pool.query(`SELECT * FROM customers WHERE id = ? AND is_deleted = 0`, [customerId]);
    if (!customers.length) throw new HttpError(404, 'Customer not found.');

    const sWhere = ['s.customer_id = ?', 's.is_deleted = 0', getReadTenantScope(req, 's.tenant_id').clause];
    const sParams = [customerId, ...scope.params];
    if (from) { sWhere.push('s.sale_date >= ?'); sParams.push(from); }
    if (to) { sWhere.push('s.sale_date <= ?'); sParams.push(to); }

    const cpWhere = ['cp.customer_id = ?', 'cp.is_deleted = 0', getReadTenantScope(req, 'cp.tenant_id').clause];
    const cpParams = [customerId, ...scope.params];
    if (from) { cpWhere.push('cp.payment_date >= ?'); cpParams.push(from); }
    if (to) { cpWhere.push('cp.payment_date <= ?'); cpParams.push(to); }

    const [sales] = await pool.query(
      `SELECT s.id, s.invoice_number, s.sale_date, s.final_amount, s.paid_amount, s.balance_amount,
              s.payment_mode, s.payment_status, s.is_gst_applied, s.status, u.business_name AS tenant_name
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${sWhere.join(' AND ')}
       ORDER BY s.sale_date DESC, s.id DESC`,
      sParams
    );

    const [payments] = await pool.query(
      `SELECT cp.*, COALESCE(u.business_name, 'Head Office') AS received_by_label
       FROM customer_payments cp
       LEFT JOIN users u ON u.id = cp.tenant_id
       WHERE ${cpWhere.join(' AND ')}
       ORDER BY cp.payment_date DESC, cp.id DESC`,
      cpParams
    );

    const completedSales = sales.filter((s) => s.status === 'COMPLETED');
    const totalBilled = completedSales.reduce((sum, s) => sum + Number(s.final_amount), 0);
    const totalUpfrontPaid = completedSales.reduce((sum, s) => sum + Number(s.paid_amount), 0);
    const totalSettlementPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalPaid = totalUpfrontPaid + totalSettlementPaid;

    res.json({
      customer: customers[0],
      scope_label: scope.isAllTenants ? 'All Yards (Consolidated)' : 'Selected Yard',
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

// POST /api/customers/:id/payments
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const pool = getPool();
    const [customers] = await pool.query(`SELECT id FROM customers WHERE id = ? AND is_deleted = 0`, [customerId]);
    if (!customers.length) throw new HttpError(404, 'Customer not found.');

    const amount = round2(parseNumber(req.body.amount, 'Settlement amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const tenantId = resolvePaymentTenantId(req);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO customer_payments (tenant_id, customer_id, sale_id, payment_date, amount, payment_mode, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, 0)`,
      [tenantId, customerId, paymentDate, amount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM customer_payments WHERE id = ?`, [result.insertId]);
    res.status(201).json({ payment: rows[0] });
  })
);

// PUT /api/customers/payments/:paymentId - edit settlement payment
router.put(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM customer_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Settlement record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only edit settlements recorded by your yard.');
    }

    const amount = round2(parseNumber(req.body.amount, 'Settlement amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date ?? existing[0].payment_date);
    const paymentMode = String(req.body.payment_mode || existing[0].payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const tenantId = req.user.is_super_admin ? resolvePaymentTenantId(req) : existing[0].tenant_id;
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE customer_payments
       SET tenant_id = ?, payment_date = ?, amount = ?, payment_mode = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [tenantId, paymentDate, amount, paymentMode, referenceNo, notes, paymentId]
    );

    const [rows] = await pool.query(`SELECT * FROM customer_payments WHERE id = ?`, [paymentId]);
    res.json({ payment: rows[0] });
  })
);

// DELETE /api/customers/payments/:paymentId (Soft delete)
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT tenant_id FROM customer_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Settlement record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only delete settlements recorded by your yard.');
    }

    await pool.query(
      `UPDATE customer_payments SET is_deleted = 1, deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [req.user.id, paymentId]
    );
    res.json({ message: 'Settlement payment deleted.' });
  })
);

module.exports = router;
