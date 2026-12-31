const express = require('express');
const { getPool, withTransaction } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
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

    const where = [scope.clause];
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
      `SELECT po.*, v.name AS vendor_name, v.phone AS vendor_phone, v.address AS vendor_address, v.gst_number AS vendor_gst, u.business_name AS tenant_name
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.tenant_id
       WHERE po.id = ? AND ${guard.clause}`,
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

// POST /api/purchases - create PO and automatically increase product stock (atomic)
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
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
      const [vendors] = await conn.query(`SELECT id, tenant_id FROM vendors WHERE id = ?`, [vendorId]);
      if (!vendors.length) throw new HttpError(404, 'Vendor not found.');
      const effectiveTenantId = req.user.is_super_admin ? Number(vendors[0].tenant_id) : tenantId;
      if (Number(vendors[0].tenant_id) !== effectiveTenantId) {
        throw new HttpError(403, 'Selected vendor does not belong to your account.');
      }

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
          `SELECT id, name, unit, tenant_id, purchase_price, margin_percent, selling_price FROM products WHERE id = ? FOR UPDATE`,
          [productId]
        );
        if (!products.length || Number(products[0].tenant_id) !== effectiveTenantId) {
          throw new HttpError(400, 'One of the selected products was not found for this account.');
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
          marginPercent: Number(prod.margin_percent),
        });
      }

      subtotal = round2(subtotal);
      const [poResult] = await conn.query(
        `INSERT INTO purchase_orders
         (tenant_id, po_number, vendor_id, order_date, vehicle_number, driver_name, driver_phone, transporter_name, subtotal, total_amount, status, comments, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?)`,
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

        // Increase stock automatically; optionally refresh product purchase cost & selling price using margin %
        if (updateProductCost) {
          const nextSelling = round2(item.unitPrice * (1 + item.marginPercent / 100));
          await conn.query(
            `UPDATE products SET stock_qty = stock_qty + ?, purchase_price = ?, selling_price = ? WHERE id = ?`,
            [item.quantity, item.unitPrice, nextSelling, item.productId]
          );
        } else {
          await conn.query(
            `UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?`,
            [item.quantity, item.productId]
          );
        }
      }

      const [rows] = await conn.query(
        `SELECT po.*, v.name AS vendor_name FROM purchase_orders po JOIN vendors v ON v.id = po.vendor_id WHERE po.id = ?`,
        [poId]
      );
      return { ...rows[0], items: resolvedItems };
    });

    res.status(201).json({ purchase: created });
  })
);

// POST /api/purchases/:id/cancel - cancel PO and reverse stock addition
router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const poId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');

    await withTransaction(async (conn) => {
      const [orders] = await conn.query(
        `SELECT * FROM purchase_orders WHERE id = ? AND ${guard.clause} FOR UPDATE`,
        [poId, ...guard.params]
      );
      if (!orders.length) throw new HttpError(404, 'Purchase order not found.');
      if (orders[0].status === 'CANCELLED') {
        throw new HttpError(400, 'This purchase order is already cancelled.');
      }

      const [items] = await conn.query(
        `SELECT product_id, quantity FROM purchase_order_items WHERE purchase_order_id = ?`,
        [poId]
      );

      for (const item of items) {
        const [products] = await conn.query(`SELECT id, name, stock_qty FROM products WHERE id = ? FOR UPDATE`, [item.product_id]);
        if (products.length) {
          const nextQty = Number(products[0].stock_qty) - Number(item.quantity);
          if (nextQty < 0) {
            throw new HttpError(
              400,
              `Cannot cancel PO because stock for "${products[0].name}" would become negative (current stock: ${products[0].stock_qty}).`
            );
          }
          await conn.query(`UPDATE products SET stock_qty = ? WHERE id = ?`, [round3(nextQty), item.product_id]);
        }
      }

      await conn.query(`UPDATE purchase_orders SET status = 'CANCELLED' WHERE id = ?`, [poId]);
    });

    res.json({ message: 'Purchase order cancelled and stock reversed.' });
  })
);

module.exports = router;
