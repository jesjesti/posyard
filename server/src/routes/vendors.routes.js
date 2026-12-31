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
  round2,
} = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/vendors - Common vendors with yard-scoped OR consolidated balance (incl. write-offs)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = ['v.is_deleted = 0'];
    const params = [];

    if (search) {
      where.push(`(v.name LIKE ? OR v.phone LIKE ? OR v.contact_person LIKE ? OR v.supplied_products LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const poWhereParts = ['is_deleted = 0', 'status = "RECEIVED"'];
    const poParams = [];
    if (!scope.isAllTenants) { poWhereParts.push('tenant_id = ?'); poParams.push(scope.tenantId); }
    if (from) { poWhereParts.push('order_date >= ?'); poParams.push(from); }
    if (to) { poWhereParts.push('order_date <= ?'); poParams.push(to); }

    const vpWhereParts = ['is_deleted = 0'];
    const vpParams = [];
    if (!scope.isAllTenants) { vpWhereParts.push('tenant_id = ?'); vpParams.push(scope.tenantId); }
    if (from) { vpWhereParts.push('payment_date >= ?'); vpParams.push(from); }
    if (to) { vpWhereParts.push('payment_date <= ?'); vpParams.push(to); }

    const poWhere = poWhereParts.join(' AND ');
    const vpWhere = vpWhereParts.join(' AND ');
    const subParams = [...poParams, ...vpParams];

    const [rows] = await pool.query(
      `SELECT
         v.id, v.name, v.contact_person, v.phone, v.email, v.address, v.supplied_products, v.notes, v.is_active, v.created_at,
         COALESCE(po_agg.total_purchased, 0) AS total_purchased,
         COALESCE(po_agg.po_count, 0) AS po_count,
         COALESCE(vp_agg.total_paid, 0) AS total_paid,
         COALESCE(vp_agg.total_write_off, 0) AS total_write_off,
         COALESCE(vp_agg.payment_count, 0) AS payment_count,
         (COALESCE(po_agg.total_purchased, 0) - COALESCE(vp_agg.total_paid, 0) - COALESCE(vp_agg.total_write_off, 0)) AS balance_due
       FROM vendors v
       LEFT JOIN (
         SELECT vendor_id, SUM(total_amount) AS total_purchased, COUNT(*) AS po_count
         FROM purchase_orders
         WHERE ${poWhere}
         GROUP BY vendor_id
       ) po_agg ON po_agg.vendor_id = v.id
       LEFT JOIN (
         SELECT vendor_id, SUM(amount) AS total_paid, SUM(write_off_amount) AS total_write_off, COUNT(*) AS payment_count
         FROM vendor_payments
         WHERE ${vpWhere}
         GROUP BY vendor_id
       ) vp_agg ON vp_agg.vendor_id = v.id
       WHERE ${where.join(' AND ')}
       ORDER BY v.name ASC`,
      [...subParams, ...params]
    );

    res.json({ vendors: rows });
  })
);

// POST /api/vendors (Common entity across all yards)
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Vendor name', 180);
    const contactPerson = optionalText(req.body.contact_person, 150);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const suppliedProducts = optionalText(req.body.supplied_products, 500);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO vendors (tenant_id, name, contact_person, phone, email, address, supplied_products, notes, is_deleted)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [name, contactPerson, phone, email, address, suppliedProducts, notes]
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
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM vendors WHERE id = ? AND is_deleted = 0`, [vendorId]);
    if (!existing.length) throw new HttpError(404, 'Vendor not found.');

    const name = requireText(req.body.name, 'Vendor name', 180);
    const contactPerson = optionalText(req.body.contact_person, 150);
    const phone = optionalText(req.body.phone, 40);
    const email = optionalText(req.body.email, 190);
    const address = optionalText(req.body.address, 500);
    const suppliedProducts = optionalText(req.body.supplied_products, 500);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE vendors
       SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?, supplied_products = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [name, contactPerson, phone, email, address, suppliedProducts, notes, vendorId]
    );

    const [rows] = await pool.query(`SELECT * FROM vendors WHERE id = ?`, [vendorId]);
    res.json({ vendor: rows[0] });
  })
);

// DELETE /api/vendors/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE vendors SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE id = ? AND is_deleted = 0`,
      [req.user.id, vendorId]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Vendor not found.');
    res.json({ message: 'Vendor deleted.' });
  })
);

