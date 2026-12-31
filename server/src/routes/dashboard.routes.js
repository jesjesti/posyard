const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { getReadTenantScope } = require('../utils/tenant');

const router = express.Router();
router.use(requireAuth);

// GET /api/dashboard/summary
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const sScope = getReadTenantScope(req, 's.tenant_id');
    const poScope = getReadTenantScope(req, 'po.tenant_id');
    const today = new Date().toISOString().slice(0, 10);

    const [[salesToday]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(final_amount), 0) AS total
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED' AND sale_date = ?`,
      [...scope.params, today]
    );

    const [[salesTotals]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(final_amount), 0) AS total_billed,
              COALESCE(SUM(paid_amount), 0) AS total_upfront_paid
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED'`,
      scope.params
    );

    const [[customerSettlements]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM customer_payments
       WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );

    const [[poTotals]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total_purchased
       FROM purchase_orders
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'RECEIVED'`,
      scope.params
    );

    const [[vendorPayments]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid,
              COALESCE(SUM(write_off_amount), 0) AS total_write_off
       FROM vendor_payments
       WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );

    const [[transportTotals]] = await pool.query(
      `SELECT COALESCE(SUM(transport_cost), 0) AS total_freight,
              COALESCE(SUM(transport_paid_amount), 0) AS total_upfront_paid
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED' AND transport_vehicle_id IS NOT NULL`,
      scope.params
    );

    const [[vehiclePayments]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM vehicle_payments
       WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );

    const [[accountingToday]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN entry_type = 'DEBIT' THEN amount ELSE 0 END), 0) AS debit_today,
         COALESCE(SUM(CASE WHEN entry_type = 'CREDIT' THEN amount ELSE 0 END), 0) AS credit_today
       FROM accounting_entries
       WHERE ${scope.clause} AND is_deleted = 0 AND entry_date = ?`,
      [...scope.params, today]
    );

    // Low stock based on yard stock (or per-yard low stocks for super admin)
    let lowStockProducts = [];
    if (scope.isAllTenants) {
      const [rows] = await pool.query(
        `SELECT p.id, p.name, p.unit, ps.stock_qty, ps.low_stock_threshold, p.selling_price, u.business_name AS tenant_name
         FROM product_stocks ps
         JOIN products p ON p.id = ps.product_id
         JOIN users u ON u.id = ps.tenant_id
         WHERE p.is_deleted = 0 AND p.is_active = 1 AND u.is_deleted = 0 AND ps.stock_qty <= ps.low_stock_threshold
         ORDER BY ps.stock_qty ASC
         LIMIT 8`
      );
      lowStockProducts = rows;
    } else {
      const [rows] = await pool.query(
        `SELECT p.id, p.name, p.unit, COALESCE(ps.stock_qty, 0) AS stock_qty,
                COALESCE(ps.low_stock_threshold, p.low_stock_threshold) AS low_stock_threshold,
                p.selling_price
         FROM products p
         LEFT JOIN product_stocks ps ON ps.product_id = p.id AND ps.tenant_id = ?
         WHERE p.is_deleted = 0 AND p.is_active = 1
           AND COALESCE(ps.stock_qty, 0) <= COALESCE(ps.low_stock_threshold, p.low_stock_threshold)
         ORDER BY stock_qty ASC
         LIMIT 8`,
        [scope.tenantId]
      );
      lowStockProducts = rows;
    }

    const [recentSales] = await pool.query(
      `SELECT s.id, s.invoice_number, s.customer_name, s.sale_date, s.final_amount, s.payment_status, s.is_gst_applied, s.status, u.business_name AS tenant_name
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${sScope.clause} AND s.is_deleted = 0
       ORDER BY s.created_at DESC
       LIMIT 6`,
      sScope.params
    );

    const [[profitToday]] = await pool.query(
      `SELECT COALESCE(SUM(si.profit_amount), 0) AS total_profit
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED' AND s.sale_date = ?`,
      [...sScope.params, today]
    );

    const [creditSales] = await pool.query(
      `SELECT s.id, s.invoice_number, s.customer_id, s.customer_name, s.sale_date,
              s.final_amount, s.paid_amount, s.balance_amount, s.payment_status,
              u.business_name AS tenant_name
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED'
         AND s.payment_status IN ('CREDIT', 'PARTIAL') AND s.balance_amount > 0
       ORDER BY s.sale_date DESC, s.id DESC
       LIMIT 8`,
      sScope.params
    );

    const [creditTransport] = await pool.query(
      `SELECT s.id, s.invoice_number, s.sale_date, s.customer_name,
              tv.id AS vehicle_id, tv.vehicle_number, tv.driver_name,
              s.transport_cost, s.transport_paid_amount,
              (s.transport_cost - s.transport_paid_amount) AS balance_due,
              s.transport_payment_status, u.business_name AS tenant_name
       FROM sales s
       JOIN transport_vehicles tv ON tv.id = s.transport_vehicle_id
       JOIN users u ON u.id = s.tenant_id
       WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED'
         AND s.transport_payment_status IN ('CREDIT', 'PARTIAL')
         AND (s.transport_cost - s.transport_paid_amount) > 0
       ORDER BY s.sale_date DESC, s.id DESC
       LIMIT 8`,
      sScope.params
    );

    const [recentPurchases] = await pool.query(
      `SELECT po.id, po.po_number, v.name AS vendor_name, po.order_date, po.vehicle_number, po.total_amount, po.status, u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE ${poScope.clause} AND po.is_deleted = 0
       ORDER BY po.created_at DESC
       LIMIT 6`,
      poScope.params
    );

    const customerReceivable = Math.max(
      0,
      Number(salesTotals.total_billed) - Number(salesTotals.total_upfront_paid) - Number(customerSettlements.total_paid)
    );
    const vendorPayable = Math.max(
      0,
      Number(poTotals.total_purchased) - Number(vendorPayments.total_paid) - Number(vendorPayments.total_write_off)
    );
    const transportPayable = Math.max(
      0,
      Number(transportTotals.total_freight) - Number(transportTotals.total_upfront_paid) - Number(vehiclePayments.total_paid)
    );

    res.json({
      today,
      kpis: {
        salesTodayCount: Number(salesToday.count),
        salesTodayAmount: Number(salesToday.total),
        profitToday: Number(profitToday.total_profit),
        customerReceivable: Number(customerReceivable.toFixed(2)),
        vendorPayable: Number(vendorPayable.toFixed(2)),
        transportPayable: Number(transportPayable.toFixed(2)),
        creditSalesCount: creditSales.length,
        creditTransportCount: creditTransport.length,
        debitToday: Number(accountingToday.debit_today),
        creditToday: Number(accountingToday.credit_today),
        totalSalesCount: Number(salesTotals.count),
        totalPurchaseCount: Number(poTotals.count),
      },
      lowStockProducts,
      creditSales,
      creditTransport,
      recentSales,
      recentPurchases,
    });
  })
);

module.exports = router;
