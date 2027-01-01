const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth, requireSuperAdmin } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { resolvePaymentTenantId } = require('../utils/tenant');
const {
  requireText,
  optionalText,
  parseNumber,
  parseDateOrToday,
  PAYMENT_MODES,
  round2,
} = require('../utils/validators');
const {
  WAGE_TYPES,
  ATTENDANCE_STATUSES,
  STAFF_PAYMENT_TYPES,
  computeEarnedAmount,
  computePerDayWage,
} = require('../utils/staffWage');

const router = express.Router();
router.use(requireAuth);

async function resolveStaffHomeScope(req, colRef = 's.tenant_id') {
  if (!req.user.is_super_admin) {
    return {
      clause: `${colRef} = ?`,
      params: [req.user.id],
      tenantId: req.user.id,
      isAll: false,
      isHeadOffice: false,
    };
  }

  const raw = req.query.tenantId;
  if (!raw || raw === 'all') {
    return { clause: '1=1', params: [], tenantId: null, isAll: true, isHeadOffice: false };
  }

  if (raw === 'head_office') {
    const pool = getPool();
    const [hoRows] = await pool.query(
      `SELECT id FROM users WHERE is_super_admin = 1 AND is_deleted = 0 ORDER BY id ASC LIMIT 1`
    );
    const hoId = hoRows.length ? Number(hoRows[0].id) : req.user.id;
    return { clause: `${colRef} = ?`, params: [hoId], tenantId: hoId, isAll: false, isHeadOffice: true };
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid location filter.');
  }
  return { clause: `${colRef} = ?`, params: [parsed], tenantId: parsed, isAll: false, isHeadOffice: false };
}

async function resolveStaffHomeTenantIdForWrite(pool, req, rawVal) {
  if (!rawVal || rawVal === 'head_office') {
    return req.user.id;
  }
  const parsed = Number(rawVal);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid Yard / Head Office location selected.');
  }
  const [rows] = await pool.query(
    `SELECT id, is_deleted, is_active FROM users WHERE id = ? LIMIT 1`,
    [parsed]
  );
  if (!rows.length || rows[0].is_deleted || !rows[0].is_active) {
    throw new HttpError(400, 'Selected location account not found or inactive.');
  }
  return parsed;
}

// GET /api/staff/locations - selectable locations (Head Office + Yards for Super Admin)
router.get(
  '/locations',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    if (!req.user.is_super_admin) {
      return res.json({
        locations: [
          {
            id: req.user.id,
            value: String(req.user.id),
            label: req.user.business_name,
            is_head_office: false,
          },
        ],
      });
    }

    const [rows] = await pool.query(
      `SELECT id, business_name, is_super_admin
       FROM users
       WHERE is_deleted = 0 AND is_active = 1
       ORDER BY is_super_admin DESC, business_name ASC`
    );

    res.json({
      locations: rows.map((r) => ({
        id: Number(r.id),
        value: r.is_super_admin ? 'head_office' : String(r.id),
        label: r.is_super_admin ? `${r.business_name} (Head Office)` : r.business_name,
        is_head_office: Boolean(r.is_super_admin),
      })),
    });
  })
);