// GET /api/vendors/:id/ledger
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const [vendors] = await pool.query(`SELECT * FROM vendors WHERE id = ? AND is_deleted = 0`, [vendorId]);
    if (!vendors.length) throw new HttpError(404, 'Vendor not found.');

    const payWhere = ['vp.vendor_id = ?', 'vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
    const payParams = [vendorId, ...scope.params];
    if (from) { payWhere.push('vp.payment_date >= ?'); payParams.push(from); }
    if (to) { payWhere.push('vp.payment_date <= ?'); payParams.push(to); }

    const poWhere = ['po.vendor_id = ?', 'po.is_deleted = 0', getReadTenantScope(req, 'po.tenant_id').clause];
    const poParams = [vendorId, ...scope.params];
    if (from) { poWhere.push('po.order_date >= ?'); poParams.push(from); }
    if (to) { poWhere.push('po.order_date <= ?'); poParams.push(to); }

    const [payments] = await pool.query(
      `SELECT vp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM vendor_payments vp
       LEFT JOIN users u ON u.id = vp.tenant_id
       WHERE ${payWhere.join(' AND ')}
       ORDER BY vp.payment_date DESC, vp.id DESC`,
      payParams
    );

    const [purchases] = await pool.query(
      `SELECT po.id, po.po_number, po.order_date, po.vehicle_number, po.total_amount, po.status, po.comments,
              u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN users u ON u.id = po.tenant_id
       WHERE ${poWhere.join(' AND ')}
       ORDER BY po.order_date DESC, po.id DESC`,
      poParams
    );

    const totalPurchased = purchases
      .filter((p) => p.status === 'RECEIVED')
      .reduce((sum, p) => sum + Number(p.total_amount), 0);
    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalWriteOff = payments.reduce((sum, p) => sum + Number(p.write_off_amount || 0), 0);

    res.json({
      vendor: vendors[0],
      scope_label: scope.isAllTenants ? 'All Yards (Consolidated)' : 'Selected Yard',
      summary: {
        total_purchased: round2(totalPurchased),
        total_paid: round2(totalPaid),
        total_write_off: round2(totalWriteOff),
        balance_due: round2(totalPurchased - totalPaid - totalWriteOff),
      },
      payments,
      purchases,
    });
  })
);

// POST /api/vendors/:id/payments (supports cash/bank payment + optional write-off discount)
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const pool = getPool();
    const [vendors] = await pool.query(`SELECT id FROM vendors WHERE id = ? AND is_deleted = 0`, [vendorId]);
    if (!vendors.length) throw new HttpError(404, 'Vendor not found.');

    const amount = round2(parseNumber(req.body.amount, 'Payment amount', { min: 0, fallback: 0 }));
    const writeOffAmount = round2(parseNumber(req.body.write_off_amount, 'Write-off / discount', { min: 0, fallback: 0 }));
    if (amount <= 0 && writeOffAmount <= 0) {
      throw new HttpError(400, 'Please enter a Payment Amount or Write-off / Discount greater than 0.');
    }

    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const tenantId = resolvePaymentTenantId(req);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO vendor_payments
       (tenant_id, vendor_id, payment_date, amount, write_off_amount, payment_mode, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [tenantId, vendorId, paymentDate, amount, writeOffAmount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM vendor_payments WHERE id = ?`, [result.insertId]);
    res.status(201).json({ payment: rows[0] });
  })
);

// PUT /api/vendors/payments/:paymentId - edit existing payout / write-off
router.put(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM vendor_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Payment record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only edit payments recorded by your yard.');
    }

    const amount = round2(parseNumber(req.body.amount, 'Payment amount', { min: 0, fallback: 0 }));
    const writeOffAmount = round2(parseNumber(req.body.write_off_amount, 'Write-off / discount', { min: 0, fallback: 0 }));
    if (amount <= 0 && writeOffAmount <= 0) {
      throw new HttpError(400, 'Payment amount or Write-off must be greater than 0.');
    }
    const paymentDate = parseDateOrToday(req.body.payment_date ?? existing[0].payment_date);
    const paymentMode = String(req.body.payment_mode || existing[0].payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);
    const tenantId = req.user.is_super_admin ? resolvePaymentTenantId(req) : existing[0].tenant_id;

    await pool.query(
      `UPDATE vendor_payments
       SET tenant_id = ?, payment_date = ?, amount = ?, write_off_amount = ?, payment_mode = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [tenantId, paymentDate, amount, writeOffAmount, paymentMode, referenceNo, notes, paymentId]
    );

    const [rows] = await pool.query(`SELECT * FROM vendor_payments WHERE id = ?`, [paymentId]);
    res.json({ payment: rows[0] });
  })
);

// DELETE /api/vendors/payments/:paymentId (Soft delete)
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT tenant_id FROM vendor_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Payment record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only delete payments recorded by your yard.');
    }

    await pool.query(
      `UPDATE vendor_payments SET is_deleted = 1, deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [req.user.id, paymentId]
    );
    res.json({ message: 'Vendor payment deleted.' });
  })
);

module.exports = router;
