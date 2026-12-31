const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
const { requireText, optionalText, parseNumber, parseDateOrToday, PAYMENT_MODES, round2 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/accounting
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'ae.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const entryType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const fromDate = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const toDate = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 'ae.is_deleted = 0'];
    const params = [...scope.params];

    if (search) {
      where.push(`(ae.title LIKE ? OR ae.category LIKE ? OR ae.other_category_details LIKE ? OR ae.party_name LIKE ? OR ae.notes LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (['DEBIT', 'CREDIT'].includes(entryType)) {
      where.push(`ae.entry_type = ?`);
      params.push(entryType);
    }
    if (category) {
      where.push(`ae.category = ?`);
      params.push(category);
    }
    if (fromDate) {
      where.push(`ae.entry_date >= ?`);
      params.push(fromDate);
    }
    if (toDate) {
      where.push(`ae.entry_date <= ?`);
      params.push(toDate);
    }

    const whereSql = where.join(' AND ');

    const [entries] = await pool.query(
      `SELECT ae.*, u.business_name AS tenant_name
       FROM accounting_entries ae
       JOIN users u ON u.id = ae.tenant_id
       WHERE ${whereSql}
       ORDER BY ae.entry_date DESC, ae.id DESC`,
      params
    );

    const [[totals]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN ae.entry_type = 'DEBIT' THEN ae.amount ELSE 0 END), 0) AS total_debit,
         COALESCE(SUM(CASE WHEN ae.entry_type = 'CREDIT' THEN ae.amount ELSE 0 END), 0) AS total_credit
       FROM accounting_entries ae
       WHERE ${whereSql}`,
      params
    );

    const totalDebit = Number(totals.total_debit);
    const totalCredit = Number(totals.total_credit);

    res.json({
      entries,
      summary: {
        total_debit: round2(totalDebit),
        total_credit: round2(totalCredit),
        net_balance: round2(totalCredit - totalDebit),
      },
    });
  })
);

// POST /api/accounting
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const entryDate = parseDateOrToday(req.body.entry_date);
    const entryType = String(req.body.entry_type || 'DEBIT').toUpperCase();
    if (!['DEBIT', 'CREDIT'].includes(entryType)) {
      throw new HttpError(400, 'Entry type must be DEBIT or CREDIT.');
    }
    const category = requireText(req.body.category, 'Category', 120);
    const otherCategoryDetails =
      category === 'Other' ? requireText(req.body.other_category_details, 'Other category details', 200) : null;
    const title = requireText(req.body.title, 'Description / Title', 200);
    const amount = round2(parseNumber(req.body.amount, 'Amount', { min: 0.01 }));
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const partyName = optionalText(req.body.party_name, 180);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO accounting_entries
       (tenant_id, entry_date, entry_type, category, other_category_details, title, amount, payment_mode, party_name, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [tenantId, entryDate, entryType, category, otherCategoryDetails, title, amount, paymentMode, partyName, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM accounting_entries WHERE id = ?`, [result.insertId]);
    res.status(201).json({ entry: rows[0] });
  })
);

// PUT /api/accounting/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const entryId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [existing] = await pool.query(
      `SELECT * FROM accounting_entries WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [entryId, ...guard.params]
    );
    if (!existing.length) throw new HttpError(404, 'Accounting entry not found.');

    const entryDate = parseDateOrToday(req.body.entry_date ?? existing[0].entry_date);
    const entryType = String(req.body.entry_type || existing[0].entry_type).toUpperCase();
    if (!['DEBIT', 'CREDIT'].includes(entryType)) {
      throw new HttpError(400, 'Entry type must be DEBIT or CREDIT.');
    }
    const category = requireText(req.body.category, 'Category', 120);
    const otherCategoryDetails =
      category === 'Other' ? requireText(req.body.other_category_details, 'Other category details', 200) : null;
    const title = requireText(req.body.title, 'Description / Title', 200);
    const amount = round2(parseNumber(req.body.amount, 'Amount', { min: 0.01 }));
    const paymentMode = String(req.body.payment_mode || existing[0].payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const partyName = optionalText(req.body.party_name, 180);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE accounting_entries
       SET entry_date = ?, entry_type = ?, category = ?, other_category_details = ?, title = ?, amount = ?,
           payment_mode = ?, party_name = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [entryDate, entryType, category, otherCategoryDetails, title, amount, paymentMode, partyName, referenceNo, notes, entryId, ...guard.params]
    );

    const [rows] = await pool.query(`SELECT * FROM accounting_entries WHERE id = ?`, [entryId]);
    res.json({ entry: rows[0] });
  })
);

// DELETE /api/accounting/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const entryId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE accounting_entries SET is_deleted = 1, deleted_at = NOW(), deleted_by = ?
       WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [req.user.id, entryId, ...guard.params]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Accounting entry not found.');
    res.json({ message: 'Accounting entry deleted.' });
  })
);

module.exports = router;
