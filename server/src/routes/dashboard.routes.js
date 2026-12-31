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
    const pScope = getReadTenantScope(req, 'p.tenant_id');
    const poScope = getReadTenantScope(req, 'po.tenant_id');
    const today = new Date().toISOString().slice(0, 10);

    const [[salesToday]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(final_amount), 0) AS total
       FROM sales
       WHERE ${scope.clause} AND status = 'COMPLETED' AND sale_date = ?`,
      [...scope.params, today]
    );

    const [[salesTotals]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(final_amount), 0) AS total_billed,
              COALESCE(SUM(paid_amount), 0) AS total_upfront_paid
       FROM sales
       WHERE ${scope.clause} AND status = 'COMPLETED'`,
      scope.params
    );

    const [[customerSettlements]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM customer_payments
       WHERE ${scope.clause}`,
      scope.params
    );

    const [[poTotals]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total_purchased
       FROM purchase_orders
       WHERE ${scope.clause} AND status = 'RECEIVED'`,
      scope.params
    );

    const [[poToday]] = await pool.query(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total
       FROM purchase_orders
       WHERE ${scope.clause} AND status = 'RECEIVED' AND order_date = ?`,
      [...scope.params, today]
    );

    const [[vendorPayments]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM vendor_payments
       WHERE ${scope.clause}`,
      scope.params
    );

    const [[accountingToday]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN entry_type = 'DEBIT' THEN amount ELSE 0 END), 0) AS debit_today,
         COALESCE(SUM(CASE WHEN entry_type = 'CREDIT' THEN amount ELSE 0 END), 0) AS credit_today
       FROM accounting_entries
       WHERE ${scope.clause} AND entry_date = ?`,
      [...scope.params, today]
    );

    const [[counts]] = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM vendors WHERE ${scope.clause} AND is_active = 1) AS vendors,
         (SELECT COUNT(*) FROM products WHERE ${scope.clause} AND is_active = 1) AS products,
         (SELECT COUNT(*) FROM customers WHERE ${scope.clause} AND is_active = 1) AS customers`,
      [...scope.params, ...scope.params, ...scope.params]
    );

    const [lowStockProducts] = await pool.query(
      `SELECT p.id, p.name, p.unit, p.stock_qty, p.low_stock_threshold, p.selling_price, u.business_name AS tenant_name
       FROM products p
       JOIN users u ON u.id = p.tenant_id
       WHERE ${pScope.clause} AND p.is_active = 1 AND p.stock_qty <= p.low_stock_threshold
       ORDER BY p.stock_qty ASC
       LIMIT 8`,
      pScope.params
    );

    const [recentSales] = await pool.query(
      `SELECT s.id, s.invoice_number, s.customer_name, s.sale_date, s.final_amount, s.payment_status, s.is_gst_applied, s.status, u.business_name AS tenant_name
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${sScope.clause}
       ORDER BY s.created_at DESC
       LIMIT 6`,
      sScope.params
    );

    const [recentPurchases] = await pool.query(
      `SELECT po.id, po.po_number, v.name AS vendor_name, po.order_date, po.vehicle_number, po.total_amount, po.status, u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE ${poScope.clause}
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
      Number(poTotals.total_purchased) - Number(vendorPayments.total_paid)
    );

    res.json({
      today,
      kpis: {
        salesTodayCount: Number(salesToday.count),
        salesTodayAmount: Number(salesToday.total),
        purchasesTodayCount: Number(poToday.count),
        purchasesTodayAmount: Number(poToday.total),
        customerReceivable: Number(customerReceivable.toFixed(2)),
        vendorPayable: Number(vendorPayable.toFixed(2)),
        debitToday: Number(accountingToday.debit_today),
        creditToday: Number(accountingToday.credit_today),
        totalSalesCount: Number(salesTotals.count),
        totalPurchaseCount: Number(poTotals.count),
      },
      counts: {
        vendors: Number(counts.vendors),
        products: Number(counts.products),
        customers: Number(counts.customers),
      },
      lowStockProducts,
      recentSales,
      recentPurchases,
    });
  })
);

module.exports = router;
