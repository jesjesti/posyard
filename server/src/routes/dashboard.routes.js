const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { getReadTenantScope } = require('../utils/tenant');

const router = express.Router();
router.use(requireAuth);

// GET /api/dashboard/summary - focused on "What happened today?" with product & yard breakdowns for charts
router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const sScope = getReadTenantScope(req, 's.tenant_id');
    const today = req.query.date ? String(req.query.date).slice(0, 10) : new Date().toISOString().slice(0, 10);

    // Today's sales KPIs
    const [[salesToday]] = await pool.query(
      `SELECT COUNT(*) AS count,
              COALESCE(SUM(final_amount), 0) AS total_sales,
              COALESCE(SUM(paid_amount), 0) AS upfront_paid,
              COALESCE(SUM(balance_amount), 0) AS credit_today
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED' AND sale_date = ?`,
      [...scope.params, today]
    );

    // Today's customer credit settlements received (separate from upfront bill payment)
    const [[settlementsToday]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total_settled
       FROM customer_payments
       WHERE ${scope.clause} AND is_deleted = 0 AND payment_date = ?`,
      [...scope.params, today]
    );

    // Today's estimated profit (from frozen sale_items snapshot)
    const [[profitToday]] = await pool.query(
      `SELECT COALESCE(SUM(si.profit_amount), 0) AS total_profit
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED' AND s.sale_date = ?`,
      [...sScope.params, today]
    );

    // Overall outstanding totals (for secondary context on cards)
    const [[overallSales]] = await pool.query(
      `SELECT COALESCE(SUM(final_amount), 0) AS total_billed,
              COALESCE(SUM(paid_amount), 0) AS total_upfront
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED'`,
      scope.params
    );
    const [[overallSettlements]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_settled
       FROM customer_payments
       WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );

    // Today's sales grouped by PRODUCT (for product chart & visual list)
    const [salesByProductToday] = await pool.query(
      `SELECT si.product_id, si.product_name, si.unit,
              SUM(si.quantity) AS total_qty,
              SUM(si.line_total) AS total_revenue,
              SUM(si.profit_amount) AS total_profit,
              COUNT(DISTINCT s.id) AS bill_count
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED' AND s.sale_date = ?
       GROUP BY si.product_id, si.product_name, si.unit
       ORDER BY total_revenue DESC
       LIMIT 12`,
      [...sScope.params, today]
    );

    // Today's payment modes breakdown (cash vs UPI vs bank etc.)
    const [paymentModesToday] = await pool.query(
      `SELECT payment_mode, SUM(paid_amount) AS amount
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED' AND sale_date = ? AND paid_amount > 0
       GROUP BY payment_mode`,
      [...scope.params, today]
    );

    // Low stock list (yard-scoped or all yards)
    let lowStockProducts = [];
    if (scope.isAllTenants) {
      const [rows] = await pool.query(
        `SELECT p.id, p.name, p.unit, ps.stock_qty, ps.low_stock_threshold, u.id AS tenant_id, u.business_name AS tenant_name
         FROM product_stocks ps
         JOIN products p ON p.id = ps.product_id
         JOIN users u ON u.id = ps.tenant_id
         WHERE p.is_deleted = 0 AND p.is_active = 1 AND u.is_deleted = 0 AND u.is_super_admin = 0
           AND ps.stock_qty <= ps.low_stock_threshold
         ORDER BY ps.stock_qty ASC
         LIMIT 12`
      );
      lowStockProducts = rows;
    } else {
      const [rows] = await pool.query(
        `SELECT p.id, p.name, p.unit, COALESCE(ps.stock_qty, 0) AS stock_qty,
                COALESCE(ps.low_stock_threshold, p.low_stock_threshold) AS low_stock_threshold
         FROM products p
         LEFT JOIN product_stocks ps ON ps.product_id = p.id AND ps.tenant_id = ?
         WHERE p.is_deleted = 0 AND p.is_active = 1
           AND COALESCE(ps.stock_qty, 0) <= COALESCE(ps.low_stock_threshold, p.low_stock_threshold)
         ORDER BY stock_qty ASC
         LIMIT 12`,
        [scope.tenantId]
      );
      lowStockProducts = rows;
    }

    // Super Admin: Tenant (Yard) wise breakdown for TODAY + low stock count per yard
    let byTenantToday = [];
    if (req.user.is_super_admin) {
      const [rows] = await pool.query(
        `SELECT
           u.id AS tenant_id,
           u.business_name AS yard_name,
           COALESCE(s_agg.bill_count, 0) AS bill_count,
           COALESCE(s_agg.total_sales, 0) AS total_sales,
           COALESCE(s_agg.upfront_paid, 0) AS upfront_paid,
           COALESCE(s_agg.credit_amount, 0) AS credit_amount,
           COALESCE(cp_agg.settlements, 0) AS settlements_received,
           (COALESCE(s_agg.upfront_paid, 0) + COALESCE(cp_agg.settlements, 0)) AS total_received,
           COALESCE(ls_agg.low_stock_count, 0) AS low_stock_count
         FROM users u
         LEFT JOIN (
           SELECT tenant_id, COUNT(*) AS bill_count,
                  SUM(final_amount) AS total_sales,
                  SUM(paid_amount) AS upfront_paid,
                  SUM(balance_amount) AS credit_amount
           FROM sales
           WHERE is_deleted = 0 AND status = 'COMPLETED' AND sale_date = ?
           GROUP BY tenant_id
         ) s_agg ON s_agg.tenant_id = u.id
         LEFT JOIN (
           SELECT tenant_id, SUM(amount) AS settlements
           FROM customer_payments
           WHERE is_deleted = 0 AND payment_date = ? AND tenant_id IS NOT NULL
           GROUP BY tenant_id
         ) cp_agg ON cp_agg.tenant_id = u.id
         LEFT JOIN (
           SELECT ps.tenant_id, COUNT(*) AS low_stock_count
           FROM product_stocks ps
           JOIN products p ON p.id = ps.product_id
           WHERE p.is_deleted = 0 AND p.is_active = 1 AND ps.stock_qty <= ps.low_stock_threshold
           GROUP BY ps.tenant_id
         ) ls_agg ON ls_agg.tenant_id = u.id
         WHERE u.is_super_admin = 0 AND u.is_deleted = 0 AND u.is_active = 1
         ORDER BY total_sales DESC, u.business_name ASC`,
        [today, today]
      );
      byTenantToday = rows.map((r) => ({
        tenant_id: Number(r.tenant_id),
        yard_name: r.yard_name,
        bill_count: Number(r.bill_count),
        total_sales: Number(r.total_sales),
        upfront_paid: Number(r.upfront_paid),
        settlements_received: Number(r.settlements_received),
        total_received: Number(r.total_received),
        credit_amount: Number(r.credit_amount),
        low_stock_count: Number(r.low_stock_count),
      }));
    }

    // Last 7 days sales trend for quick context sparkline chart
    const [last7Days] = await pool.query(
      `SELECT sale_date AS date,
              COALESCE(SUM(final_amount), 0) AS total_sales,
              COALESCE(SUM(paid_amount), 0) AS total_paid,
              COALESCE(SUM(balance_amount), 0) AS total_credit
       FROM sales
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED'
         AND sale_date >= DATE_SUB(?, INTERVAL 6 DAY) AND sale_date <= ?
       GROUP BY sale_date
       ORDER BY sale_date ASC`,
      [...scope.params, today, today]
    );

    const totalReceivedToday = Number(salesToday.upfront_paid) + Number(settlementsToday.total_settled);
    const totalCreditOverall = Math.max(
      0,
      Number(overallSales.total_billed) - Number(overallSales.total_upfront) - Number(overallSettlements.total_settled)
    );

    res.json({
      date: today,
      kpis: {
        salesTodayAmount: Number(salesToday.total_sales),
        salesTodayCount: Number(salesToday.count),
        profitToday: Number(profitToday.total_profit),
        upfrontPaidToday: Number(salesToday.upfront_paid),
        settlementsToday: Number(settlementsToday.total_settled),
        settlementsTodayCount: Number(settlementsToday.count),
        totalReceivedToday,
        creditToday: Number(salesToday.credit_today),
        totalCreditOverall: Number(totalCreditOverall.toFixed(2)),
        lowStockCount: lowStockProducts.length,
      },
      salesByProductToday: salesByProductToday.map((p) => ({
        product_id: Number(p.product_id),
        product_name: p.product_name,
        unit: p.unit,
        total_qty: Number(p.total_qty),
        total_revenue: Number(p.total_revenue),
        total_profit: Number(p.total_profit),
        bill_count: Number(p.bill_count),
      })),
      paymentModesToday: paymentModesToday.map((m) => ({
        mode: m.payment_mode,
        amount: Number(m.amount),
      })),
      lowStockProducts,
      byTenantToday,
      last7Days: last7Days.map((d) => ({
        date: String(d.date).slice(0, 10),
        total_sales: Number(d.total_sales),
        total_paid: Number(d.total_paid),
        total_credit: Number(d.total_credit),
      })),
    });
  })
);

module.exports = router;
