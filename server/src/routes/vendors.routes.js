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
  round2,
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/vendors - list vendors with PO total, paid total, and balance due
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'v.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = [scope.clause];
    const params = [...scope.params];

    if (search) {
      where.push(`(v.name LIKE ? OR v.phone LIKE ? OR v.contact_person LIKE ? OR v.supplied_products LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT
         v.*,
         u.business_name AS tenant_name,
         COALESCE(po_agg.total_purchased, 0) AS total_purchased,
         COALESCE(po_agg.po_count, 0) AS po_count,
         COALESCE(vp_agg.total_paid, 0) AS total_paid,
         COALESCE(vp_agg.payment_count, 0) AS payment_count,
         (COALESCE(po_agg.total_purchased, 0) - COALESCE(vp_agg.total_paid, 0)) AS balance_due
       FROM vendors v
       JOIN users u ON u.id = v.tenant_id
       LEFT JOIN (
         SELECT vendor_id, SUM(total_amount) AS total_purchased, COUNT(*) AS po_count
         FROM purchase_orders
         WHERE status = 'RECEIVED'
         GROUP BY vendor_id
       ) po_agg ON po_agg.vendor_id = v.id
       LEFT JOIN (
         SELECT vendor_id, SUM(amount) AS total_paid, COUNT(*) AS payment_count
         FROM vendor_payments
         GROUP BY vendor_id
       ) vp_agg ON vp_agg.vendor_id = v.id
       WHERE ${where.join(' AND ')}
       ORDER BY v.name ASC`,
      params
    );

    res.json({ vendors: rows });
  })
);

// POST /api/vendors
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const name = requireText(req.body.name, 'Vendor name', 180);
    const contactPerson = optionalText(req.body.contact_person, 150);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);
    const suppliedProducts = optionalText(req.body.supplied_products, 500);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO vendors (tenant_id, name, contact_person, phone, email, address, gst_number, supplied_products, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenantId, name, contactPerson, phone, email, address, gstNumber, suppliedProducts, notes]
    );

    const [rows] = await pool.query(`SELECT * FROM vendors WHERE id = ?`, [result.insertId]);
    res.status(201).json({ vendor: rows[0] });
  })
);

// PUT /api/vendors/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    if (!Number.isInteger(vendorId) || vendorId <= 0) throw new HttpError(400, 'Invalid vendor ID.');

    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM vendors WHERE id = ? AND ${guard.clause}`, [vendorId, ...guard.params]);
    if (!existing.length) throw new HttpError(404, 'Vendor not found.');

    const name = requireText(req.body.name, 'Vendor name', 180);
    const contactPerson = optionalText(req.body.contact_person, 150);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);
    const suppliedProducts = optionalText(req.body.supplied_products, 500);
    const notes = optionalText(req.body.notes, 1000);
    const isActive = req.body.is_active === undefined ? existing[0].is_active : req.body.is_active ? 1 : 0;

    await pool.query(
      `UPDATE vendors
       SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, gst_number = ?, supplied_products = ?, notes = ?, is_active = ?
       WHERE id = ? AND ${guard.clause}`,
      [name, contactPerson, phone, email, address, gstNumber, suppliedProducts, notes, isActive, vendorId, ...guard.params]
    );

    const [rows] = await pool.query(`SELECT * FROM vendors WHERE id = ?`, [vendorId]);
    res.json({ vendor: rows[0] });
  })
);

// DELETE /api/vendors/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(`DELETE FROM vendors WHERE id = ? AND ${guard.clause}`, [vendorId, ...guard.params]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Vendor not found.');
    res.json({ message: 'Vendor deleted.' });
  })
);

// GET /api/vendors/:id/ledger - payout history + purchase orders for a vendor
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [vendors] = await pool.query(
      `SELECT v.*, u.business_name AS tenant_name
       FROM vendors v
       JOIN users u ON u.id = v.tenant_id
       WHERE v.id = ? AND ${getRecordTenantGuard(req, 'v.tenant_id').clause}`,
      [vendorId, ...getRecordTenantGuard(req, 'v.tenant_id').params]
    );
    if (!vendors.length) throw new HttpError(404, 'Vendor not found.');

    const [payments] = await pool.query(
      `SELECT * FROM vendor_payments
       WHERE vendor_id = ? AND ${guard.clause}
       ORDER BY payment_date DESC, id DESC`,
      [vendorId, ...guard.params]
    );

    const [purchases] = await pool.query(
      `SELECT id, po_number, order_date, vehicle_number, total_amount, status, comments
       FROM purchase_orders
       WHERE vendor_id = ? AND ${guard.clause}
       ORDER BY order_date DESC, id DESC`,
      [vendorId, ...guard.params]
    );

    const totalPurchased = purchases
      .filter((p) => p.status === 'RECEIVED')
      .reduce((sum, p) => sum + Number(p.total_amount), 0);
    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);

    res.json({
      vendor: vendors[0],
      summary: {
        total_purchased: round2(totalPurchased),
        total_paid: round2(totalPaid),
        balance_due: round2(totalPurchased - totalPaid),
      },
      payments,
      purchases,
    });
  })
);

// POST /api/vendors/:id/payments - record a manual payout to vendor
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [vendors] = await pool.query(`SELECT id, tenant_id FROM vendors WHERE id = ? AND ${guard.clause}`, [vendorId, ...guard.params]);
    if (!vendors.length) throw new HttpError(404, 'Vendor not found.');

    const amount = round2(parseNumber(req.body.amount, 'Payment amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!NON_CREDIT_PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO vendor_payments (tenant_id, vendor_id, payment_date, amount, payment_mode, reference_no, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [vendors[0].tenant_id, vendorId, paymentDate, amount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM vendor_payments WHERE id = ?`, [result.insertId]);
    res.status(201).json({ payment: rows[0] });
  })
);

// DELETE /api/vendors/payments/:paymentId
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(`DELETE FROM vendor_payments WHERE id = ? AND ${guard.clause}`, [paymentId, ...guard.params]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Payment record not found.');
    res.json({ message: 'Vendor payment deleted.' });
  })
);

module.exports = router;
