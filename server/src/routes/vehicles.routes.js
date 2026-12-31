const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, resolvePaymentTenantId } = require('../utils/tenant');
const { requireText, optionalText, parseNumber, parseDateOrToday, PAYMENT_MODES, round2 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/vehicles - shared transport vehicles with freight earned, paid & balance (consolidated or per yard)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = ['tv.is_deleted = 0'];
    const params = [];

    if (search) {
      where.push(`(tv.vehicle_number LIKE ? OR tv.driver_name LIKE ? OR tv.driver_phone LIKE ? OR tv.owner_name LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const salesWhereParts = ['is_deleted = 0', 'status = "COMPLETED"', 'transport_vehicle_id IS NOT NULL'];
    const salesParams = [];
    if (!scope.isAllTenants) { salesWhereParts.push('tenant_id = ?'); salesParams.push(scope.tenantId); }
    if (from) { salesWhereParts.push('sale_date >= ?'); salesParams.push(from); }
    if (to) { salesWhereParts.push('sale_date <= ?'); salesParams.push(to); }

    const vpWhereParts = ['is_deleted = 0'];
    const vpParams = [];
    if (!scope.isAllTenants) { vpWhereParts.push('tenant_id = ?'); vpParams.push(scope.tenantId); }
    if (from) { vpWhereParts.push('payment_date >= ?'); vpParams.push(from); }
    if (to) { vpWhereParts.push('payment_date <= ?'); vpParams.push(to); }

    const salesWhere = salesWhereParts.join(' AND ');
    const vpWhere = vpWhereParts.join(' AND ');
    const subParams = [...salesParams, ...vpParams];

    const [rows] = await pool.query(
      `SELECT
         tv.id, tv.vehicle_number, tv.vehicle_type, tv.driver_name, tv.driver_phone, tv.owner_name, tv.notes, tv.is_active, tv.created_at,
         COALESCE(s_agg.trip_count, 0) AS trip_count,
         COALESCE(s_agg.total_freight, 0) AS total_freight,
         COALESCE(s_agg.total_upfront_paid, 0) AS total_upfront_paid,
         COALESCE(vp_agg.total_settlement_paid, 0) AS total_settlement_paid,
         (COALESCE(s_agg.total_upfront_paid, 0) + COALESCE(vp_agg.total_settlement_paid, 0)) AS total_paid,
         (COALESCE(s_agg.total_freight, 0) - COALESCE(s_agg.total_upfront_paid, 0) - COALESCE(vp_agg.total_settlement_paid, 0)) AS balance_due
       FROM transport_vehicles tv
       LEFT JOIN (
         SELECT transport_vehicle_id, COUNT(*) AS trip_count,
                SUM(transport_cost) AS total_freight,
                SUM(transport_paid_amount) AS total_upfront_paid
         FROM sales
         WHERE ${salesWhere}
         GROUP BY transport_vehicle_id
       ) s_agg ON s_agg.transport_vehicle_id = tv.id
       LEFT JOIN (
         SELECT vehicle_id, SUM(amount) AS total_settlement_paid
         FROM vehicle_payments
         WHERE ${vpWhere}
         GROUP BY vehicle_id
       ) vp_agg ON vp_agg.vehicle_id = tv.id
       WHERE ${where.join(' AND ')}
       ORDER BY tv.vehicle_number ASC`,
      [...subParams, ...params]
    );

    res.json({ vehicles: rows });
  })
);

// POST /api/vehicles
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const vehicleNumber = requireText(req.body.vehicle_number, 'Vehicle number', 60).toUpperCase();
    const vehicleType = optionalText(req.body.vehicle_type, 80) || 'Tipper';
    const driverName = optionalText(req.body.driver_name, 150);
    const driverPhone = optionalText(req.body.driver_phone, 40);
    const ownerName = optionalText(req.body.owner_name, 150);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO transport_vehicles (vehicle_number, vehicle_type, driver_name, driver_phone, owner_name, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
      [vehicleNumber, vehicleType, driverName, driverPhone, ownerName, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM transport_vehicles WHERE id = ?`, [result.insertId]);
    res.status(201).json({ vehicle: rows[0] });
  })
);

// PUT /api/vehicles/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM transport_vehicles WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existing.length) throw new HttpError(404, 'Transport vehicle not found.');

    const vehicleNumber = requireText(req.body.vehicle_number, 'Vehicle number', 60).toUpperCase();
    const vehicleType = optionalText(req.body.vehicle_type, 80) || 'Tipper';
    const driverName = optionalText(req.body.driver_name, 150);
    const driverPhone = optionalText(req.body.driver_phone, 40);
    const ownerName = optionalText(req.body.owner_name, 150);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE transport_vehicles
       SET vehicle_number = ?, vehicle_type = ?, driver_name = ?, driver_phone = ?, owner_name = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [vehicleNumber, vehicleType, driverName, driverPhone, ownerName, notes, id]
    );

    const [rows] = await pool.query(`SELECT * FROM transport_vehicles WHERE id = ?`, [id]);
    res.json({ vehicle: rows[0] });
  })
);

// DELETE /api/vehicles/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE transport_vehicles SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE id = ? AND is_deleted = 0`,
      [req.user.id, id]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Transport vehicle not found.');
    res.json({ message: 'Transport vehicle deleted.' });
  })
);

