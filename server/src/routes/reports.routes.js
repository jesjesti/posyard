const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { getReadTenantScope } = require('../utils/tenant');
const { streamTabularReportPdf, money, qty, fmtDate } = require('../utils/pdfReport');
const { getGlobalBusinessName } = require('../utils/appSettings');
const { buildIntegratedLedger } = require('../utils/accountingLedger');
const { CUSTOMER_TYPES } = require('../utils/validators');
const { ATTENDANCE_LABELS, STAFF_PAYMENT_TYPE_LABELS } = require('../utils/staffWage');

const router = express.Router();
router.use(requireAuth);
router.use(
  asyncHandler(async (req, res, next) => {
    if (req.path.endsWith('/pdf')) {
      res.locals.globalBusinessName = await getGlobalBusinessName(getPool());
    }
    return next();
  })
);

async function resolveScopeLabel(pool, scope) {
  if (scope.isAllTenants) return 'All Yards (Consolidated)';
  const [rows] = await pool.query(`SELECT business_name FROM users WHERE id = ? LIMIT 1`, [scope.tenantId]);
  return rows.length ? rows[0].business_name : 'Selected Yard';
}

function buildDateFilter(from, to) {
  const parts = [];
  if (from) parts.push(`From: ${fmtDate(from)}`);
  if (to) parts.push(`To: ${fmtDate(to)}`);
  return parts;
}