// GET /api/staff - Staff list with attendance summary, earned wages, total payouts (HO + Yard), and balance
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = await resolveStaffHomeScope(req, 's.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const wageType = String(req.query.wageType || '').toUpperCase();
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = ['s.is_deleted = 0', scope.clause];
    const params = [...scope.params];

    if (search) {
      where.push(`(s.name LIKE ? OR s.phone LIKE ? OR s.role_title LIKE ? OR u.business_name LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (WAGE_TYPES.includes(wageType)) {
      where.push('s.wage_type = ?');
      params.push(wageType);
    }

    const attWhereParts = ['is_deleted = 0'];
    const attParams = [];
    if (from) { attWhereParts.push('attendance_date >= ?'); attParams.push(from); }
    if (to) { attWhereParts.push('attendance_date <= ?'); attParams.push(to); }

    const payWhereParts = ['is_deleted = 0'];
    const payParams = [];
    if (from) { payWhereParts.push('payment_date >= ?'); payParams.push(from); }
    if (to) { payWhereParts.push('payment_date <= ?'); payParams.push(to); }

    const [rows] = await pool.query(
      `SELECT
         s.id, s.tenant_id, s.name, s.phone, s.role_title, s.wage_type, s.wage_rate,
         s.joining_date, s.notes, s.is_active, s.created_at,
         u.business_name AS location_name,
         u.is_super_admin AS is_head_office,
         COALESCE(a_agg.days_present, 0) AS days_present,
         COALESCE(a_agg.days_half, 0) AS days_half,
         COALESCE(a_agg.days_paid_leave, 0) AS days_paid_leave,
         COALESCE(a_agg.days_absent, 0) AS days_absent,
         COALESCE(a_agg.total_earned, 0) AS total_earned,
         COALESCE(p_agg.total_advance, 0) AS total_advance,
         COALESCE(p_agg.total_salary, 0) AS total_salary,
         COALESCE(p_agg.total_extra, 0) AS total_extra,
         COALESCE(p_agg.ho_paid, 0) AS ho_paid,
         COALESCE(p_agg.yard_paid, 0) AS yard_paid,
         COALESCE(p_agg.total_paid, 0) AS total_paid,
         (COALESCE(a_agg.total_earned, 0) - COALESCE(p_agg.total_paid, 0)) AS balance_due
       FROM staff s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN (
         SELECT staff_id,
                SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END) AS days_present,
                SUM(CASE WHEN status = 'HALF_DAY' THEN 1 ELSE 0 END) AS days_half,
                SUM(CASE WHEN status = 'PAID_LEAVE' THEN 1 ELSE 0 END) AS days_paid_leave,
                SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END) AS days_absent,
                SUM(earned_amount) AS total_earned
         FROM staff_attendance
         WHERE ${attWhereParts.join(' AND ')}
         GROUP BY staff_id
       ) a_agg ON a_agg.staff_id = s.id
       LEFT JOIN (
         SELECT staff_id,
                SUM(CASE WHEN payment_type = 'ADVANCE' THEN amount ELSE 0 END) AS total_advance,
                SUM(CASE WHEN payment_type = 'SALARY' THEN amount ELSE 0 END) AS total_salary,
                SUM(CASE WHEN payment_type = 'EXTRA' THEN amount ELSE 0 END) AS total_extra,
                SUM(CASE WHEN tenant_id IS NULL THEN amount ELSE 0 END) AS ho_paid,
                SUM(CASE WHEN tenant_id IS NOT NULL THEN amount ELSE 0 END) AS yard_paid,
                SUM(amount) AS total_paid
         FROM staff_payments
         WHERE ${payWhereParts.join(' AND ')}
         GROUP BY staff_id
       ) p_agg ON p_agg.staff_id = s.id
       WHERE ${where.join(' AND ')}
       ORDER BY u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
      [...attParams, ...payParams, ...params]
    );

    res.json({ staff: rows });
  })
);