// GET /api/vehicles/:id/ledger - trips from sales + payout history
router.get(
  '/:id/ledger',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const [vehicles] = await pool.query(`SELECT * FROM transport_vehicles WHERE id = ? AND is_deleted = 0`, [id]);
    if (!vehicles.length) throw new HttpError(404, 'Transport vehicle not found.');

    const tWhere = ['s.transport_vehicle_id = ?', 's.is_deleted = 0', getReadTenantScope(req, 's.tenant_id').clause];
    const tParams = [id, ...scope.params];
    if (from) { tWhere.push('s.sale_date >= ?'); tParams.push(from); }
    if (to) { tWhere.push('s.sale_date <= ?'); tParams.push(to); }

    const vpWhere = ['vp.vehicle_id = ?', 'vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
    const vpParams = [id, ...scope.params];
    if (from) { vpWhere.push('vp.payment_date >= ?'); vpParams.push(from); }
    if (to) { vpWhere.push('vp.payment_date <= ?'); vpParams.push(to); }

    const [trips] = await pool.query(
      `SELECT s.id, s.invoice_number, s.sale_date, s.customer_name, s.transport_cost,
              s.transport_paid_amount, s.transport_payment_status, s.status,
              u.business_name AS tenant_name
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${tWhere.join(' AND ')}
       ORDER BY s.sale_date DESC, s.id DESC`,
      tParams
    );

    const [payments] = await pool.query(
      `SELECT vp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM vehicle_payments vp
       LEFT JOIN users u ON u.id = vp.tenant_id
       WHERE ${vpWhere.join(' AND ')}
       ORDER BY vp.payment_date DESC, vp.id DESC`,
      vpParams
    );

    const completedTrips = trips.filter((t) => t.status === 'COMPLETED');
    const totalFreight = completedTrips.reduce((s, t) => s + Number(t.transport_cost), 0);
    const totalUpfront = completedTrips.reduce((s, t) => s + Number(t.transport_paid_amount), 0);
    const totalSettlements = payments.reduce((s, p) => s + Number(p.amount), 0);
    const totalPaid = totalUpfront + totalSettlements;

    res.json({
      vehicle: vehicles[0],
      scope_label: scope.isAllTenants ? 'All Yards (Consolidated)' : 'Selected Yard',
      summary: {
        total_freight: round2(totalFreight),
        total_upfront_paid: round2(totalUpfront),
        total_settlement_paid: round2(totalSettlements),
        total_paid: round2(totalPaid),
        balance_due: round2(totalFreight - totalPaid),
      },
      trips,
      payments,
    });
  })
);

// POST /api/vehicles/:id/payments
router.post(
  '/:id/payments',
  asyncHandler(async (req, res) => {
    const vehicleId = Number(req.params.id);
    const pool = getPool();
    const [vehicles] = await pool.query(`SELECT id FROM transport_vehicles WHERE id = ? AND is_deleted = 0`, [vehicleId]);
    if (!vehicles.length) throw new HttpError(404, 'Transport vehicle not found.');

    const amount = round2(parseNumber(req.body.amount, 'Payment amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date);
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) throw new HttpError(400, 'Invalid payment mode.');
    const tenantId = resolvePaymentTenantId(req);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const [result] = await pool.query(
      `INSERT INTO vehicle_payments (tenant_id, vehicle_id, payment_date, amount, payment_mode, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [tenantId, vehicleId, paymentDate, amount, paymentMode, referenceNo, notes, req.user.id]
    );

    const [rows] = await pool.query(`SELECT * FROM vehicle_payments WHERE id = ?`, [result.insertId]);
    res.status(201).json({ payment: rows[0] });
  })
);

// PUT /api/vehicles/payments/:paymentId - edit payout
router.put(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM vehicle_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Payment record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only edit payments recorded by your yard.');
    }

    const amount = round2(parseNumber(req.body.amount, 'Payment amount', { min: 0.01 }));
    const paymentDate = parseDateOrToday(req.body.payment_date ?? existing[0].payment_date);
    const paymentMode = String(req.body.payment_mode || existing[0].payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) throw new HttpError(400, 'Invalid payment mode.');
    const tenantId = req.user.is_super_admin ? resolvePaymentTenantId(req) : existing[0].tenant_id;
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE vehicle_payments
       SET tenant_id = ?, payment_date = ?, amount = ?, payment_mode = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0`,
      [tenantId, paymentDate, amount, paymentMode, referenceNo, notes, paymentId]
    );

    const [rows] = await pool.query(`SELECT * FROM vehicle_payments WHERE id = ?`, [paymentId]);
    res.json({ payment: rows[0] });
  })
);

// DELETE /api/vehicles/payments/:paymentId (Soft delete)
router.delete(
  '/payments/:paymentId',
  asyncHandler(async (req, res) => {
    const paymentId = Number(req.params.paymentId);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT tenant_id FROM vehicle_payments WHERE id = ? AND is_deleted = 0`, [paymentId]);
    if (!existing.length) throw new HttpError(404, 'Payment record not found.');
    if (!req.user.is_super_admin && Number(existing[0].tenant_id) !== req.user.id) {
      throw new HttpError(403, 'You can only delete payments recorded by your yard.');
    }

    await pool.query(
      `UPDATE vehicle_payments SET is_deleted = 1, deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [req.user.id, paymentId]
    );
    res.json({ message: 'Vehicle payment deleted.' });
  })
);

module.exports = router;
