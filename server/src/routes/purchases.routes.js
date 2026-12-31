const express = require('express');
const { getPool, withTransaction } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, resolveYardTenantId, getRecordTenantGuard } = require('../utils/tenant');
const { optionalText, parseNumber, parseDateOrToday, generateDocNumber, round2, round3 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

// GET /api/purchases
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'po.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : null;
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
      where.push(`po.vendor_id = ?`);
      params.push(vendorId);
    }
    if (from) {
      where.push(`po.order_date >= ?`);
      params.push(from);
    }
    if (to) {
      where.push(`po.order_date <= ?`);
      params.push(to);
    }

    const [orders] = await pool.query(
      `SELECT
         po.*,
         v.name AS vendor_name,
         v.phone AS vendor_phone,
         u.business_name AS tenant_name,
         (SELECT COUNT(*) FROM purchase_order_items poi WHERE poi.purchase_order_id = po.id) AS item_count,
         (SELECT GROUP_CONCAT(CONCAT(poi.product_name, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM poi.quantity)), ' ', poi.unit, ')') SEPARATOR ', ')
          FROM purchase_order_items poi WHERE poi.purchase_order_id = po.id) AS item_summary
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY po.order_date DESC, po.id DESC`,
      params
    );

    res.json({ purchases: orders });
  })
);

// GET /api/purchases/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const poId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'po.tenant_id');
    const pool = getPool();

    const [orders] = await pool.query(
      `SELECT po.*, v.name AS vendor_name, v.phone AS vendor_phone, v.address AS vendor_address, u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE po.id = ? AND po.is_deleted = 0 AND ${guard.clause}`,
      [poId, ...guard.params]
    );
    if (!orders.length) throw new HttpError(404, 'Purchase order not found.');

    const [items] = await pool.query(
      `SELECT * FROM purchase_order_items WHERE purchase_order_id = ? ORDER BY id ASC`,
      [poId]
    );

    res.json({ purchase: { ...orders[0], items } });
  })
);