// GET /api/reports/vendors/pdf
router.get(
  '/vendors/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const balance = String(req.query.balance || '').toUpperCase(); // DUE | SETTLED
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : null;

    const where = ['v.is_deleted = 0'];
    const params = [];
    if (vendorId && Number.isInteger(vendorId)) {
      where.push('v.id = ?');
      params.push(vendorId);
    }
    if (search) {
      where.push(`(v.name LIKE ? OR v.phone LIKE ? OR v.contact_person LIKE ? OR v.supplied_products LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const poWhere = scope.isAllTenants ? 'is_deleted = 0 AND status = "RECEIVED"' : 'is_deleted = 0 AND status = "RECEIVED" AND tenant_id = ?';
    const vpWhere = scope.isAllTenants ? 'is_deleted = 0' : 'is_deleted = 0 AND tenant_id = ?';
    const subParams = scope.isAllTenants ? [] : [scope.tenantId, scope.tenantId];

    let [rows] = await pool.query(
      `SELECT v.name, v.contact_person, v.phone, v.supplied_products,
              COALESCE(po_agg.total_purchased, 0) AS total_purchased,
              COALESCE(vp_agg.total_paid, 0) AS total_paid,
              COALESCE(vp_agg.total_write_off, 0) AS total_write_off,
              (COALESCE(po_agg.total_purchased, 0) - COALESCE(vp_agg.total_paid, 0) - COALESCE(vp_agg.total_write_off, 0)) AS balance_due
       FROM vendors v
       LEFT JOIN (SELECT vendor_id, SUM(total_amount) AS total_purchased FROM purchase_orders WHERE ${poWhere} GROUP BY vendor_id) po_agg ON po_agg.vendor_id = v.id
       LEFT JOIN (SELECT vendor_id, SUM(amount) AS total_paid, SUM(write_off_amount) AS total_write_off FROM vendor_payments WHERE ${vpWhere} GROUP BY vendor_id) vp_agg ON vp_agg.vendor_id = v.id
       WHERE ${where.join(' AND ')}
       ORDER BY v.name ASC`,
      [...subParams, ...params]
    );

    if (balance === 'DUE') rows = rows.filter((r) => Number(r.balance_due) > 0);
    if (balance === 'SETTLED') rows = rows.filter((r) => Number(r.balance_due) <= 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const totalPurchased = rows.reduce((s, r) => s + Number(r.total_purchased), 0);
    const totalPaid = rows.reduce((s, r) => s + Number(r.total_paid), 0);
    const totalWriteOff = rows.reduce((s, r) => s + Number(r.total_write_off), 0);
    const totalDue = rows.reduce((s, r) => s + Number(r.balance_due), 0);

    const filters = [`Scope: ${scopeLabel}`];
    if (vendorId && rows.length === 1) filters.push(`Vendor: ${rows[0].name}`);
    if (search) filters.push(`Search: "${search}"`);
    if (balance === 'DUE') filters.push('Balance: Pending Due Only');
    if (balance === 'SETTLED') filters.push('Balance: Settled Only');

    streamTabularReportPdf(res, {
      filename: 'vendors-report',
      title: 'Vendors & Suppliers Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'name', label: 'Vendor Name', weight: 2.2 },
        { key: 'contact', label: 'Contact / Phone', weight: 1.8 },
        { key: 'supplied_products', label: 'Materials', weight: 2 },
        { key: 'purchased_fmt', label: 'Purchased', weight: 1.3, align: 'right' },
        { key: 'paid_fmt', label: 'Paid', weight: 1.3, align: 'right' },
        { key: 'writeoff_fmt', label: 'Write-off', weight: 1.1, align: 'right' },
        { key: 'due_fmt', label: 'Balance Due', weight: 1.3, align: 'right' },
      ],
      rows: rows.map((r) => ({
        name: r.name,
        contact: [r.contact_person, r.phone].filter(Boolean).join(' / ') || '-',
        supplied_products: r.supplied_products || '-',
        purchased_fmt: money(r.total_purchased),
        paid_fmt: money(r.total_paid),
        writeoff_fmt: money(r.total_write_off),
        due_fmt: money(r.balance_due),
      })),
      totals: [
        { label: 'Total Purchased', value: money(totalPurchased) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        { label: 'Total Write-off', value: money(totalWriteOff), color: '#0369A1' },
        { label: 'Total Balance Due', value: money(totalDue), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/products/pdf
router.get(
  '/products/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const stockFilter = String(req.query.stock || '').toUpperCase(); // LOW | OUT
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const where = ['p.is_deleted = 0'];
    const params = [];
    if (productId && Number.isInteger(productId)) {
      where.push('p.id = ?');
      params.push(productId);
    }
    if (category) {
      where.push('p.category = ?');
      params.push(category);
    }
    if (search) {
      where.push(`(p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    let query;
    let queryParams;
    if (scope.isAllTenants) {
      query = `
        SELECT p.name, p.sku, p.category, p.unit, p.purchase_price, p.margin_type, p.margin_value,
               p.selling_price, p.low_stock_threshold, COALESCE(ps_all.total_stock, 0) AS stock_qty
        FROM products p
        LEFT JOIN (SELECT product_id, SUM(stock_qty) AS total_stock FROM product_stocks GROUP BY product_id) ps_all ON ps_all.product_id = p.id
        WHERE ${where.join(' AND ')}
        ORDER BY p.name ASC`;
      queryParams = params;
    } else {
      query = `
        SELECT p.name, p.sku, p.category, p.unit, p.purchase_price, p.margin_type, p.margin_value,
               p.selling_price, COALESCE(ps.low_stock_threshold, p.low_stock_threshold) AS low_stock_threshold,
               COALESCE(ps.stock_qty, 0) AS stock_qty
        FROM products p
        LEFT JOIN product_stocks ps ON ps.product_id = p.id AND ps.tenant_id = ?
        WHERE ${where.join(' AND ')}
        ORDER BY p.name ASC`;
      queryParams = [scope.tenantId, ...params];
    }

    let [rows] = await pool.query(query, queryParams);
    if (stockFilter === 'LOW') rows = rows.filter((r) => Number(r.stock_qty) <= Number(r.low_stock_threshold));
    if (stockFilter === 'OUT') rows = rows.filter((r) => Number(r.stock_qty) <= 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const totalStockValue = rows.reduce((s, r) => s + Number(r.stock_qty) * Number(r.purchase_price), 0);
    const lowCount = rows.filter((r) => Number(r.stock_qty) <= Number(r.low_stock_threshold)).length;

    const filters = [`Stock Scope: ${scopeLabel}`];
    if (category) filters.push(`Category: ${category}`);
    if (productId && rows.length === 1) filters.push(`Product: ${rows[0].name}`);
    if (search) filters.push(`Search: "${search}"`);
    if (stockFilter === 'LOW') filters.push('Filter: Low Stock Only');
    if (stockFilter === 'OUT') filters.push('Filter: Out of Stock Only');

    streamTabularReportPdf(res, {
      filename: 'products-stock-report',
      title: 'Products & Stock Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'name', label: 'Product Name', weight: 2.5 },
        { key: 'category', label: 'Category', weight: 1.4 },
        { key: 'unit', label: 'Unit', weight: 0.9, align: 'center' },
        { key: 'stock_fmt', label: 'In Stock', weight: 1.2, align: 'right' },
        { key: 'cost_fmt', label: 'Cost Price', weight: 1.3, align: 'right' },
        { key: 'margin_fmt', label: 'Margin', weight: 1.1, align: 'center' },
        { key: 'sell_fmt', label: 'Selling Price', weight: 1.3, align: 'right' },
        { key: 'val_fmt', label: 'Stock Value', weight: 1.5, align: 'right' },
      ],
      rows: rows.map((r) => ({
        name: r.sku ? `${r.name} (${r.sku})` : r.name,
        category: r.category || '-',
        unit: r.unit,
        stock_fmt: qty(r.stock_qty),
        cost_fmt: money(r.purchase_price),
        margin_fmt: r.margin_type === 'FIXED' ? `+${money(r.margin_value)}` : `${Number(r.margin_value).toFixed(1)}%`,
        sell_fmt: money(r.selling_price),
        val_fmt: money(Number(r.stock_qty) * Number(r.purchase_price)),
      })),
      totals: [
        { label: 'Products Listed', value: String(rows.length) },
        { label: 'Low Stock Items', value: String(lowCount), color: lowCount > 0 ? '#B45309' : '#15803D' },
        { label: 'Total Stock Value (at Cost)', value: money(totalStockValue), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/customers/pdf
router.get(
  '/customers/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customerType = String(req.query.type || '').toUpperCase();
    const balance = String(req.query.balance || '').toUpperCase(); // DUE | SETTLED
    const customerId = req.query.customerId ? Number(req.query.customerId) : null;

    const where = ['c.is_deleted = 0'];
    const params = [];
    if (customerId && Number.isInteger(customerId)) {
      where.push('c.id = ?');
      params.push(customerId);
    }
    if (search) {
      where.push(`(c.name LIKE ? OR c.phone LIKE ? OR c.company_name LIKE ? OR c.vehicle_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (CUSTOMER_TYPES.includes(customerType)) {
      where.push(`c.customer_type = ?`);
      params.push(customerType);
    }

    const salesWhere = scope.isAllTenants
      ? 'is_deleted = 0 AND status = "COMPLETED" AND customer_id IS NOT NULL'
      : 'is_deleted = 0 AND status = "COMPLETED" AND customer_id IS NOT NULL AND tenant_id = ?';
    const cpWhere = scope.isAllTenants ? 'is_deleted = 0' : 'is_deleted = 0 AND tenant_id = ?';
    const subParams = scope.isAllTenants ? [] : [scope.tenantId, scope.tenantId];

    let [rows] = await pool.query(
      `SELECT c.name, c.customer_type, c.company_name, c.phone, c.vehicle_number,
              COALESCE(s_agg.total_billed, 0) AS total_billed,
              (COALESCE(s_agg.total_upfront_paid, 0) + COALESCE(cp_agg.total_settlement_paid, 0)) AS total_paid,
              (COALESCE(s_agg.total_billed, 0) - COALESCE(s_agg.total_upfront_paid, 0) - COALESCE(cp_agg.total_settlement_paid, 0)) AS credit_balance
       FROM customers c
       LEFT JOIN (SELECT customer_id, SUM(final_amount) AS total_billed, SUM(paid_amount) AS total_upfront_paid FROM sales WHERE ${salesWhere} GROUP BY customer_id) s_agg ON s_agg.customer_id = c.id
       LEFT JOIN (SELECT customer_id, SUM(amount) AS total_settlement_paid FROM customer_payments WHERE ${cpWhere} GROUP BY customer_id) cp_agg ON cp_agg.customer_id = c.id
       WHERE ${where.join(' AND ')}
       ORDER BY c.name ASC`,
      [...subParams, ...params]
    );

    if (balance === 'DUE') rows = rows.filter((r) => Number(r.credit_balance) > 0);
    if (balance === 'SETTLED') rows = rows.filter((r) => Number(r.credit_balance) <= 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const totalBilled = rows.reduce((s, r) => s + Number(r.total_billed), 0);
    const totalPaid = rows.reduce((s, r) => s + Number(r.total_paid), 0);
    const totalDue = rows.reduce((s, r) => s + Number(r.credit_balance), 0);

    const typeLabels = { WALK_IN: 'Walk-in', REGISTERED: 'Registered', DRIVER: 'Driver' };
    const filters = [`Scope: ${scopeLabel}`];
    if (customerId && rows.length === 1) filters.push(`Customer: ${rows[0].name}`);
    if (search) filters.push(`Search: "${search}"`);
    if (CUSTOMER_TYPES.includes(customerType)) filters.push(`Type: ${typeLabels[customerType]}`);
    if (balance === 'DUE') filters.push('Balance: Credit Due Only');
    if (balance === 'SETTLED') filters.push('Balance: No Due Only');

    streamTabularReportPdf(res, {
      filename: 'customers-report',
      title: 'Customers & Credit Balance Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'name', label: 'Customer Name', weight: 2.2 },
        { key: 'type_fmt', label: 'Type', weight: 1.1, align: 'center' },
        { key: 'phone_veh', label: 'Phone / Vehicle', weight: 1.8 },
        { key: 'billed_fmt', label: 'Total Billed', weight: 1.4, align: 'right' },
        { key: 'paid_fmt', label: 'Total Paid', weight: 1.4, align: 'right' },
        { key: 'due_fmt', label: 'Credit Due', weight: 1.4, align: 'right' },
      ],
      rows: rows.map((r) => ({
        name: r.company_name ? `${r.name} (${r.company_name})` : r.name,
        type_fmt: typeLabels[r.customer_type] || r.customer_type,
        phone_veh: [r.phone, r.vehicle_number].filter(Boolean).join(' / ') || '-',
        billed_fmt: money(r.total_billed),
        paid_fmt: money(r.total_paid),
        due_fmt: money(r.credit_balance),
      })),
      totals: [
        { label: 'Total Billed', value: money(totalBilled) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        { label: 'Total Credit Due', value: money(totalDue), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/vehicles/pdf
router.get(
  '/vehicles/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const balance = String(req.query.balance || '').toUpperCase();
    const vehicleId = req.query.vehicleId ? Number(req.query.vehicleId) : null;

    const where = ['tv.is_deleted = 0'];
    const params = [];
    if (vehicleId && Number.isInteger(vehicleId)) {
      where.push('tv.id = ?');
      params.push(vehicleId);
    }
    if (search) {
      where.push(`(tv.vehicle_number LIKE ? OR tv.driver_name LIKE ? OR tv.driver_phone LIKE ? OR tv.owner_name LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const salesWhere = scope.isAllTenants
      ? 'is_deleted = 0 AND status = "COMPLETED" AND transport_vehicle_id IS NOT NULL'
      : 'is_deleted = 0 AND status = "COMPLETED" AND transport_vehicle_id IS NOT NULL AND tenant_id = ?';
    const vpWhere = scope.isAllTenants ? 'is_deleted = 0' : 'is_deleted = 0 AND tenant_id = ?';
    const subParams = scope.isAllTenants ? [] : [scope.tenantId, scope.tenantId];

    let [rows] = await pool.query(
      `SELECT tv.vehicle_number, tv.vehicle_type, tv.driver_name, tv.driver_phone, tv.owner_name,
              COALESCE(s_agg.trip_count, 0) AS trip_count,
              COALESCE(s_agg.total_freight, 0) AS total_freight,
              (COALESCE(s_agg.total_upfront_paid, 0) + COALESCE(vp_agg.total_settlement_paid, 0)) AS total_paid,
              (COALESCE(s_agg.total_freight, 0) - COALESCE(s_agg.total_upfront_paid, 0) - COALESCE(vp_agg.total_settlement_paid, 0)) AS balance_due
       FROM transport_vehicles tv
       LEFT JOIN (SELECT transport_vehicle_id, COUNT(*) AS trip_count, SUM(transport_cost) AS total_freight, SUM(transport_paid_amount) AS total_upfront_paid FROM sales WHERE ${salesWhere} GROUP BY transport_vehicle_id) s_agg ON s_agg.transport_vehicle_id = tv.id
       LEFT JOIN (SELECT vehicle_id, SUM(amount) AS total_settlement_paid FROM vehicle_payments WHERE ${vpWhere} GROUP BY vehicle_id) vp_agg ON vp_agg.vehicle_id = tv.id
       WHERE ${where.join(' AND ')}
       ORDER BY tv.vehicle_number ASC`,
      [...subParams, ...params]
    );

    if (balance === 'DUE') rows = rows.filter((r) => Number(r.balance_due) > 0);
    if (balance === 'SETTLED') rows = rows.filter((r) => Number(r.balance_due) <= 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const totalFreight = rows.reduce((s, r) => s + Number(r.total_freight), 0);
    const totalPaid = rows.reduce((s, r) => s + Number(r.total_paid), 0);
    const totalDue = rows.reduce((s, r) => s + Number(r.balance_due), 0);

    const filters = [`Scope: ${scopeLabel}`];
    if (vehicleId && rows.length === 1) filters.push(`Vehicle: ${rows[0].vehicle_number}`);
    if (search) filters.push(`Search: "${search}"`);
    if (balance === 'DUE') filters.push('Balance: Pending Due Only');
    if (balance === 'SETTLED') filters.push('Balance: Settled Only');

    streamTabularReportPdf(res, {
      filename: 'transport-vehicles-report',
      title: 'Transport Vehicles Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'vehicle_number', label: 'Vehicle #', weight: 1.5 },
        { key: 'vehicle_type', label: 'Type', weight: 1.1 },
        { key: 'driver', label: 'Driver / Phone', weight: 2.0 },
        { key: 'trip_count', label: 'Trips', weight: 0.8, align: 'center' },
        { key: 'freight_fmt', label: 'Transport Earned', weight: 1.4, align: 'right' },
        { key: 'paid_fmt', label: 'Paid', weight: 1.4, align: 'right' },
        { key: 'due_fmt', label: 'Balance Due', weight: 1.4, align: 'right' },
      ],
      rows: rows.map((r) => ({
        vehicle_number: r.vehicle_number,
        vehicle_type: r.vehicle_type,
        driver: [r.driver_name, r.driver_phone].filter(Boolean).join(' / ') || '-',
        trip_count: String(r.trip_count),
        freight_fmt: money(r.total_freight),
        paid_fmt: money(r.total_paid),
        due_fmt: money(r.balance_due),
      })),
      totals: [
        { label: 'Total Transport Earned', value: money(totalFreight) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        { label: 'Total Balance Due', value: money(totalDue), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/purchases/pdf
router.get(
  '/purchases/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'po.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : null;
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const status = String(req.query.status || '').toUpperCase();
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 'po.is_deleted = 0'];
    const params = [...scope.params];

    if (search) {
      where.push(`(po.po_number LIKE ? OR v.name LIKE ? OR po.vehicle_number LIKE ? OR po.driver_name LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (vendorId && Number.isInteger(vendorId)) {
      where.push('po.vendor_id = ?');
      params.push(vendorId);
    }
    if (productId && Number.isInteger(productId)) {
      where.push('EXISTS (SELECT 1 FROM purchase_order_items px WHERE px.purchase_order_id = po.id AND px.product_id = ?)');
      params.push(productId);
    }
    if (['RECEIVED', 'CANCELLED'].includes(status)) {
      where.push('po.status = ?');
      params.push(status);
    }
    if (from) {
      where.push('po.order_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('po.order_date <= ?');
      params.push(to);
    }

    const [rows] = await pool.query(
      `SELECT po.po_number, po.order_date, po.vehicle_number, po.driver_name, po.total_amount, po.status,
              v.name AS vendor_name, u.business_name AS tenant_name,
              (SELECT GROUP_CONCAT(CONCAT(poi.product_name, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM poi.quantity)), ' ', poi.unit, ')') SEPARATOR ', ')
               FROM purchase_order_items poi WHERE poi.purchase_order_id = po.id) AS item_summary
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY po.order_date DESC, po.id DESC`,
      params
    );

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const totalReceived = rows.filter((r) => r.status === 'RECEIVED').reduce((s, r) => s + Number(r.total_amount), 0);

    const filters = [`Yard: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (vendorId && Number.isInteger(vendorId)) {
      const [[vRow]] = await pool.query('SELECT name FROM vendors WHERE id = ? LIMIT 1', [vendorId]);
      if (vRow) filters.push(`Vendor: ${vRow.name}`);
    }
    if (productId && Number.isInteger(productId)) {
      const [[pRow]] = await pool.query('SELECT name FROM products WHERE id = ? LIMIT 1', [productId]);
      if (pRow) filters.push(`Product: ${pRow.name}`);
    }
    if (search) filters.push(`Search: "${search}"`);
    if (status) filters.push(`Status: ${status}`);

    streamTabularReportPdf(res, {
      filename: 'purchase-orders-report',
      title: 'Purchase Orders Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'order_date_fmt', label: 'Date', weight: 1.1 },
        { key: 'po_number', label: 'PO #', weight: 1.4 },
        { key: 'tenant_name', label: 'Yard', weight: 1.3 },
        { key: 'vendor_name', label: 'Vendor', weight: 1.6 },
        { key: 'item_summary', label: 'Items', weight: 2.2 },
        { key: 'vehicle_number', label: 'Vehicle #', weight: 1.2 },
        { key: 'status', label: 'Status', weight: 1.0, align: 'center' },
        { key: 'total_fmt', label: 'Amount', weight: 1.3, align: 'right' },
      ],
      rows: rows.map((r) => ({
        order_date_fmt: fmtDate(r.order_date),
        po_number: r.po_number,
        tenant_name: r.tenant_name,
        vendor_name: r.vendor_name,
        item_summary: r.item_summary || '-',
        vehicle_number: r.vehicle_number || '-',
        status: r.status,
        total_fmt: money(r.total_amount),
      })),
      totals: [
        { label: 'Total Orders', value: String(rows.length) },
        { label: 'Total Received Value', value: money(totalReceived), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/sales/pdf
router.get(
  '/sales/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 's.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const paymentStatus = String(req.query.paymentStatus || '').toUpperCase();
    const gstBill = String(req.query.gstBill || '').toUpperCase(); // YES | NO
    const customerId = req.query.customerId ? Number(req.query.customerId) : null;
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const vehicleId = req.query.vehicleId ? Number(req.query.vehicleId) : null;
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 's.is_deleted = 0'];
    const params = [...scope.params];

    if (search) {
      where.push(`(s.invoice_number LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ? OR s.vehicle_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (customerId && Number.isInteger(customerId)) {
      where.push('s.customer_id = ?');
      params.push(customerId);
    }
    if (vehicleId && Number.isInteger(vehicleId)) {
      where.push('s.transport_vehicle_id = ?');
      params.push(vehicleId);
    }
    if (productId && Number.isInteger(productId)) {
      where.push('EXISTS (SELECT 1 FROM sale_items sx WHERE sx.sale_id = s.id AND sx.product_id = ?)');
      params.push(productId);
    }
    if (['PAID', 'PARTIAL', 'CREDIT'].includes(paymentStatus)) {
      where.push('s.payment_status = ?');
      params.push(paymentStatus);
    }
    if (gstBill === 'YES') where.push('s.is_gst_applied = 1');
    if (gstBill === 'NO') where.push('s.is_gst_applied = 0');
    if (from) {
      where.push('s.sale_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('s.sale_date <= ?');
      params.push(to);
    }

    const [rows] = await pool.query(
      `SELECT s.invoice_number, s.sale_date, s.customer_name, s.vehicle_number, s.final_amount,
              s.paid_amount, s.balance_amount, s.payment_status, s.is_gst_applied, s.status,
              s.transport_cost, u.business_name AS tenant_name,
              (SELECT GROUP_CONCAT(CONCAT(si.product_name, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM si.quantity)), ' ', si.unit, ')') SEPARATOR ', ')
               FROM sale_items si WHERE si.sale_id = s.id) AS item_summary
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY s.sale_date DESC, s.id DESC`,
      params
    );

    const activeRows = rows.filter((r) => r.status === 'COMPLETED');
    const totalSales = activeRows.reduce((s, r) => s + Number(r.final_amount), 0);
    const totalPaid = activeRows.reduce((s, r) => s + Number(r.paid_amount), 0);
    const totalCredit = activeRows.reduce((s, r) => s + Number(r.balance_amount), 0);
    const totalFreight = activeRows.reduce((s, r) => s + Number(r.transport_cost || 0), 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Yard: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (customerId && Number.isInteger(customerId)) {
      const [[cRow]] = await pool.query('SELECT name FROM customers WHERE id = ? LIMIT 1', [customerId]);
      if (cRow) filters.push(`Customer: ${cRow.name}`);
    }
    if (productId && Number.isInteger(productId)) {
      const [[pRow]] = await pool.query('SELECT name FROM products WHERE id = ? LIMIT 1', [productId]);
      if (pRow) filters.push(`Product: ${pRow.name}`);
    }
    if (vehicleId && Number.isInteger(vehicleId)) {
      const [[tvRow]] = await pool.query('SELECT vehicle_number FROM transport_vehicles WHERE id = ? LIMIT 1', [vehicleId]);
      if (tvRow) filters.push(`Vehicle: ${tvRow.vehicle_number}`);
    }
    if (search) filters.push(`Search: "${search}"`);
    if (paymentStatus) filters.push(`Payment: ${paymentStatus}`);
    if (gstBill) filters.push(`GST Bill: ${gstBill}`);

    streamTabularReportPdf(res, {
      filename: 'sales-report',
      title: 'Sales & Billing Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'invoice_number', label: 'Invoice #', weight: 1.3 },
        { key: 'tenant_name', label: 'Yard', weight: 1.2 },
        { key: 'customer_name', label: 'Customer', weight: 1.5 },
        { key: 'item_summary', label: 'Items', weight: 2.0 },
        { key: 'gst_fmt', label: 'GST', weight: 0.6, align: 'center' },
        { key: 'total_fmt', label: 'Final', weight: 1.2, align: 'right' },
        { key: 'paid_fmt', label: 'Paid', weight: 1.1, align: 'right' },
        { key: 'due_fmt', label: 'Credit', weight: 1.1, align: 'right' },
        { key: 'status_fmt', label: 'Status', weight: 0.9, align: 'center' },
      ],
      rows: rows.map((r) => ({
        date_fmt: fmtDate(r.sale_date),
        invoice_number: r.invoice_number,
        tenant_name: r.tenant_name,
        customer_name: r.customer_name,
        item_summary: r.item_summary || '-',
        gst_fmt: r.is_gst_applied ? 'Yes' : 'No',
        total_fmt: money(r.final_amount),
        paid_fmt: money(r.paid_amount),
        due_fmt: money(r.balance_amount),
        status_fmt: r.status === 'CANCELLED' ? 'CANCELLED' : r.payment_status,
      })),
      totals: [
        { label: 'Total Sales Value', value: money(totalSales), color: '#1E3A5F' },
        { label: 'Paid on Bills', value: money(totalPaid), color: '#15803D' },
        { label: 'Credit Balance', value: money(totalCredit), color: '#B91C1C' },
        { label: 'Transport Charges', value: money(totalFreight) },
      ],
    });
  })
);

// GET /api/reports/accounting/pdf
router.get(
  '/accounting/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'ae.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const entryType = String(req.query.type || '').toUpperCase();
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();
    const partyName = typeof req.query.partyName === 'string' ? req.query.partyName.trim() : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 'ae.is_deleted = 0'];
    const params = [...scope.params];

    if (search) {
      where.push(`(ae.title LIKE ? OR ae.category LIKE ? OR ae.other_category_details LIKE ? OR ae.party_name LIKE ? OR ae.notes LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (['DEBIT', 'CREDIT'].includes(entryType)) {
      where.push('ae.entry_type = ?');
      params.push(entryType);
    }
    if (category) {
      where.push('ae.category = ?');
      params.push(category);
    }
    if (['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'].includes(paymentMode)) {
      where.push('ae.payment_mode = ?');
      params.push(paymentMode);
    }
    if (partyName) {
      where.push('ae.party_name LIKE ?');
      params.push(`%${partyName}%`);
    }
    if (from) {
      where.push('ae.entry_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('ae.entry_date <= ?');
      params.push(to);
    }

    const [rows] = await pool.query(
      `SELECT ae.entry_date, ae.entry_type, ae.category, ae.other_category_details, ae.title,
              ae.party_name, ae.payment_mode, ae.amount, u.business_name AS tenant_name
       FROM accounting_entries ae
       JOIN users u ON u.id = ae.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY ae.entry_date DESC, ae.id DESC`,
      params
    );

    const totalDebit = rows.filter((r) => r.entry_type === 'DEBIT').reduce((s, r) => s + Number(r.amount), 0);
    const totalCredit = rows.filter((r) => r.entry_type === 'CREDIT').reduce((s, r) => s + Number(r.amount), 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Scope: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (search) filters.push(`Search: "${search}"`);
    if (entryType) filters.push(`Type: ${entryType}`);
    if (category) filters.push(`Category: ${category}`);
    if (paymentMode) filters.push(`Mode: ${paymentMode}`);
    if (partyName) filters.push(`Party: "${partyName}"`);

    streamTabularReportPdf(res, {
      filename: 'accounting-daybook-report',
      title: 'Accounting / Daybook Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'tenant_name', label: 'Yard / Office', weight: 1.3 },
        { key: 'entry_type', label: 'Type', weight: 0.9, align: 'center' },
        { key: 'category_fmt', label: 'Category', weight: 1.5 },
        { key: 'title', label: 'Description', weight: 2.2 },
        { key: 'party_name', label: 'Party', weight: 1.3 },
        { key: 'payment_mode', label: 'Mode', weight: 1.0 },
        { key: 'amount_fmt', label: 'Amount', weight: 1.3, align: 'right' },
      ],
      rows: rows.map((r) => ({
        date_fmt: fmtDate(r.entry_date),
        tenant_name: r.tenant_name,
        entry_type: r.entry_type,
        category_fmt: r.category === 'Other' && r.other_category_details ? `Other (${r.other_category_details})` : r.category,
        title: r.title,
        party_name: r.party_name || '-',
        payment_mode: r.payment_mode,
        amount_fmt: `${r.entry_type === 'CREDIT' ? '+' : '-'} ${money(r.amount)}`,
      })),
      totals: [
        { label: 'Total Credit (In)', value: money(totalCredit), color: '#15803D' },
        { label: 'Total Debit (Out)', value: money(totalDebit), color: '#B91C1C' },
        { label: 'Net Balance', value: money(totalCredit - totalDebit), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/vendors/:id/ledger/pdf
router.get(
  '/vendors/:id/ledger/pdf',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.params.id);
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const section = String(req.query.section || 'ALL').toUpperCase(); // ALL | PAYMENTS | PURCHASES
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();

    const [vendors] = await pool.query(`SELECT * FROM vendors WHERE id = ? AND is_deleted = 0`, [vendorId]);
    if (!vendors.length) return res.status(404).json({ message: 'Vendor not found.' });
    const vendor = vendors[0];

    const payWhere = ['vp.vendor_id = ?', 'vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
    const payParams = [vendorId, ...scope.params];
    if (from) { payWhere.push('vp.payment_date >= ?'); payParams.push(from); }
    if (to) { payWhere.push('vp.payment_date <= ?'); payParams.push(to); }
    if (['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'].includes(paymentMode)) {
      payWhere.push('vp.payment_mode = ?');
      payParams.push(paymentMode);
    }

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
      `SELECT po.po_number, po.order_date, po.vehicle_number, po.total_amount, po.status, u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN users u ON u.id = po.tenant_id
       WHERE ${poWhere.join(' AND ')}
       ORDER BY po.order_date DESC, po.id DESC`,
      poParams
    );

    const rows = [];
    if (section === 'ALL' || section === 'PURCHASES') {
      purchases.forEach((p) => {
        rows.push({
          sort_date: String(p.order_date).slice(0, 10),
          date_fmt: fmtDate(p.order_date),
          kind: 'Purchase PO',
          ref: p.po_number,
          yard: p.tenant_name,
          details: [p.vehicle_number ? `Veh: ${p.vehicle_number}` : null, p.status].filter(Boolean).join(' | '),
          amount_in: p.status === 'RECEIVED' ? money(p.total_amount) : 'Cancelled',
          amount_out: '-',
          write_off: '-',
        });
      });
    }
    if (section === 'ALL' || section === 'PAYMENTS') {
      payments.forEach((p) => {
        rows.push({
          sort_date: String(p.payment_date).slice(0, 10),
          date_fmt: fmtDate(p.payment_date),
          kind: 'Payout',
          ref: p.reference_no || '-',
          yard: p.paid_by_label,
          details: [p.payment_mode, p.notes].filter(Boolean).join(' | '),
          amount_in: '-',
          amount_out: money(p.amount),
          write_off: Number(p.write_off_amount) > 0 ? money(p.write_off_amount) : '-',
        });
      });
    }
    rows.sort((a, b) => b.sort_date.localeCompare(a.sort_date));

    const totalPurchased = purchases.filter((p) => p.status === 'RECEIVED').reduce((s, p) => s + Number(p.total_amount), 0);
    const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
    const totalWriteOff = payments.reduce((s, p) => s + Number(p.write_off_amount || 0), 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Vendor: ${vendor.name}`, `Scope: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (section !== 'ALL') filters.push(`Showing: ${section === 'PAYMENTS' ? 'Payouts Only' : 'Purchases Only'}`);

    streamTabularReportPdf(res, {
      filename: `vendor-ledger-${vendor.name}`,
      title: `Vendor Ledger — ${vendor.name}`,
      businessName: req.user.business_name,
      subtitle: [vendor.contact_person, vendor.phone, scopeLabel].filter(Boolean).join('  •  '),
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'kind', label: 'Entry', weight: 1.0, align: 'center' },
        { key: 'ref', label: 'PO / Ref #', weight: 1.3 },
        { key: 'yard', label: 'Yard / Paid By', weight: 1.4 },
        { key: 'details', label: 'Mode / Details', weight: 2.0 },
        { key: 'amount_in', label: 'Purchased', weight: 1.2, align: 'right' },
        { key: 'amount_out', label: 'Paid', weight: 1.2, align: 'right' },
        { key: 'write_off', label: 'Write-off', weight: 1.0, align: 'right' },
      ],
      rows,
      totals: [
        { label: 'Total Purchased', value: money(totalPurchased) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        { label: 'Total Write-off', value: money(totalWriteOff), color: '#0369A1' },
        { label: 'Balance Due', value: money(totalPurchased - totalPaid - totalWriteOff), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/customers/:id/ledger/pdf
router.get(
  '/customers/:id/ledger/pdf',
  asyncHandler(async (req, res) => {
    const customerId = Number(req.params.id);
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const section = String(req.query.section || 'ALL').toUpperCase(); // ALL | PAYMENTS | SALES
    const paymentStatus = String(req.query.paymentStatus || '').toUpperCase();

    const [customers] = await pool.query(`SELECT * FROM customers WHERE id = ? AND is_deleted = 0`, [customerId]);
    if (!customers.length) return res.status(404).json({ message: 'Customer not found.' });
    const customer = customers[0];

    const sWhere = ['s.customer_id = ?', 's.is_deleted = 0', getReadTenantScope(req, 's.tenant_id').clause];
    const sParams = [customerId, ...scope.params];
    if (from) { sWhere.push('s.sale_date >= ?'); sParams.push(from); }
    if (to) { sWhere.push('s.sale_date <= ?'); sParams.push(to); }
    if (['PAID', 'PARTIAL', 'CREDIT'].includes(paymentStatus)) {
      sWhere.push('s.payment_status = ?');
      sParams.push(paymentStatus);
    }

    const cpWhere = ['cp.customer_id = ?', 'cp.is_deleted = 0', getReadTenantScope(req, 'cp.tenant_id').clause];
    const cpParams = [customerId, ...scope.params];
    if (from) { cpWhere.push('cp.payment_date >= ?'); cpParams.push(from); }
    if (to) { cpWhere.push('cp.payment_date <= ?'); cpParams.push(to); }

    const [sales] = await pool.query(
      `SELECT s.invoice_number, s.sale_date, s.final_amount, s.paid_amount, s.balance_amount, s.payment_status, s.status, u.business_name AS tenant_name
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

    const rows = [];
    if (section === 'ALL' || section === 'SALES') {
      sales.forEach((s) => {
        rows.push({
          sort_date: String(s.sale_date).slice(0, 10),
          date_fmt: fmtDate(s.sale_date),
          kind: 'Sale Bill',
          ref: s.invoice_number,
          yard: s.tenant_name,
          details: s.status === 'CANCELLED' ? 'Cancelled' : s.payment_status,
          billed: s.status === 'COMPLETED' ? money(s.final_amount) : 'Cancelled',
          paid: s.status === 'COMPLETED' ? money(s.paid_amount) : '-',
          credit: s.status === 'COMPLETED' ? money(s.balance_amount) : '-',
        });
      });
    }
    if (section === 'ALL' || section === 'PAYMENTS') {
      payments.forEach((p) => {
        rows.push({
          sort_date: String(p.payment_date).slice(0, 10),
          date_fmt: fmtDate(p.payment_date),
          kind: 'Settlement',
          ref: p.reference_no || '-',
          yard: p.received_by_label,
          details: [p.payment_mode, p.notes].filter(Boolean).join(' | '),
          billed: '-',
          paid: money(p.amount),
          credit: '-',
        });
      });
    }
    rows.sort((a, b) => b.sort_date.localeCompare(a.sort_date));

    const activeSales = sales.filter((s) => s.status === 'COMPLETED');
    const totalBilled = activeSales.reduce((s, x) => s + Number(x.final_amount), 0);
    const totalUpfront = activeSales.reduce((s, x) => s + Number(x.paid_amount), 0);
    const totalSettlement = payments.reduce((s, p) => s + Number(p.amount), 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Customer: ${customer.name}`, `Scope: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (section !== 'ALL') filters.push(`Showing: ${section === 'PAYMENTS' ? 'Settlements Only' : 'Sales Bills Only'}`);

    streamTabularReportPdf(res, {
      filename: `customer-ledger-${customer.name}`,
      title: `Customer Ledger — ${customer.name}`,
      businessName: req.user.business_name,
      subtitle: [customer.company_name, customer.phone, scopeLabel].filter(Boolean).join('  •  '),
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'kind', label: 'Entry', weight: 1.0, align: 'center' },
        { key: 'ref', label: 'Invoice / Ref #', weight: 1.3 },
        { key: 'yard', label: 'Yard / Received At', weight: 1.5 },
        { key: 'details', label: 'Status / Notes', weight: 1.9 },
        { key: 'billed', label: 'Billed', weight: 1.2, align: 'right' },
        { key: 'paid', label: 'Paid', weight: 1.2, align: 'right' },
        { key: 'credit', label: 'Bill Credit', weight: 1.1, align: 'right' },
      ],
      rows,
      totals: [
        { label: 'Total Billed', value: money(totalBilled) },
        { label: 'Paid on Bills', value: money(totalUpfront) },
        { label: 'Later Settlements', value: money(totalSettlement), color: '#15803D' },
        { label: 'Credit Balance', value: money(totalBilled - totalUpfront - totalSettlement), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/vehicles/:id/ledger/pdf
router.get(
  '/vehicles/:id/ledger/pdf',
  asyncHandler(async (req, res) => {
    const vehicleId = Number(req.params.id);
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const section = String(req.query.section || 'ALL').toUpperCase(); // ALL | PAYMENTS | TRIPS
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();

    const [vehicles] = await pool.query(`SELECT * FROM transport_vehicles WHERE id = ? AND is_deleted = 0`, [vehicleId]);
    if (!vehicles.length) return res.status(404).json({ message: 'Transport vehicle not found.' });
    const vehicle = vehicles[0];

    const tWhere = ['s.transport_vehicle_id = ?', 's.is_deleted = 0', getReadTenantScope(req, 's.tenant_id').clause];
    const tParams = [vehicleId, ...scope.params];
    if (from) { tWhere.push('s.sale_date >= ?'); tParams.push(from); }
    if (to) { tWhere.push('s.sale_date <= ?'); tParams.push(to); }

    const vpWhere = ['vp.vehicle_id = ?', 'vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
    const vpParams = [vehicleId, ...scope.params];
    if (from) { vpWhere.push('vp.payment_date >= ?'); vpParams.push(from); }
    if (to) { vpWhere.push('vp.payment_date <= ?'); vpParams.push(to); }
    if (['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'].includes(paymentMode)) {
      vpWhere.push('vp.payment_mode = ?');
      vpParams.push(paymentMode);
    }

    const [trips] = await pool.query(
      `SELECT s.invoice_number, s.sale_date, s.customer_name, s.transport_cost, s.transport_paid_amount,
              s.transport_payment_status, s.status, u.business_name AS tenant_name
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

    const rows = [];
    if (section === 'ALL' || section === 'TRIPS') {
      trips.forEach((t) => {
        rows.push({
          sort_date: String(t.sale_date).slice(0, 10),
          date_fmt: fmtDate(t.sale_date),
          kind: 'Trip',
          ref: t.invoice_number,
          yard: t.tenant_name,
          details: [t.customer_name, t.status === 'CANCELLED' ? 'Cancelled' : t.transport_payment_status].filter(Boolean).join(' | '),
          freight: t.status === 'COMPLETED' ? money(t.transport_cost) : 'Cancelled',
          paid: t.status === 'COMPLETED' ? money(t.transport_paid_amount) : '-',
        });
      });
    }
    if (section === 'ALL' || section === 'PAYMENTS') {
      payments.forEach((p) => {
        rows.push({
          sort_date: String(p.payment_date).slice(0, 10),
          date_fmt: fmtDate(p.payment_date),
          kind: 'Payout',
          ref: p.reference_no || '-',
          yard: p.paid_by_label,
          details: [p.payment_mode, p.notes].filter(Boolean).join(' | '),
          freight: '-',
          paid: money(p.amount),
        });
      });
    }
    rows.sort((a, b) => b.sort_date.localeCompare(a.sort_date));

    const completedTrips = trips.filter((t) => t.status === 'COMPLETED');
    const totalFreight = completedTrips.reduce((s, t) => s + Number(t.transport_cost), 0);
    const totalUpfront = completedTrips.reduce((s, t) => s + Number(t.transport_paid_amount), 0);
    const totalSettlements = payments.reduce((s, p) => s + Number(p.amount), 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Vehicle: ${vehicle.vehicle_number}`, `Scope: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (section !== 'ALL') filters.push(`Showing: ${section === 'PAYMENTS' ? 'Payouts Only' : 'Trips Only'}`);

    streamTabularReportPdf(res, {
      filename: `vehicle-ledger-${vehicle.vehicle_number}`,
      title: `Transport Vehicle Ledger — ${vehicle.vehicle_number}`,
      businessName: req.user.business_name,
      subtitle: [vehicle.vehicle_type, vehicle.driver_name, vehicle.driver_phone, scopeLabel].filter(Boolean).join('  •  '),
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'kind', label: 'Entry', weight: 0.9, align: 'center' },
        { key: 'ref', label: 'Invoice / Ref #', weight: 1.3 },
        { key: 'yard', label: 'Yard / Paid By', weight: 1.5 },
        { key: 'details', label: 'Customer / Mode / Notes', weight: 2.3 },
        { key: 'freight', label: 'Transport Cost', weight: 1.2, align: 'right' },
        { key: 'paid', label: 'Paid', weight: 1.2, align: 'right' },
      ],
      rows,
      totals: [
        { label: 'Total Transport', value: money(totalFreight) },
        { label: 'Paid on Trip', value: money(totalUpfront) },
        { label: 'Later Payouts', value: money(totalSettlements), color: '#15803D' },
        { label: 'Balance Due', value: money(totalFreight - totalUpfront - totalSettlements), color: '#B91C1C' },
      ],
    });
  })
);

// GET /api/reports/profit/pdf - Sales Profit & Margin report using frozen sale_items snapshots
router.get(
  '/profit/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 's.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customerId = req.query.customerId ? Number(req.query.customerId) : null;
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const vehicleId = req.query.vehicleId ? Number(req.query.vehicleId) : null;
    const paymentStatus = String(req.query.paymentStatus || '').toUpperCase();
    const gstBill = String(req.query.gstBill || '').toUpperCase();
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 's.is_deleted = 0', "s.status = 'COMPLETED'"];
    const params = [...scope.params];

    if (search) {
      where.push(`(s.invoice_number LIKE ? OR s.customer_name LIKE ? OR si.product_name LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (customerId && Number.isInteger(customerId)) {
      where.push('s.customer_id = ?');
      params.push(customerId);
    }
    if (productId && Number.isInteger(productId)) {
      where.push('si.product_id = ?');
      params.push(productId);
    }
    if (vehicleId && Number.isInteger(vehicleId)) {
      where.push('s.transport_vehicle_id = ?');
      params.push(vehicleId);
    }
    if (['PAID', 'PARTIAL', 'CREDIT'].includes(paymentStatus)) {
      where.push('s.payment_status = ?');
      params.push(paymentStatus);
    }
    if (gstBill === 'YES') where.push('s.is_gst_applied = 1');
    if (gstBill === 'NO') where.push('s.is_gst_applied = 0');
    if (from) { where.push('s.sale_date >= ?'); params.push(from); }
    if (to) { where.push('s.sale_date <= ?'); params.push(to); }

    const [rows] = await pool.query(
      `SELECT s.sale_date, s.invoice_number, s.customer_name, u.business_name AS tenant_name,
              si.product_name, si.unit, si.quantity, si.cost_price, si.unit_price,
              si.margin_type, si.margin_value, si.line_total, si.profit_amount
       FROM sale_items si
       JOIN sales s ON s.id = si.sale_id
       JOIN users u ON u.id = s.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY s.sale_date DESC, s.id DESC, si.id ASC`,
      params
    );

    const totalRevenue = rows.reduce((s, r) => s + Number(r.line_total), 0);
    const totalCost = rows.reduce((s, r) => s + Number(r.cost_price) * Number(r.quantity), 0);
    const totalProfit = rows.reduce((s, r) => s + Number(r.profit_amount), 0);
    const avgMarginPct = totalCost > 0 ? (totalProfit / totalCost) * 100 : 0;

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Yard: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (customerId && Number.isInteger(customerId)) {
      const [[cRow]] = await pool.query('SELECT name FROM customers WHERE id = ? LIMIT 1', [customerId]);
      if (cRow) filters.push(`Customer: ${cRow.name}`);
    }
    if (productId && Number.isInteger(productId)) {
      const [[pRow]] = await pool.query('SELECT name FROM products WHERE id = ? LIMIT 1', [productId]);
      if (pRow) filters.push(`Product: ${pRow.name}`);
    }
    if (vehicleId && Number.isInteger(vehicleId)) {
      const [[tvRow]] = await pool.query('SELECT vehicle_number FROM transport_vehicles WHERE id = ? LIMIT 1', [vehicleId]);
      if (tvRow) filters.push(`Vehicle: ${tvRow.vehicle_number}`);
    }
    if (paymentStatus) filters.push(`Payment: ${paymentStatus}`);
    if (gstBill) filters.push(`GST Bill: ${gstBill}`);
    if (search) filters.push(`Search: "${search}"`);

    streamTabularReportPdf(res, {
      filename: 'sales-profit-margin-report',
      title: 'Sales Profit & Margin Report',
      businessName: req.user.business_name,
      subtitle: `${scopeLabel}  •  Uses historical cost & margin snapshot`,
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 0.95 },
        { key: 'inv', label: 'Invoice #', weight: 1.2 },
        { key: 'yard', label: 'Yard', weight: 1.1 },
        { key: 'product', label: 'Product', weight: 1.6 },
        { key: 'qty_fmt', label: 'Qty', weight: 0.85, align: 'right' },
        { key: 'cost_fmt', label: 'Cost/Unit', weight: 1.0, align: 'right' },
        { key: 'sell_fmt', label: 'Sell/Unit', weight: 1.0, align: 'right' },
        { key: 'margin_fmt', label: 'Margin', weight: 0.9, align: 'center' },
        { key: 'rev_fmt', label: 'Revenue', weight: 1.15, align: 'right' },
        { key: 'profit_fmt', label: 'Profit', weight: 1.15, align: 'right' },
      ],
      rows: rows.map((r) => ({
        date_fmt: fmtDate(r.sale_date),
        inv: r.invoice_number,
        yard: r.tenant_name,
        product: r.product_name,
        qty_fmt: `${qty(r.quantity)} ${r.unit}`,
        cost_fmt: money(r.cost_price),
        sell_fmt: money(r.unit_price),
        margin_fmt: r.margin_type === 'FIXED' ? `+${money(r.margin_value)}` : `${Number(r.margin_value).toFixed(1)}%`,
        rev_fmt: money(r.line_total),
        profit_fmt: money(r.profit_amount),
      })),
      totals: [
        { label: 'Total Revenue', value: money(totalRevenue), color: '#1E3A5F' },
        { label: 'Total Cost', value: money(totalCost) },
        { label: 'Total Gross Profit', value: money(totalProfit), color: '#15803D' },
        { label: 'Overall Markup %', value: `${avgMarginPct.toFixed(1)}%`, color: '#0369A1' },
      ],
    });
  })
);

// GET /api/reports/payments/pdf - Consolidated Payments & Settlements (Vendors, Customers, Vehicles)
router.get(
  '/payments/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const partyType = String(req.query.partyType || 'ALL').toUpperCase(); // ALL | VENDOR | CUSTOMER | VEHICLE
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : null;
    const customerId = req.query.customerId ? Number(req.query.customerId) : null;
    const vehicleId = req.query.vehicleId ? Number(req.query.vehicleId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const combined = [];

    const addFilter = (whereArr, paramsArr, dateCol, modeCol) => {
      if (from) { whereArr.push(`${dateCol} >= ?`); paramsArr.push(from); }
      if (to) { whereArr.push(`${dateCol} <= ?`); paramsArr.push(to); }
      if (['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'].includes(paymentMode)) {
        whereArr.push(`${modeCol} = ?`);
        paramsArr.push(paymentMode);
      }
    };

    if (partyType === 'ALL' || partyType === 'VENDOR') {
      const w = ['vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
      const p = [...scope.params];
      addFilter(w, p, 'vp.payment_date', 'vp.payment_mode');
      if (vendorId && Number.isInteger(vendorId)) { w.push('vp.vendor_id = ?'); p.push(vendorId); }
      if (search) { w.push('(v.name LIKE ? OR vp.notes LIKE ? OR vp.reference_no LIKE ?)'); p.push(`%${search}%`, `%${search}%`, `%${search}%`); }
      const [rows] = await pool.query(
        `SELECT vp.payment_date, v.name AS party_name, COALESCE(u.business_name, 'Head Office') AS org_label,
                vp.payment_mode, vp.amount, vp.write_off_amount, vp.reference_no, vp.notes
         FROM vendor_payments vp
         JOIN vendors v ON v.id = vp.vendor_id
         LEFT JOIN users u ON u.id = vp.tenant_id
         WHERE ${w.join(' AND ')}`,
        p
      );
      rows.forEach((r) => {
        combined.push({
          sort_date: String(r.payment_date).slice(0, 10),
          date_fmt: fmtDate(r.payment_date),
          kind: 'Vendor Payout',
          direction: 'OUT',
          party: r.party_name,
          org: r.org_label,
          mode: r.payment_mode,
          details: [r.reference_no, r.notes].filter(Boolean).join(' | ') || '-',
          amount: Number(r.amount),
          write_off: Number(r.write_off_amount || 0),
        });
      });
    }

    if (partyType === 'ALL' || partyType === 'CUSTOMER') {
      const w = ['cp.is_deleted = 0', getReadTenantScope(req, 'cp.tenant_id').clause];
      const p = [...scope.params];
      addFilter(w, p, 'cp.payment_date', 'cp.payment_mode');
      if (customerId && Number.isInteger(customerId)) { w.push('cp.customer_id = ?'); p.push(customerId); }
      if (search) { w.push('(c.name LIKE ? OR cp.notes LIKE ? OR cp.reference_no LIKE ?)'); p.push(`%${search}%`, `%${search}%`, `%${search}%`); }
      const [rows] = await pool.query(
        `SELECT cp.payment_date, c.name AS party_name, COALESCE(u.business_name, 'Head Office') AS org_label,
                cp.payment_mode, cp.amount, cp.reference_no, cp.notes
         FROM customer_payments cp
         JOIN customers c ON c.id = cp.customer_id
         LEFT JOIN users u ON u.id = cp.tenant_id
         WHERE ${w.join(' AND ')}`,
        p
      );
      rows.forEach((r) => {
        combined.push({
          sort_date: String(r.payment_date).slice(0, 10),
          date_fmt: fmtDate(r.payment_date),
          kind: 'Customer Settlement',
          direction: 'IN',
          party: r.party_name,
          org: r.org_label,
          mode: r.payment_mode,
          details: [r.reference_no, r.notes].filter(Boolean).join(' | ') || '-',
          amount: Number(r.amount),
          write_off: 0,
        });
      });
    }

    if (partyType === 'ALL' || partyType === 'VEHICLE') {
      const w = ['vp.is_deleted = 0', getReadTenantScope(req, 'vp.tenant_id').clause];
      const p = [...scope.params];
      addFilter(w, p, 'vp.payment_date', 'vp.payment_mode');
      if (vehicleId && Number.isInteger(vehicleId)) { w.push('vp.vehicle_id = ?'); p.push(vehicleId); }
      if (search) { w.push('(tv.vehicle_number LIKE ? OR tv.driver_name LIKE ? OR vp.notes LIKE ?)'); p.push(`%${search}%`, `%${search}%`, `%${search}%`); }
      const [rows] = await pool.query(
        `SELECT vp.payment_date, CONCAT(tv.vehicle_number, IF(tv.driver_name IS NOT NULL AND tv.driver_name <> '', CONCAT(' (', tv.driver_name, ')'), '')) AS party_name,
                COALESCE(u.business_name, 'Head Office') AS org_label,
                vp.payment_mode, vp.amount, vp.reference_no, vp.notes
         FROM vehicle_payments vp
         JOIN transport_vehicles tv ON tv.id = vp.vehicle_id
         LEFT JOIN users u ON u.id = vp.tenant_id
         WHERE ${w.join(' AND ')}`,
        p
      );
      rows.forEach((r) => {
        combined.push({
          sort_date: String(r.payment_date).slice(0, 10),
          date_fmt: fmtDate(r.payment_date),
          kind: 'Vehicle Payout',
          direction: 'OUT',
          party: r.party_name,
          org: r.org_label,
          mode: r.payment_mode,
          details: [r.reference_no, r.notes].filter(Boolean).join(' | ') || '-',
          amount: Number(r.amount),
          write_off: 0,
        });
      });
    }

    combined.sort((a, b) => b.sort_date.localeCompare(a.sort_date));

    const totalIn = combined.filter((x) => x.direction === 'IN').reduce((s, x) => s + x.amount, 0);
    const totalOut = combined.filter((x) => x.direction === 'OUT').reduce((s, x) => s + x.amount, 0);
    const totalWriteOff = combined.reduce((s, x) => s + x.write_off, 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    const filters = [`Scope: ${scopeLabel}`, `Type: ${partyType}`, ...buildDateFilter(from, to)];
    if (paymentMode) filters.push(`Mode: ${paymentMode}`);
    if (search) filters.push(`Search: "${search}"`);

    streamTabularReportPdf(res, {
      filename: 'payments-settlements-report',
      title: 'All Payments & Settlements Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'kind', label: 'Type', weight: 1.4 },
        { key: 'party', label: 'Party / Vehicle', weight: 1.8 },
        { key: 'org', label: 'Yard / Office', weight: 1.3 },
        { key: 'mode', label: 'Mode', weight: 0.9 },
        { key: 'details', label: 'Ref / Notes', weight: 1.8 },
        { key: 'amt_fmt', label: 'Amount', weight: 1.3, align: 'right' },
        { key: 'wo_fmt', label: 'Write-off', weight: 1.0, align: 'right' },
      ],
      rows: combined.map((r) => ({
        date_fmt: r.date_fmt,
        kind: r.kind,
        party: r.party,
        org: r.org,
        mode: r.mode,
        details: r.details,
        amt_fmt: `${r.direction === 'IN' ? '+' : '-'} ${money(r.amount)}`,
        wo_fmt: r.write_off > 0 ? money(r.write_off) : '-',
      })),
      totals: [
        { label: 'Total Received (In)', value: money(totalIn), color: '#15803D' },
        { label: 'Total Paid Out', value: money(totalOut), color: '#B91C1C' },
        { label: 'Vendor Write-offs', value: money(totalWriteOff), color: '#0369A1' },
        { label: 'Net Cash Flow', value: money(totalIn - totalOut), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/daily-summary/pdf - Day-by-day business summary report
router.get(
  '/daily-summary/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const dateFilter = (col, arr) => {
      let sql = '';
      if (from) { sql += ` AND ${col} >= ?`; arr.push(from); }
      if (to) { sql += ` AND ${col} <= ?`; arr.push(to); }
      return sql;
    };

    const byDate = new Map();
    const ensureDay = (d) => {
      const k = String(d).slice(0, 10);
      if (!byDate.has(k)) {
        byDate.set(k, {
          date: k, sales: 0, paid_bills: 0, credit: 0, settlements: 0,
          purchases: 0, vendor_paid: 0, expenses: 0, profit: 0,
        });
      }
      return byDate.get(k);
    };

    const p1 = [...scope.params];
    const [sRows] = await pool.query(
      `SELECT sale_date AS d, SUM(final_amount) AS sales, SUM(paid_amount) AS paid, SUM(balance_amount) AS credit
       FROM sales WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED'${dateFilter('sale_date', p1)}
       GROUP BY sale_date`,
      p1
    );
    sRows.forEach((r) => {
      const day = ensureDay(r.d);
      day.sales += Number(r.sales);
      day.paid_bills += Number(r.paid);
      day.credit += Number(r.credit);
    });

    const pProfit = [...scope.params];
    const [prRows] = await pool.query(
      `SELECT s.sale_date AS d, SUM(si.profit_amount) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id
       WHERE ${getReadTenantScope(req, 's.tenant_id').clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED'${dateFilter('s.sale_date', pProfit)}
       GROUP BY s.sale_date`,
      pProfit
    );
    prRows.forEach((r) => { ensureDay(r.d).profit += Number(r.profit); });

    const p2 = [...scope.params];
    const [cpRows] = await pool.query(
      `SELECT payment_date AS d, SUM(amount) AS amt FROM customer_payments
       WHERE ${scope.clause} AND is_deleted = 0${dateFilter('payment_date', p2)} GROUP BY payment_date`,
      p2
    );
    cpRows.forEach((r) => { ensureDay(r.d).settlements += Number(r.amt); });

    const p3 = [...scope.params];
    const [poRows] = await pool.query(
      `SELECT order_date AS d, SUM(total_amount) AS amt FROM purchase_orders
       WHERE ${scope.clause} AND is_deleted = 0 AND status = 'RECEIVED'${dateFilter('order_date', p3)} GROUP BY order_date`,
      p3
    );
    poRows.forEach((r) => { ensureDay(r.d).purchases += Number(r.amt); });

    const p4 = [...scope.params];
    const [vpRows] = await pool.query(
      `SELECT payment_date AS d, SUM(amount) AS amt FROM vendor_payments
       WHERE ${scope.clause} AND is_deleted = 0${dateFilter('payment_date', p4)} GROUP BY payment_date`,
      p4
    );
    vpRows.forEach((r) => { ensureDay(r.d).vendor_paid += Number(r.amt); });

    const p5 = [...scope.params];
    const [aeRows] = await pool.query(
      `SELECT entry_date AS d, SUM(amount) AS amt FROM accounting_entries
       WHERE ${scope.clause} AND is_deleted = 0 AND entry_type = 'DEBIT'${dateFilter('entry_date', p5)} GROUP BY entry_date`,
      p5
    );
    aeRows.forEach((r) => { ensureDay(r.d).expenses += Number(r.amt); });

    const days = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
    const sum = (k) => days.reduce((acc, d) => acc + d[k], 0);

    const scopeLabel = await resolveScopeLabel(pool, scope);
    streamTabularReportPdf(res, {
      filename: 'daily-business-summary',
      title: 'Daily Business Summary Report',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: [`Scope: ${scopeLabel}`, ...buildDateFilter(from, to)],
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'sales_fmt', label: 'Sales', weight: 1.2, align: 'right' },
        { key: 'profit_fmt', label: 'Est. Profit', weight: 1.1, align: 'right' },
        { key: 'paid_fmt', label: 'Paid (Bills)', weight: 1.1, align: 'right' },
        { key: 'settled_fmt', label: 'Settlements', weight: 1.1, align: 'right' },
        { key: 'credit_fmt', label: 'New Credit', weight: 1.1, align: 'right' },
        { key: 'po_fmt', label: 'Purchases', weight: 1.1, align: 'right' },
        { key: 'vp_fmt', label: 'Vendor Paid', weight: 1.1, align: 'right' },
        { key: 'exp_fmt', label: 'Expenses', weight: 1.0, align: 'right' },
      ],
      rows: days.map((d) => ({
        date_fmt: fmtDate(d.date),
        sales_fmt: money(d.sales),
        profit_fmt: money(d.profit),
        paid_fmt: money(d.paid_bills),
        settled_fmt: money(d.settlements),
        credit_fmt: money(d.credit),
        po_fmt: money(d.purchases),
        vp_fmt: money(d.vendor_paid),
        exp_fmt: money(d.expenses),
      })),
      totals: [
        { label: 'Total Sales', value: money(sum('sales')), color: '#1E3A5F' },
        { label: 'Total Profit', value: money(sum('profit')), color: '#15803D' },
        { label: 'Total Collections', value: money(sum('paid_bills') + sum('settlements')), color: '#15803D' },
        { label: 'Total Purchases', value: money(sum('purchases')) },
      ],
    });
  })
);

// GET /api/reports/daybook/pdf - Integrated Tally-style Day Book PDF
router.get(
  '/daybook/pdf',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const voucherType = String(req.query.voucherType || '').toUpperCase();
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();
    const sourceType = String(req.query.source || '').toUpperCase();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const pool = getPool();
    const ledger = await buildIntegratedLedger(req, { from, to });
    let entries = ledger.vouchers;
    if (voucherType) entries = entries.filter((v) => v.voucher_type === voucherType);
    if (paymentMode) entries = entries.filter((v) => v.payment_mode === paymentMode);
    if (sourceType) entries = entries.filter((v) => v.source_type === sourceType);
    if (search) {
      entries = entries.filter((v) =>
        [v.voucher_no, v.party_name, v.narration, v.category].filter(Boolean).join(' ').toLowerCase().includes(search)
      );
    }

    const totalIn = entries.reduce((s, v) => s + v.pay_in, 0);
    const totalOut = entries.reduce((s, v) => s + v.pay_out, 0);
    const scopeLabel = await resolveScopeLabel(pool, ledger.scope);
    const filters = [`Scope: ${scopeLabel}`, ...buildDateFilter(from, to)];
    if (voucherType) filters.push(`Voucher: ${voucherType}`);
    if (paymentMode) filters.push(`Mode: ${paymentMode}`);
    if (sourceType) filters.push(`Source: ${sourceType}`);

    streamTabularReportPdf(res, {
      filename: 'integrated-daybook-report',
      title: 'Integrated Accounting Day Book',
      businessName: req.user.business_name,
      subtitle: `${scopeLabel}  •  Pay-In / Pay-Out Audit Trail`,
      filterSummary: filters,
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 0.95 },
        { key: 'voucher_no', label: 'Voucher #', weight: 1.25 },
        { key: 'voucher_type', label: 'Type', weight: 0.85, align: 'center' },
        { key: 'party_name', label: 'Party / Particulars', weight: 1.8 },
        { key: 'yard_name', label: 'Yard / Office', weight: 1.2 },
        { key: 'payment_mode', label: 'Mode', weight: 0.85, align: 'center' },
        { key: 'pay_in_fmt', label: 'Pay In', weight: 1.15, align: 'right' },
        { key: 'pay_out_fmt', label: 'Pay Out', weight: 1.15, align: 'right' },
        { key: 'cash_bal_fmt', label: 'Cash Bal', weight: 1.15, align: 'right' },
      ],
      rows: entries.map((v) => ({
        date_fmt: fmtDate(v.date),
        voucher_no: v.voucher_no,
        voucher_type: v.voucher_type,
        party_name: `${v.party_name} (${v.category})`,
        yard_name: v.yard_name,
        payment_mode: v.payment_mode,
        pay_in_fmt: v.pay_in > 0 ? money(v.pay_in) : '-',
        pay_out_fmt: v.pay_out > 0 ? money(v.pay_out) : '-',
        cash_bal_fmt: money(v.running_cash),
      })),
      totals: [
        { label: 'Opening Cash', value: money(ledger.openingCash) },
        { label: 'Total Pay In', value: money(totalIn), color: '#15803D' },
        { label: 'Total Pay Out', value: money(totalOut), color: '#B91C1C' },
        { label: 'Closing Cash in Hand', value: money(ledger.closingCash), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/journal/pdf - Double-Entry Journal Register PDF
router.get(
  '/journal/pdf',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const voucherType = String(req.query.voucherType || '').toUpperCase();
    const pool = getPool();

    const ledger = await buildIntegratedLedger(req, { from, to });
    let entries = ledger.vouchers;
    if (voucherType) entries = entries.filter((v) => v.voucher_type === voucherType);

    const rows = [];
    let totalDr = 0;
    let totalCr = 0;
    for (const v of entries) {
      for (const line of v.journal_lines) {
        if (line.side === 'Dr') totalDr += Number(line.amount);
        else totalCr += Number(line.amount);
        rows.push({
          date_fmt: fmtDate(v.date),
          voucher_no: v.voucher_no,
          voucher_type: v.voucher_type,
          account: `${line.side}  ${line.account}`,
          group: line.group,
          dr_fmt: line.side === 'Dr' ? money(line.amount) : '-',
          cr_fmt: line.side === 'Cr' ? money(line.amount) : '-',
        });
      }
    }

    const scopeLabel = await resolveScopeLabel(pool, ledger.scope);
    streamTabularReportPdf(res, {
      filename: 'journal-entries-register',
      title: 'Double-Entry Journal Register',
      businessName: req.user.business_name,
      subtitle: `${scopeLabel}  •  Trial Balance Verification`,
      filterSummary: [`Scope: ${scopeLabel}`, ...buildDateFilter(from, to), ...(voucherType ? [`Voucher: ${voucherType}`] : [])],
      columns: [
        { key: 'date_fmt', label: 'Date', weight: 1.0 },
        { key: 'voucher_no', label: 'Voucher #', weight: 1.3 },
        { key: 'voucher_type', label: 'Type', weight: 0.9, align: 'center' },
        { key: 'account', label: 'Ledger Account (Dr / Cr)', weight: 2.5 },
        { key: 'group', label: 'Account Group', weight: 1.6 },
        { key: 'dr_fmt', label: 'Debit (Dr)', weight: 1.25, align: 'right' },
        { key: 'cr_fmt', label: 'Credit (Cr)', weight: 1.25, align: 'right' },
      ],
      rows,
      totals: [
        { label: 'Total Debit (Dr)', value: money(totalDr), color: '#1E3A5F' },
        { label: 'Total Credit (Cr)', value: money(totalCr), color: '#15803D' },
        { label: 'Status', value: Math.abs(totalDr - totalCr) < 0.02 ? 'BALANCED' : 'CHECK', color: '#15803D' },
      ],
    });
  })
);

// GET /api/reports/pnl/pdf - Profit & Loss & Cash Position Audit PDF
router.get(
  '/pnl/pdf',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();
    const ledger = await buildIntegratedLedger(req, { from, to });

    let salesRev = 0, cogs = 0, freight = 0, opExp = 0, writeOffInc = 0, otherInc = 0;
    for (const v of ledger.vouchers) {
      if (v.source_type === 'SALE') { salesRev += v.revenue_amt; cogs += v.cogs_amt; }
      else if (v.source_type === 'FREIGHT') freight += v.expense_amt;
      else if (v.source_type === 'VENDOR_PAYMENT') writeOffInc += v.discount_received_amt;
      else if (v.source_type === 'STAFF_PAYMENT') opExp += v.expense_amt;
      else if (v.source_type === 'MANUAL') {
        if (v.voucher_type === 'PAYMENT') opExp += v.expense_amt;
        else if (v.voucher_type === 'RECEIPT') otherInc += v.discount_received_amt;
      }
    }
    const grossProfit = salesRev - cogs;
    const netProfit = grossProfit - freight - opExp + writeOffInc + otherInc;

    const scopeLabel = await resolveScopeLabel(pool, ledger.scope);
    streamTabularReportPdf(res, {
      filename: 'profit-and-loss-statement',
      title: 'Profit & Loss Statement (Audit Summary)',
      businessName: req.user.business_name,
      subtitle: scopeLabel,
      filterSummary: [`Scope: ${scopeLabel}`, ...buildDateFilter(from, to)],
      orientation: 'portrait',
      columns: [
        { key: 'section', label: 'Section', weight: 1.5 },
        { key: 'head', label: 'Account Head', weight: 2.8 },
        { key: 'amount', label: 'Amount', weight: 1.4, align: 'right' },
      ],
      rows: [
        { section: 'Trading Income', head: 'Sales Revenue (Cash + Credit)', amount: money(salesRev) },
        { section: 'Cost of Goods', head: 'Less: Cost of Goods Sold (COGS)', amount: `- ${money(cogs)}` },
        { section: 'Gross Result', head: 'Gross Profit', amount: money(grossProfit) },
        { section: 'Direct Expense', head: 'Less: Transport / Delivery Expenses', amount: `- ${money(freight)}` },
        { section: 'Indirect Expense', head: 'Less: Operating / Petty Cash Expenses', amount: `- ${money(opExp)}` },
        { section: 'Indirect Income', head: 'Add: Vendor Discounts / Write-offs', amount: `+ ${money(writeOffInc)}` },
        { section: 'Indirect Income', head: 'Add: Other Daybook Income', amount: `+ ${money(otherInc)}` },
        { section: 'Net Result', head: netProfit >= 0 ? 'NET PROFIT' : 'NET LOSS', amount: money(netProfit) },
        { section: 'Liquidity', head: 'Closing Cash in Hand (Petty Cash)', amount: money(ledger.closingCash) },
        { section: 'Liquidity', head: 'Closing Bank / UPI Balance', amount: money(ledger.closingBank) },
      ],
      totals: [
        { label: 'Gross Profit', value: money(grossProfit), color: '#1E3A5F' },
        { label: netProfit >= 0 ? 'Net Profit' : 'Net Loss', value: money(netProfit), color: netProfit >= 0 ? '#15803D' : '#B91C1C' },
        { label: 'Total Cash + Bank', value: money(ledger.closingCash + ledger.closingBank) },
      ],
    });
  })
);

// Helper for Staff PDF tenant scoping (supports 'all', 'head_office', or yard id)
async function resolveStaffPdfScope(pool, req, colRef = 's.tenant_id') {
  if (!req.user.is_super_admin) {
    return { clause: `${colRef} = ?`, params: [req.user.id], label: req.user.business_name };
  }
  const raw = req.query.tenantId;
  if (!raw || raw === 'all') {
    return { clause: '1=1', params: [], label: 'All Locations (Head Office + Yards)' };
  }
  if (raw === 'head_office') {
    const [ho] = await pool.query(`SELECT id, business_name FROM users WHERE is_super_admin = 1 AND is_deleted = 0 ORDER BY id ASC LIMIT 1`);
    const hoId = ho.length ? Number(ho[0].id) : req.user.id;
    return { clause: `${colRef} = ?`, params: [hoId], label: ho.length ? `${ho[0].business_name} (Head Office)` : 'Head Office' };
  }
  const tid = Number(raw);
  if (Number.isInteger(tid) && tid > 0) {
    const [u] = await pool.query(`SELECT business_name FROM users WHERE id = ? LIMIT 1`, [tid]);
    return { clause: `${colRef} = ?`, params: [tid], label: u.length ? u[0].business_name : 'Selected Yard' };
  }
  return { clause: '1=1', params: [], label: 'All Locations (Head Office + Yards)' };
}

// GET /api/reports/staff/pdf - Staff Directory, Wages & Balance Report
router.get(
  '/staff/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = await resolveStaffPdfScope(pool, req, 's.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const wageType = String(req.query.wageType || '').toUpperCase();
    const balance = String(req.query.balance || '').toUpperCase();
    const staffId = req.query.staffId ? Number(req.query.staffId) : null;
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = ['s.is_deleted = 0', scope.clause];
    const params = [...scope.params];
    if (staffId && Number.isInteger(staffId)) { where.push('s.id = ?'); params.push(staffId); }
    if (['DAILY', 'MONTHLY'].includes(wageType)) { where.push('s.wage_type = ?'); params.push(wageType); }
    if (search) {
      const like = `%${search}%`;
      where.push('(s.name LIKE ? OR s.phone LIKE ? OR s.role_title LIKE ?)');
      params.push(like, like, like);
    }

    const attWhere = ['is_deleted = 0'];
    const attParams = [];
    if (from) { attWhere.push('attendance_date >= ?'); attParams.push(from); }
    if (to) { attWhere.push('attendance_date <= ?'); attParams.push(to); }

    const payWhere = ['is_deleted = 0'];
    const payParams = [];
    if (from) { payWhere.push('payment_date >= ?'); payParams.push(from); }
    if (to) { payWhere.push('payment_date <= ?'); payParams.push(to); }

    let [rows] = await pool.query(
      `SELECT s.name, s.role_title, s.phone, s.wage_type, s.wage_rate,
              u.business_name AS location_name, u.is_super_admin AS is_head_office,
              COALESCE(a.days_present, 0) AS days_present,
              COALESCE(a.days_half, 0) AS days_half,
              COALESCE(a.total_earned, 0) AS total_earned,
              COALESCE(p.ho_paid, 0) AS ho_paid,
              COALESCE(p.yard_paid, 0) AS yard_paid,
              COALESCE(p.total_paid, 0) AS total_paid,
              (COALESCE(a.total_earned, 0) - COALESCE(p.total_paid, 0)) AS balance_due
       FROM staff s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN (
         SELECT staff_id,
                SUM(CASE WHEN status IN ('PRESENT', 'PAID_LEAVE') THEN 1 ELSE 0 END) AS days_present,
                SUM(CASE WHEN status = 'HALF_DAY' THEN 1 ELSE 0 END) AS days_half,
                SUM(earned_amount) AS total_earned
         FROM staff_attendance WHERE ${attWhere.join(' AND ')} GROUP BY staff_id
       ) a ON a.staff_id = s.id
       LEFT JOIN (
         SELECT staff_id,
                SUM(CASE WHEN tenant_id IS NULL THEN amount ELSE 0 END) AS ho_paid,
                SUM(CASE WHEN tenant_id IS NOT NULL THEN amount ELSE 0 END) AS yard_paid,
                SUM(amount) AS total_paid
         FROM staff_payments WHERE ${payWhere.join(' AND ')} GROUP BY staff_id
       ) p ON p.staff_id = s.id
       WHERE ${where.join(' AND ')}
       ORDER BY u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
      [...attParams, ...payParams, ...params]
    );

    if (balance === 'DUE') rows = rows.filter((r) => Number(r.balance_due) > 0);
    if (balance === 'EXTRA') rows = rows.filter((r) => Number(r.balance_due) < 0);
    if (balance === 'SETTLED') rows = rows.filter((r) => Math.abs(Number(r.balance_due)) < 0.01);

    const totalEarned = rows.reduce((s, r) => s + Number(r.total_earned), 0);
    const totalPaid = rows.reduce((s, r) => s + Number(r.total_paid), 0);
    const totalNet = totalEarned - totalPaid;

    const filters = [`Location: ${scope.label}`, ...buildDateFilter(from, to)];
    if (wageType) filters.push(`Scheme: ${wageType}`);
    if (balance === 'DUE') filters.push('Balance: Pending Only');
    if (balance === 'EXTRA') filters.push('Balance: Extra / Advance Only');
    if (search) filters.push(`Search: "${search}"`);

    streamTabularReportPdf(res, {
      filename: 'staff-wages-and-balances',
      title: 'Staff Directory, Wages & Balances Report',
      businessName: req.user.business_name,
      subtitle: scope.label,
      filterSummary: filters,
      columns: [
        { key: 'name', label: 'Staff Name', weight: 1.6 },
        { key: 'location', label: 'Location', weight: 1.3 },
        { key: 'role', label: 'Role', weight: 1.0 },
        { key: 'wage', label: 'Wage Scheme', weight: 1.2 },
        { key: 'days', label: 'Present/Half', weight: 0.9, align: 'center' },
        { key: 'earned', label: 'Earned', weight: 1.1, align: 'right' },
        { key: 'paid', label: 'Paid (HO/Yard)', weight: 1.3, align: 'right' },
        { key: 'balance', label: 'Balance', weight: 1.3, align: 'right' },
      ],
      rows: rows.map((r) => {
        const bal = Number(r.balance_due);
        return {
          name: r.name,
          location: r.is_head_office ? 'Head Office' : r.location_name,
          role: r.role_title || '-',
          wage: `${money(r.wage_rate)} / ${r.wage_type === 'MONTHLY' ? 'mo' : 'day'}`,
          days: `${Number(r.days_present)}P / ${Number(r.days_half)}H`,
          earned: money(r.total_earned),
          paid: `${money(r.total_paid)} (${Number(r.ho_paid) > 0 ? 'HO+' : ''}${Number(r.yard_paid) > 0 ? 'Y' : ''})`.replace(/\(\)$/, ''),
          balance: bal > 0 ? `Due ${money(bal)}` : bal < 0 ? `Extra ${money(Math.abs(bal))}` : 'Settled',
        };
      }),
      totals: [
        { label: 'Total Staff', value: String(rows.length) },
        { label: 'Total Earned', value: money(totalEarned) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        {
          label: totalNet >= 0 ? 'Net Pending to Pay' : 'Net Extra / Advance',
          value: money(Math.abs(totalNet)),
          color: totalNet >= 0 ? '#B91C1C' : '#0369A1',
        },
      ],
    });
  })
);

// GET /api/reports/staff/attendance/pdf - Single-day Attendance Sheet OR Date-Range Summary PDF
router.get(
  '/staff/attendance/pdf',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = await resolveStaffPdfScope(pool, req, 's.tenant_id');
    const date = typeof req.query.date === 'string' && req.query.date ? req.query.date.slice(0, 10) : '';
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const staffId = req.query.staffId ? Number(req.query.staffId) : null;

    // Single-day printable sign-off sheet
    if (date && !from && !to) {
      const where = ['s.is_deleted = 0', 's.is_active = 1', scope.clause];
      const params = [date, ...scope.params];
      if (staffId && Number.isInteger(staffId)) { where.push('s.id = ?'); params.push(staffId); }

      const [rows] = await pool.query(
        `SELECT s.name, s.role_title, s.phone, u.business_name AS location_name, u.is_super_admin AS is_head_office,
                sa.status, sa.wage_type, sa.wage_rate, sa.earned_amount, sa.notes
         FROM staff s
         JOIN users u ON u.id = s.tenant_id
         LEFT JOIN staff_attendance sa ON sa.staff_id = s.id AND sa.attendance_date = ? AND sa.is_deleted = 0
         WHERE ${where.join(' AND ')}
         ORDER BY u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
        params
      );

      const present = rows.filter((r) => r.status === 'PRESENT').length;
      const half = rows.filter((r) => r.status === 'HALF_DAY').length;
      const paidLeave = rows.filter((r) => r.status === 'PAID_LEAVE').length;
      const absent = rows.filter((r) => r.status === 'ABSENT').length;
      const totalWage = rows.reduce((s, r) => s + Number(r.earned_amount || 0), 0);

      return streamTabularReportPdf(res, {
        filename: `attendance-sheet-${date}`,
        title: `Daily Staff Attendance Sheet — ${fmtDate(date)}`,
        businessName: req.user.business_name,
        subtitle: scope.label,
        filterSummary: [`Location: ${scope.label}`, `Date: ${fmtDate(date)}`],
        orientation: 'portrait',
        columns: [
          { key: 'name', label: 'Staff Name', weight: 1.8 },
          { key: 'location', label: 'Location', weight: 1.3 },
          { key: 'role', label: 'Role', weight: 1.0 },
          { key: 'status', label: 'Status', weight: 1.0, align: 'center' },
          { key: 'earned', label: 'Earned Wage', weight: 1.1, align: 'right' },
          { key: 'notes', label: 'Notes / Sign', weight: 1.4 },
        ],
        rows: rows.map((r) => ({
          name: r.name,
          location: r.is_head_office ? 'Head Office' : r.location_name,
          role: r.role_title || '-',
          status: r.status ? ATTENDANCE_LABELS[r.status] || r.status : 'Not Marked',
          earned: r.status ? money(r.earned_amount) : '-',
          notes: r.notes || '',
        })),
        totals: [
          { label: 'Present / Leave', value: `${present} / ${paidLeave}`, color: '#15803D' },
          { label: 'Half Day', value: String(half), color: '#B45309' },
          { label: 'Absent', value: String(absent), color: '#B91C1C' },
          { label: 'Total Wages', value: money(totalWage), color: '#1E3A5F' },
        ],
      });
    }

    // Date-range attendance summary report
    const attWhere = ['sa.is_deleted = 0'];
    const attParams = [];
    if (from) { attWhere.push('sa.attendance_date >= ?'); attParams.push(from); }
    if (to) { attWhere.push('sa.attendance_date <= ?'); attParams.push(to); }

    const sWhere = ['s.is_deleted = 0', scope.clause];
    const sParams = [...scope.params];
    if (staffId && Number.isInteger(staffId)) { sWhere.push('s.id = ?'); sParams.push(staffId); }

    const [rows] = await pool.query(
      `SELECT s.name, s.role_title, s.wage_type, s.wage_rate,
              u.business_name AS location_name, u.is_super_admin AS is_head_office,
              COALESCE(SUM(CASE WHEN sa.status = 'PRESENT' THEN 1 ELSE 0 END), 0) AS p_cnt,
              COALESCE(SUM(CASE WHEN sa.status = 'HALF_DAY' THEN 1 ELSE 0 END), 0) AS h_cnt,
              COALESCE(SUM(CASE WHEN sa.status = 'PAID_LEAVE' THEN 1 ELSE 0 END), 0) AS l_cnt,
              COALESCE(SUM(CASE WHEN sa.status = 'ABSENT' THEN 1 ELSE 0 END), 0) AS a_cnt,
              COALESCE(SUM(sa.earned_amount), 0) AS total_earned
       FROM staff s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN staff_attendance sa ON sa.staff_id = s.id AND ${attWhere.join(' AND ')}
       WHERE ${sWhere.join(' AND ')}
       GROUP BY s.id
       ORDER BY u.is_super_admin DESC, u.business_name ASC, s.name ASC`,
      [...attParams, ...sParams]
    );

    const totalEarned = rows.reduce((s, r) => s + Number(r.total_earned), 0);
    return streamTabularReportPdf(res, {
      filename: 'staff-attendance-summary',
      title: 'Staff Attendance Summary Report',
      businessName: req.user.business_name,
      subtitle: scope.label,
      filterSummary: [`Location: ${scope.label}`, ...buildDateFilter(from, to)],
      columns: [
        { key: 'name', label: 'Staff Name', weight: 1.7 },
        { key: 'location', label: 'Location', weight: 1.3 },
        { key: 'role', label: 'Role', weight: 1.0 },
        { key: 'wage', label: 'Current Wage', weight: 1.2 },
        { key: 'present', label: 'Present', weight: 0.7, align: 'center' },
        { key: 'half', label: 'Half', weight: 0.6, align: 'center' },
        { key: 'leave', label: 'Paid Leave', weight: 0.8, align: 'center' },
        { key: 'absent', label: 'Absent', weight: 0.7, align: 'center' },
        { key: 'earned', label: 'Earned Wages', weight: 1.2, align: 'right' },
      ],
      rows: rows.map((r) => ({
        name: r.name,
        location: r.is_head_office ? 'Head Office' : r.location_name,
        role: r.role_title || '-',
        wage: `${money(r.wage_rate)} / ${r.wage_type === 'MONTHLY' ? 'mo' : 'day'}`,
        present: String(Number(r.p_cnt)),
        half: String(Number(r.h_cnt)),
        leave: String(Number(r.l_cnt)),
        absent: String(Number(r.a_cnt)),
        earned: money(r.total_earned),
      })),
      totals: [
        { label: 'Total Staff', value: String(rows.length) },
        { label: 'Total Earned Wages', value: money(totalEarned), color: '#1E3A5F' },
      ],
    });
  })
);

// GET /api/reports/staff/:id/ledger/pdf - Individual Staff Attendance & Payout Ledger PDF
router.get(
  '/staff/:id/ledger/pdf',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const [staffRows] = await pool.query(
      `SELECT s.*, u.business_name AS location_name, u.is_super_admin AS is_head_office
       FROM staff s JOIN users u ON u.id = s.tenant_id
       WHERE s.id = ? AND s.is_deleted = 0`,
      [id]
    );
    if (!staffRows.length) return res.status(404).json({ message: 'Staff member not found.' });
    const st = staffRows[0];
    if (!req.user.is_super_admin && Number(st.tenant_id) !== req.user.id) {
      return res.status(403).json({ message: 'Forbidden.' });
    }

    const attWhere = ['staff_id = ?', 'is_deleted = 0'];
    const attParams = [id];
    if (from) { attWhere.push('attendance_date >= ?'); attParams.push(from); }
    if (to) { attWhere.push('attendance_date <= ?'); attParams.push(to); }

    const payWhere = ['sp.staff_id = ?', 'sp.is_deleted = 0'];
    const payParams = [id];
    if (from) { payWhere.push('sp.payment_date >= ?'); payParams.push(from); }
    if (to) { payWhere.push('sp.payment_date <= ?'); payParams.push(to); }

    const [attendance] = await pool.query(
      `SELECT * FROM staff_attendance WHERE ${attWhere.join(' AND ')} ORDER BY attendance_date ASC`,
      attParams
    );
    const [payments] = await pool.query(
      `SELECT sp.*, COALESCE(u.business_name, 'Head Office') AS paid_by_label
       FROM staff_payments sp LEFT JOIN users u ON u.id = sp.tenant_id
       WHERE ${payWhere.join(' AND ')} ORDER BY sp.payment_date ASC, sp.id ASC`,
      payParams
    );

    const combined = [
      ...attendance.map((a) => ({
        date: String(a.attendance_date).slice(0, 10),
        type: 'ATTENDANCE',
        detail: `${ATTENDANCE_LABELS[a.status] || a.status}${a.notes ? ` — ${a.notes}` : ''}`,
        paid_by: '-',
        earned: money(a.earned_amount),
        paid: '-',
      })),
      ...payments.map((p) => ({
        date: String(p.payment_date).slice(0, 10),
        type: STAFF_PAYMENT_TYPE_LABELS[p.payment_type] || p.payment_type,
        detail: `${p.payment_mode}${p.reference_no ? ` (${p.reference_no})` : ''}${p.notes ? ` — ${p.notes}` : ''}`,
        paid_by: p.paid_by_label,
        earned: '-',
        paid: money(p.amount),
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));

    const totalEarned = attendance.reduce((s, a) => s + Number(a.earned_amount), 0);
    const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
    const net = totalEarned - totalPaid;

    streamTabularReportPdf(res, {
      filename: `staff-ledger-${st.name}`,
      title: `Staff Ledger — ${st.name}`,
      businessName: req.user.business_name,
      subtitle: `${st.is_head_office ? 'Head Office' : st.location_name}  |  ${st.role_title || 'Staff'}  |  ${money(st.wage_rate)} / ${st.wage_type === 'MONTHLY' ? 'Month' : 'Day'}`,
      filterSummary: [`Staff: ${st.name}`, ...buildDateFilter(from, to)],
      columns: [
        { key: 'date', label: 'Date', weight: 1.0 },
        { key: 'type', label: 'Type', weight: 1.2 },
        { key: 'detail', label: 'Details', weight: 2.2 },
        { key: 'paid_by', label: 'Paid By', weight: 1.3 },
        { key: 'earned', label: 'Earned (+)', weight: 1.1, align: 'right' },
        { key: 'paid', label: 'Paid (-)', weight: 1.1, align: 'right' },
      ],
      rows: combined.map((c) => ({ ...c, date: fmtDate(c.date) })),
      totals: [
        { label: 'Total Earned', value: money(totalEarned) },
        { label: 'Total Paid', value: money(totalPaid), color: '#15803D' },
        {
          label: net >= 0 ? 'Pending to Pay' : 'Extra / Advance Taken',
          value: money(Math.abs(net)),
          color: net >= 0 ? '#B91C1C' : '#0369A1',
        },
      ],
    });
  })
);

module.exports = router;