// GET /api/staff/attendance - Daily attendance sheet for all active staff in scope
router.get(
  '/attendance',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const date = parseDateOrToday(req.query.date);
    const scope = await resolveStaffHomeScope(req, 's.tenant_id');

    const [rows] = await pool.query(
      `SELECT
         s.id AS staff_id, s.tenant_id, s.name, s.phone, s.role_title,
         s.wage_type AS current_wage_type, s.wage_rate AS current_wage_rate,
         u.business_name AS location_name, u.is_super_admin AS is_head_office,
         sa.id AS attendance_id, sa.status, sa.wage_type AS marked_wage_type,
         sa.wage_rate AS marked_wage_rate, sa.earned_amount, sa.notes
       FROM staff s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN staff_attendance sa
         ON sa.staff_id = s.id AND sa.attendance_date = ? AND sa.is_deleted = 0
       WHERE s.is_deleted = 0 AND s.is_active = 1 AND ${scope.clause}
       ORDER BY u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
      [date, ...scope.params]
    );

    const items = rows.map((r) => {
      const effectiveWageType = r.marked_wage_type || r.current_wage_type;
      const effectiveWageRate = Number(r.marked_wage_rate ?? r.current_wage_rate ?? 0);
      return {
        staff_id: Number(r.staff_id),
        tenant_id: Number(r.tenant_id),
        name: r.name,
        phone: r.phone,
        role_title: r.role_title,
        location_name: r.location_name,
        is_head_office: Boolean(r.is_head_office),
        attendance_id: r.attendance_id ? Number(r.attendance_id) : null,
        status: r.status || null,
        wage_type: effectiveWageType,
        wage_rate: effectiveWageRate,
        per_day_rate: round2(computePerDayWage(effectiveWageType, effectiveWageRate, date)),
        earned_amount: r.earned_amount !== null ? round2(r.earned_amount) : 0,
        notes: r.notes || '',
      };
    });

    const summary = {
      date,
      total_staff: items.length,
      marked: items.filter((i) => i.status).length,
      unmarked: items.filter((i) => !i.status).length,
      present: items.filter((i) => i.status === 'PRESENT').length,
      half_day: items.filter((i) => i.status === 'HALF_DAY').length,
      paid_leave: items.filter((i) => i.status === 'PAID_LEAVE').length,
      absent: items.filter((i) => i.status === 'ABSENT').length,
      total_earned_today: round2(items.reduce((sum, i) => sum + Number(i.earned_amount || 0), 0)),
    };

    res.json({ date, summary, items });
  })
);

// POST /api/staff/attendance/bulk - Save/update daily attendance for multiple staff in a transaction
router.post(
  '/attendance/bulk',
  asyncHandler(async (req, res) => {
    const date = parseDateOrToday(req.body.date);
    const entries = Array.isArray(req.body.entries) ? req.body.entries : [];
    if (!entries.length) {
      throw new HttpError(400, 'Please mark attendance for at least one staff member.');
    }

    const pool = getPool();
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      let savedCount = 0;
      for (const entry of entries) {
        const staffId = Number(entry.staff_id);
        const status = String(entry.status || '').toUpperCase();
        if (!Number.isInteger(staffId) || staffId <= 0) continue;
        if (!ATTENDANCE_STATUSES.includes(status)) {
          throw new HttpError(400, `Invalid attendance status: ${entry.status}`);
        }

        const [staffRows] = await conn.query(
          `SELECT id, tenant_id, wage_type, wage_rate FROM staff WHERE id = ? AND is_deleted = 0 LIMIT 1`,
          [staffId]
        );
        if (!staffRows.length) continue;
        const staff = staffRows[0];

        if (!req.user.is_super_admin && Number(staff.tenant_id) !== req.user.id) {
          throw new HttpError(403, 'You can only mark attendance for staff in your own yard.');
        }

        // Preserve previously snapshotted rate if editing an existing attendance record, else use current staff wage
        const [existingAtt] = await conn.query(
          `SELECT id, wage_type, wage_rate FROM staff_attendance WHERE staff_id = ? AND attendance_date = ? LIMIT 1`,
          [staffId, date]
        );

        const wageType = existingAtt.length ? existingAtt[0].wage_type : staff.wage_type;
        const wageRate = existingAtt.length ? Number(existingAtt[0].wage_rate) : Number(staff.wage_rate);
        const earnedAmount = computeEarnedAmount(wageType, wageRate, status, date);
        const notes = optionalText(entry.notes, 500);

        await conn.query(
          `INSERT INTO staff_attendance
           (staff_id, tenant_id, attendance_date, status, wage_type, wage_rate, earned_amount, notes, marked_by, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON DUPLICATE KEY UPDATE
             tenant_id = VALUES(tenant_id),
             status = VALUES(status),
             wage_type = VALUES(wage_type),
             wage_rate = VALUES(wage_rate),
             earned_amount = VALUES(earned_amount),
             notes = VALUES(notes),
             marked_by = VALUES(marked_by),
             is_deleted = 0,
             deleted_at = NULL,
             deleted_by = NULL`,
          [staffId, staff.tenant_id, date, status, wageType, wageRate, earnedAmount, notes, req.user.id]
        );
        savedCount++;
      }

      await conn.commit();
      res.json({ message: `Attendance saved for ${savedCount} staff member(s).`, saved: savedCount, date });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// GET /api/staff/attendance/history - View marked attendance records with date, staff, status, and location filters
router.get(
  '/attendance/history',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = await resolveStaffHomeScope(req, 's.tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const staffId = req.query.staffId ? Number(req.query.staffId) : null;
    const status = String(req.query.status || '').toUpperCase();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = ['sa.is_deleted = 0', 's.is_deleted = 0', scope.clause];
    const params = [...scope.params];

    if (from) { where.push('sa.attendance_date >= ?'); params.push(from); }
    if (to) { where.push('sa.attendance_date <= ?'); params.push(to); }
    if (staffId && Number.isInteger(staffId)) { where.push('sa.staff_id = ?'); params.push(staffId); }
    if (ATTENDANCE_STATUSES.includes(status)) { where.push('sa.status = ?'); params.push(status); }
    if (search) {
      const like = `%${search}%`;
      where.push('(s.name LIKE ? OR s.role_title LIKE ? OR sa.notes LIKE ? OR u.business_name LIKE ?)');
      params.push(like, like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT sa.id, sa.staff_id, sa.tenant_id, sa.attendance_date, sa.status,
              sa.wage_type, sa.wage_rate, sa.earned_amount, sa.notes, sa.updated_at,
              s.name, s.role_title, s.phone,
              u.business_name AS location_name, u.is_super_admin AS is_head_office
       FROM staff_attendance sa
       JOIN staff s ON s.id = sa.staff_id
       JOIN users u ON u.id = s.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY sa.attendance_date DESC, u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
      params
    );

    const summary = {
      total_records: rows.length,
      present: rows.filter((r) => r.status === 'PRESENT').length,
      half_day: rows.filter((r) => r.status === 'HALF_DAY').length,
      paid_leave: rows.filter((r) => r.status === 'PAID_LEAVE').length,
      absent: rows.filter((r) => r.status === 'ABSENT').length,
      total_earned: round2(rows.reduce((sum, r) => sum + Number(r.earned_amount || 0), 0)),
    };

    res.json({ records: rows, summary });
  })
);

// GET /api/staff/payments - Payout register (Salary, Advance, Extra across HO & Yards)
router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const staffId = req.query.staffId ? Number(req.query.staffId) : null;
    const paymentType = String(req.query.paymentType || '').toUpperCase();
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();
    const paidBy = String(req.query.paidBy || '');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where = ['sp.is_deleted = 0'];
    const params = [];

    if (!req.user.is_super_admin) {
      // Yard users see payouts for their own staff (including payouts made by Head Office!)
      where.push('s.tenant_id = ?');
      params.push(req.user.id);
    } else if (req.query.tenantId && req.query.tenantId !== 'all') {
      if (req.query.tenantId === 'head_office') {
        where.push('home_u.is_super_admin = 1');
      } else {
        const tid = Number(req.query.tenantId);
        if (Number.isInteger(tid) && tid > 0) {
          where.push('s.tenant_id = ?');
          params.push(tid);
        }
      }
    }

    if (from) { where.push('sp.payment_date >= ?'); params.push(from); }
    if (to) { where.push('sp.payment_date <= ?'); params.push(to); }
    if (staffId && Number.isInteger(staffId)) { where.push('sp.staff_id = ?'); params.push(staffId); }
    if (STAFF_PAYMENT_TYPES.includes(paymentType)) { where.push('sp.payment_type = ?'); params.push(paymentType); }
    if (PAYMENT_MODES.includes(paymentMode)) { where.push('sp.payment_mode = ?'); params.push(paymentMode); }
    if (paidBy === 'head_office') {
      where.push('sp.tenant_id IS NULL');
    } else if (paidBy && paidBy !== 'all') {
      const pby = Number(paidBy);
      if (Number.isInteger(pby) && pby > 0) {
        where.push('sp.tenant_id = ?');
        params.push(pby);
      }
    }
    if (search) {
      const like = `%${search}%`;
      where.push(`(s.name LIKE ? OR sp.reference_no LIKE ? OR sp.notes LIKE ? OR home_u.business_name LIKE ?)`);
      params.push(like, like, like, like);
    }

    const [rows] = await pool.query(
      `SELECT sp.*,
              s.name AS staff_name, s.role_title, s.tenant_id AS staff_tenant_id,
              home_u.business_name AS staff_location_name,
              home_u.is_super_admin AS staff_is_head_office,
              COALESCE(pay_u.business_name, 'Head Office') AS paid_by_label
       FROM staff_payments sp
       JOIN staff s ON s.id = sp.staff_id
       JOIN users home_u ON home_u.id = s.tenant_id
       LEFT JOIN users pay_u ON pay_u.id = sp.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY sp.payment_date DESC, sp.id DESC`,
      params
    );

    const summary = {
      count: rows.length,
      total_salary: round2(rows.filter((r) => r.payment_type === 'SALARY').reduce((s, r) => s + Number(r.amount), 0)),
      total_advance: round2(rows.filter((r) => r.payment_type === 'ADVANCE').reduce((s, r) => s + Number(r.amount), 0)),
      total_extra: round2(rows.filter((r) => r.payment_type === 'EXTRA').reduce((s, r) => s + Number(r.amount), 0)),
      total_paid: round2(rows.reduce((s, r) => s + Number(r.amount), 0)),
      ho_paid: round2(rows.filter((r) => r.tenant_id === null).reduce((s, r) => s + Number(r.amount), 0)),
      yard_paid: round2(rows.filter((r) => r.tenant_id !== null).reduce((s, r) => s + Number(r.amount), 0)),
    };

    res.json({ payments: rows, summary });
  })
);

// POST /api/staff - Add new staff member (Super Admin ONLY)
router.post(
  '/',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const tenantId = await resolveStaffHomeTenantIdForWrite(pool, req, req.body.tenant_id);
    const name = requireText(req.body.name, 'Staff name', 160);
    const phone = optionalText(req.body.phone, 40);
    const roleTitle = optionalText(req.body.role_title, 120);
    const wageType = String(req.body.wage_type || 'DAILY').toUpperCase();
    if (!WAGE_TYPES.includes(wageType)) throw new HttpError(400, 'Wage scheme must be Daily or Monthly.');
    const wageRate = round2(parseNumber(req.body.wage_rate, 'Wage amount', { min: 0 }));
    const joiningDate = req.body.joining_date ? parseDateOrToday(req.body.joining_date) : new Date().toISOString().slice(0, 10);
    const notes = optionalText(req.body.notes, 1000);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [result] = await conn.query(
        `INSERT INTO staff
         (tenant_id, name, phone, role_title, wage_type, wage_rate, joining_date, notes, is_active, is_deleted, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
        [tenantId, name, phone, roleTitle, wageType, wageRate, joiningDate, notes, req.user.id]
      );
      const staffId = result.insertId;

      await conn.query(
        `INSERT INTO staff_wage_history
         (staff_id, wage_type, wage_rate, previous_wage_type, previous_wage_rate, effective_from, notes, changed_by)
         VALUES (?, ?, ?, NULL, NULL, ?, 'Initial wage setup', ?)`,
        [staffId, wageType, wageRate, joiningDate, req.user.id]
      );

      await conn.commit();
      const [rows] = await pool.query(`SELECT * FROM staff WHERE id = ?`, [staffId]);
      res.status(201).json({ staff: rows[0] });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// PUT /api/staff/:id - Edit staff member (Super Admin ONLY)
router.put(
  '/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM staff WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existingRows.length) throw new HttpError(404, 'Staff member not found.');
    const existing = existingRows[0];

    const tenantId = await resolveStaffHomeTenantIdForWrite(pool, req, req.body.tenant_id);
    const name = requireText(req.body.name, 'Staff name', 160);
    const phone = optionalText(req.body.phone, 40);
    const roleTitle = optionalText(req.body.role_title, 120);
    const wageType = String(req.body.wage_type || existing.wage_type).toUpperCase();
    if (!WAGE_TYPES.includes(wageType)) throw new HttpError(400, 'Wage scheme must be Daily or Monthly.');
    const wageRate = round2(parseNumber(req.body.wage_rate ?? existing.wage_rate, 'Wage amount', { min: 0 }));
    const joiningDate = req.body.joining_date ? parseDateOrToday(req.body.joining_date) : existing.joining_date;
    const notes = optionalText(req.body.notes, 1000);

    const wageChanged = wageType !== existing.wage_type || Math.abs(wageRate - Number(existing.wage_rate)) >= 0.01;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE staff
         SET tenant_id = ?, name = ?, phone = ?, role_title = ?, wage_type = ?, wage_rate = ?, joining_date = ?, notes = ?
         WHERE id = ? AND is_deleted = 0`,
        [tenantId, name, phone, roleTitle, wageType, wageRate, joiningDate, notes, id]
      );

      if (wageChanged) {
        const today = new Date().toISOString().slice(0, 10);
        await conn.query(
          `INSERT INTO staff_wage_history
           (staff_id, wage_type, wage_rate, previous_wage_type, previous_wage_rate, effective_from, notes, changed_by)
           VALUES (?, ?, ?, ?, ?, ?, 'Updated from staff edit', ?)`,
          [id, wageType, wageRate, existing.wage_type, existing.wage_rate, today, req.user.id]
        );
      }

      await conn.commit();
      const [rows] = await pool.query(`SELECT * FROM staff WHERE id = ?`, [id]);
      res.json({ staff: rows[0] });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// PATCH /api/staff/:id/wage - Update wage scheme/rate anytime (Super Admin ONLY)
router.patch(
  '/:id/wage',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM staff WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existingRows.length) throw new HttpError(404, 'Staff member not found.');
    const existing = existingRows[0];

    const wageType = String(req.body.wage_type || existing.wage_type).toUpperCase();
    if (!WAGE_TYPES.includes(wageType)) throw new HttpError(400, 'Wage scheme must be Daily or Monthly.');
    const wageRate = round2(parseNumber(req.body.wage_rate, 'Wage amount', { min: 0 }));
    const effectiveFrom = parseDateOrToday(req.body.effective_from);
    const notes = optionalText(req.body.notes, 500) || 'Wage updated';

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        `UPDATE staff SET wage_type = ?, wage_rate = ? WHERE id = ? AND is_deleted = 0`,
        [wageType, wageRate, id]
      );
      await conn.query(
        `INSERT INTO staff_wage_history
         (staff_id, wage_type, wage_rate, previous_wage_type, previous_wage_rate, effective_from, notes, changed_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, wageType, wageRate, existing.wage_type, existing.wage_rate, effectiveFrom, notes, req.user.id]
      );
      await conn.commit();
      const [rows] = await pool.query(`SELECT * FROM staff WHERE id = ?`, [id]);
      res.json({ staff: rows[0], message: 'Staff wage updated.' });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// DELETE /api/staff/:id - Soft delete staff member (Super Admin ONLY)
router.delete(
  '/:id',
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE staff SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ?
       WHERE id = ? AND is_deleted = 0`,
      [req.user.id, id]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Staff member not found.');
    res.json({ message: 'Staff member removed.' });
  })
);

// GET /api/staff/:id/ledger - Attendance history, wage history, payouts (HO + Yard), and net balance
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const [staffRows] = await pool.query(
      `SELECT s.*, u.business_name AS location_name, u.is_super_admin AS is_head_office
       FROM staff s
       JOIN users u ON u.id = s.tenant_id
       WHERE s.id = ? AND s.is_deleted = 0`,
      [id]
    );
    if (!staffRows.length) throw new HttpError(404, 'Staff member not found.');
    const staff = staffRows[0];

    if (!req.user.is_super_admin && Number(staff.tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only view ledger for staff in your own yard.');
    }

    const attWhere = ['sa.staff_id = ?', 'sa.is_deleted = 0'];
    const attParams = [id];
    if (from) { attWhere.push('sa.attendance_date >= ?'); attParams.push(from); }
    if (to) { attWhere.push('sa.attendance_date <= ?'); attParams.push(to); }

    const payWhere = ['sp.staff_id = ?', 'sp.is_deleted = 0'];
    const payParams = [id];
    if (from) { payWhere.push('sp.payment_date >= ?'); payParams.push(from); }
    if (to) { payWhere.push('sp.payment_date <= ?'); payParams.push(to); }

    const [attendance] = await pool.query(
      `SELECT sa.*
       FROM staff_attendance sa
       WHERE ${attWhere.join(' AND ')}
       ORDER BY sa.attendance_date DESC, sa.id DESC`,
      attParams
    );

    const [payments] = await pool.query(
      `SELECT sp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM staff_payments sp
       LEFT JOIN users u ON u.id = sp.tenant_id
       WHERE ${payWhere.join(' AND ')}
       ORDER BY sp.payment_date DESC, sp.id DESC`,
      payParams
    );

    const [wageHistory] = await pool.query(
      `SELECT swh.*, u.business_name AS changed_by_name
       FROM staff_wage_history swh
       LEFT JOIN users u ON u.id = swh.changed_by
       WHERE swh.staff_id = ?
       ORDER BY swh.effective_from DESC, swh.id DESC`,
      [id]
    );

    const totalEarned = round2(attendance.reduce((s, a) => s + Number(a.earned_amount), 0));
    const totalAdvance = round2(payments.filter((p) => p.payment_type === 'ADVANCE').reduce((s, p) => s + Number(p.amount), 0));
    const totalSalary = round2(payments.filter((p) => p.payment_type === 'SALARY').reduce((s, p) => s + Number(p.amount), 0));
    const totalExtra = round2(payments.filter((p) => p.payment_type === 'EXTRA').reduce((s, p) => s + Number(p.amount), 0));
    const totalPaid = round2(totalAdvance + totalSalary + totalExtra);
    const hoPaid = round2(payments.filter((p) => p.tenant_id === null).reduce((s, p) => s + Number(p.amount), 0));
    const yardPaid = round2(totalPaid - hoPaid);

    res.json({
      staff,
      summary: {
        days_present: attendance.filter((a) => a.status === 'PRESENT').length,
        days_half: attendance.filter((a) => a.status === 'HALF_DAY').length,
        days_paid_leave: attendance.filter((a) => a.status === 'PAID_LEAVE').length,
        days_absent: attendance.filter((a) => a.status === 'ABSENT').length,
        total_earned: totalEarned,
        total_advance: totalAdvance,
        total_salary: totalSalary,
        total_extra: totalExtra,
        ho_paid: hoPaid,
        yard_paid: yardPaid,
        total_paid: totalPaid,
        balance_due: round2(totalEarned - totalPaid),
      },
      attendance,
      payments,
      wage_history: wageHistory,
    });
  })
);

// POST /api/staff/:id/payments - Record staff payout (linked to Accounting)
// Super Admin can pay ANY staff from Head Office (tenant_id NULL) or a Yard.
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const staffId = Number(req.params.id);
    const pool = getPool();
    const [staffRows] = await pool.query(`SELECT id, tenant_id, name FROM staff WHERE id = ? AND is_deleted = 0`, [staffId]);
    if (!staffRows.length) throw new HttpError(404, 'Staff member not found.');

    if (!req.user.is_super_admin && Number(staffRows[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only record payouts for staff in your own yard.');
    }

    const paymentType = String(req.body.payment_type || 'SALARY').toUpperCase();
    if (!STAFF_PAYMENT_TYPES.includes(paymentType)) {
      throw new HttpError(400, 'Invalid payment type. Choose Salary, Advance, or Extra.');
    }
    const amount = round2(parseNumber(req.body.amount, 'Payout amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) throw new HttpError(400, 'Invalid payment mode.');
    const tenantId = resolvePaymentTenantId(req); // NULL = Head Office for Super Admin, else yard ID
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO staff_payments
       (staff_id, tenant_id, payment_date, payment_type, amount, payment_mode, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [staffId, tenantId, paymentDate, paymentType, amount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(
      `SELECT sp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM staff_payments sp
       LEFT JOIN users u ON u.id = sp.tenant_id
       WHERE sp.id = ?`,
      [result.insertId]
    );
    res.status(201).json({ payment: rows[0] });
  })
);

// PUT /api/staff/payments/:paymentId - Edit payout
router.put(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM staff_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existingRows.length) throw new HttpError(404, 'Staff payout record not found.');
    const existing = existingRows[0];

    if (!req.user.is_super_admin && Number(existing.tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only edit payouts recorded by your own yard.');
    }

    const paymentType = String(req.body.payment_type || existing.payment_type).toUpperCase();
    if (!STAFF_PAYMENT_TYPES.includes(paymentType)) {
      throw new HttpError(400, 'Invalid payment type.');
    }
    const amount = round2(parseNumber(req.body.amount, 'Payout amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date ?? existing.payment_date);
    const paymentMode = String(req.body.payment_mode || existing.payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) throw new HttpError(400, 'Invalid payment mode.');
    const tenantId = req.user.is_super_admin ? resolvePaymentTenantId(req) : existing.tenant_id;
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE staff_payments
       SET tenant_id = ?, payment_date = ?, payment_type = ?, amount = ?, payment_mode = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [tenantId, paymentDate, paymentType, amount, paymentMode, referenceNo, notes, paymentId]
    );

    const [rows] = await pool.query(
      `SELECT sp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM staff_payments sp
       LEFT JOIN users u ON u.id = sp.tenant_id
       WHERE sp.id = ?`,
      [paymentId]
    );
    res.json({ payment: rows[0] });
  })
);

// DELETE /api/staff/payments/:paymentId - Soft delete payout
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT tenant_id FROM staff_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existingRows.length) throw new HttpError(404, 'Staff payout record not found.');

    if (!req.user.is_super_admin && Number(existingRows[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only delete payouts recorded by your own yard.');
    }

    await pool.query(
      `UPDATE staff_payments SET is_deleted = 1, deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [req.user.id, paymentId]
    );
    res.json({ message: 'Staff payout deleted.' });
  })
);

module.exports = router;