// POST /api/purchases - create PO for a yard (Super Admin MUST select a yard) and add to product_stocks
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const vendorId = Number(req.body.vendor_id);
    if (!Number.isInteger(vendorId) || vendorId <= 0) {
      throw new HttpError(400, 'Please select a vendor.');
    }
    const orderDate = parseDateOrToday(req.body.order_date);
    const vehicleNumber = optionalText(req.body.vehicle_number, 60);
    const driverName = optionalText(req.body.driver_name, 150);
    const driverPhone = optionalText(req.body.driver_phone, 40);
    const transporterName = optionalText(req.body.transporter_name, 180);
    const comments = optionalText(req.body.comments, 1000);
    const poNumber = optionalText(req.body.po_number, 60) || generateDocNumber('PO');
    const updateProductCost = Boolean(req.body.update_product_cost);

    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      throw new HttpError(400, 'Please add at least one product to the purchase order.');
    }

    const created = await withTransaction(async (conn) => {
      const effectiveTenantId = await resolveYardTenantId(conn, req);

      const [vendors] = await conn.query(`SELECT id FROM vendors WHERE id = ? AND is_deleted = 0`, [vendorId]);
      if (!vendors.length) throw new HttpError(404, 'Vendor not found.');

      const resolvedItems = [];
      let subtotal = 0;

      for (const raw of rawItems) {
        const productId = Number(raw.product_id);
        if (!Number.isInteger(productId) || productId <= 0) {
          throw new HttpError(400, 'Each item must have a valid product selected.');
        }
        const qty = round3(parseNumber(raw.quantity, 'Quantity', { min: 0.001 }));
        const unitPrice = round2(parseNumber(raw.unit_price, 'Purchase price', { min: 0 }));

        const [products] = await conn.query(
          `SELECT id, name, unit, purchase_price, margin_type, margin_value, margin_percent, low_stock_threshold
           FROM products WHERE id = ? AND is_deleted = 0 FOR UPDATE`,
          [productId]
        );
        if (!products.length) {
          throw new HttpError(400, 'One of the selected products was not found.');
        }

        const prod = products[0];
        const lineTotal = round2(qty * unitPrice);
        subtotal += lineTotal;

        resolvedItems.push({
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          quantity: qty,
          unitPrice,
          lineTotal,
          marginType: prod.margin_type || 'PERCENT',
          marginValue: Number(prod.margin_value ?? prod.margin_percent ?? 0),
          lowStockThreshold: Number(prod.low_stock_threshold ?? 10),
        });
      }

      subtotal = round2(subtotal);
      const [poResult] = await conn.query(
        `INSERT INTO purchase_orders
         (tenant_id, po_number, vendor_id, order_date, vehicle_number, driver_name, driver_phone, transporter_name, subtotal, total_amount, status, comments, created_by, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?, 0)`,
        [
          effectiveTenantId,
          poNumber,
          vendorId,
          orderDate,
          vehicleNumber,
          driverName,
          driverPhone,
          transporterName,
          subtotal,
          subtotal,
          comments,
          req.user.id,
        ]
      );

      const poId = poResult.insertId;

      for (const item of resolvedItems) {
        await conn.query(
          `INSERT INTO purchase_order_items
           (tenant_id, purchase_order_id, product_id, product_name, unit, quantity, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [effectiveTenantId, poId, item.productId, item.productName, item.unit, item.quantity, item.unitPrice, item.lineTotal]
        );

        // Add stock specifically to this yard's stock bucket
        await conn.query(
          `INSERT INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE stock_qty = stock_qty + VALUES(stock_qty)`,
          [item.productId, effectiveTenantId, item.quantity, item.lowStockThreshold]
        );

        if (updateProductCost) {
          const nextSelling =
            item.marginType === 'FIXED'
              ? round2(item.unitPrice + item.marginValue)
              : round2(item.unitPrice * (1 + item.marginValue / 100));
          const nextMarginPct =
            item.marginType === 'PERCENT'
              ? item.marginValue
              : item.unitPrice > 0
              ? round2(((nextSelling - item.unitPrice) / item.unitPrice) * 100)
              : 0;
          await conn.query(
            `UPDATE products SET purchase_price = ?, selling_price = ?, margin_percent = ? WHERE id = ?`,
            [item.unitPrice, nextSelling, nextMarginPct, item.productId]
          );
        }
      }

      const [rows] = await conn.query(
        `SELECT po.*, v.name AS vendor_name, u.business_name AS tenant_name
         FROM purchase_orders po
         JOIN vendors v ON v.id = po.vendor_id
         JOIN users u ON u.id = po.tenant_id
         WHERE po.id = ?`,
        [poId]
      );
      return { ...rows[0], items: resolvedItems };
    });

    res.status(201).json({ purchase: created });
  })
);

// POST /api/purchases/:id/cancel - soft-cancel PO and reverse yard stock
router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const poId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');

    await withTransaction(async (conn) => {
      const [orders] = await conn.query(
        `SELECT * FROM purchase_orders WHERE id = ? AND is_deleted = 0 AND ${guard.clause} FOR UPDATE`,
        [poId, ...guard.params]
      );
      if (!orders.length) throw new HttpError(404, 'Purchase order not found.');
      if (orders[0].status === 'CANCELLED') {
        throw new HttpError(400, 'This purchase order is already cancelled.');
      }

      const yardId = Number(orders[0].tenant_id);
      const [items] = await conn.query(
        `SELECT product_id, product_name, quantity FROM purchase_order_items WHERE purchase_order_id = ?`,
        [poId]
      );

      for (const item of items) {
        const [stockRows] = await conn.query(
          `SELECT stock_qty FROM product_stocks WHERE product_id = ? AND tenant_id = ? FOR UPDATE`,
          [item.product_id, yardId]
        );
        const currentQty = stockRows.length ? Number(stockRows[0].stock_qty) : 0;
        const nextQty = currentQty - Number(item.quantity);
        if (nextQty < 0) {
          throw new HttpError(
            400,
            `Cannot cancel PO because yard stock for "${item.product_name}" would become negative (current stock: ${currentQty}).`
          );
        }
        await conn.query(`UPDATE product_stocks SET stock_qty = ? WHERE product_id = ? AND tenant_id = ?`, [
          round3(nextQty),
          item.product_id,
          yardId,
        ]);
      }

      await conn.query(`UPDATE purchase_orders SET status = 'CANCELLED' WHERE id = ?`, [poId]);
    });

    res.json({ message: 'Purchase order cancelled and yard stock reversed.' });
  })
);

// DELETE /api/purchases/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const poId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    await withTransaction(async (conn) => {
      const [orders] = await conn.query(
        `SELECT * FROM purchase_orders WHERE id = ? AND is_deleted = 0 AND ${guard.clause} FOR UPDATE`,
        [poId, ...guard.params]
      );
      if (!orders.length) throw new HttpError(404, 'Purchase order not found.');

      if (orders[0].status === 'RECEIVED') {
        const yardId = Number(orders[0].tenant_id);
        const [items] = await conn.query(
          `SELECT product_id, product_name, quantity FROM purchase_order_items WHERE purchase_order_id = ?`,
          [poId]
        );
        for (const item of items) {
          const [stockRows] = await conn.query(
            `SELECT stock_qty FROM product_stocks WHERE product_id = ? AND tenant_id = ? FOR UPDATE`,
            [item.product_id, yardId]
          );
          const currentQty = stockRows.length ? Number(stockRows[0].stock_qty) : 0;
          const nextQty = currentQty - Number(item.quantity);
          if (nextQty < 0) {
            throw new HttpError(
              400,
              `Cannot delete PO because yard stock for "${item.product_name}" would become negative (current stock: ${currentQty}).`
            );
          }
          await conn.query(`UPDATE product_stocks SET stock_qty = ? WHERE product_id = ? AND tenant_id = ?`, [
            round3(nextQty),
            item.product_id,
            yardId,
          ]);
        }
      }

      await conn.query(
        `UPDATE purchase_orders SET is_deleted = 1, status = 'CANCELLED', deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
        [req.user.id, poId]
      );
    });

    res.json({ message: 'Purchase order deleted.' });
  })
);

module.exports = router;
