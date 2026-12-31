const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
const { requireText, optionalText, parseNumber, round2, round3 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

function resolvePricing(body, existing = null) {
  const purchasePrice = round2(
    parseNumber(body.purchase_price ?? existing?.purchase_price ?? 0, 'Purchase price', { min: 0, fallback: 0 })
  );

  const hasMargin = body.margin_percent !== undefined && body.margin_percent !== '' && body.margin_percent !== null;
  const hasSelling = body.selling_price !== undefined && body.selling_price !== '' && body.selling_price !== null;

  let marginPercent;
  let sellingPrice;

  if (hasMargin && !hasSelling) {
    marginPercent = round2(parseNumber(body.margin_percent, 'Margin %', { min: -100, max: 1000 }));
    sellingPrice = round2(purchasePrice * (1 + marginPercent / 100));
  } else if (hasSelling && !hasMargin) {
    sellingPrice = round2(parseNumber(body.selling_price, 'Selling price', { min: 0 }));
    marginPercent = purchasePrice > 0 ? round2(((sellingPrice - purchasePrice) / purchasePrice) * 100) : 0;
  } else if (hasMargin && hasSelling) {
    marginPercent = round2(parseNumber(body.margin_percent, 'Margin %', { min: -100, max: 1000 }));
    sellingPrice = round2(parseNumber(body.selling_price, 'Selling price', { min: 0 }));
  } else {
    marginPercent = existing ? Number(existing.margin_percent) : 0;
    sellingPrice = existing ? Number(existing.selling_price) : purchasePrice;
  }

  return { purchasePrice, marginPercent, sellingPrice };
}

// GET /api/products
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'p.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const lowStock = req.query.lowStock === 'true';

    const where = [scope.clause];
    const params = [...scope.params];

    if (search) {
      where.push(`(p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ? OR p.hsn_code LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (category) {
      where.push(`p.category = ?`);
      params.push(category);
    }
    if (lowStock) {
      where.push(`p.stock_qty <= p.low_stock_threshold`);
    }

    const [rows] = await pool.query(
      `SELECT p.*, u.business_name AS tenant_name
       FROM products p
       JOIN users u ON u.id = p.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.name ASC`,
      params
    );

    res.json({ products: rows });
  })
);

// POST /api/products
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const name = requireText(req.body.name, 'Product name', 180);
    const sku = optionalText(req.body.sku, 80);
    const category = optionalText(req.body.category, 120);
    const unit = optionalText(req.body.unit, 40) || 'Unit';
    const { purchasePrice, marginPercent, sellingPrice } = resolvePricing(req.body);
    const stockQty = round3(parseNumber(req.body.stock_qty, 'Stock quantity', { min: 0, fallback: 0 }));
    const lowStockThreshold = round3(parseNumber(req.body.low_stock_threshold, 'Low stock alert', { min: 0, fallback: 10 }));
    const hsnCode = optionalText(req.body.hsn_code, 40);
    const defaultGstRate = round2(parseNumber(req.body.default_gst_rate, 'GST rate', { min: 0, max: 100, fallback: 18 }));
    const description = optionalText(req.body.description, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO products
       (tenant_id, name, sku, category, unit, purchase_price, margin_percent, selling_price, stock_qty, low_stock_threshold, hsn_code, default_gst_rate, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenantId, name, sku, category, unit, purchasePrice, marginPercent, sellingPrice, stockQty, lowStockThreshold, hsnCode, defaultGstRate, description]
    );

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [result.insertId]);
    res.status(201).json({ product: rows[0] });
  })
);

// PUT /api/products/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) throw new HttpError(400, 'Invalid product ID.');

    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM products WHERE id = ? AND ${guard.clause}`, [productId, ...guard.params]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');
    const existing = existingRows[0];

    const name = requireText(req.body.name, 'Product name', 180);
    const sku = optionalText(req.body.sku, 80);
    const category = optionalText(req.body.category, 120);
    const unit = optionalText(req.body.unit, 40) || 'Unit';
    const { purchasePrice, marginPercent, sellingPrice } = resolvePricing(req.body, existing);
    const stockQty = round3(parseNumber(req.body.stock_qty ?? existing.stock_qty, 'Stock quantity', { min: 0 }));
    const lowStockThreshold = round3(
      parseNumber(req.body.low_stock_threshold ?? existing.low_stock_threshold, 'Low stock alert', { min: 0 })
    );
    const hsnCode = optionalText(req.body.hsn_code, 40);
    const defaultGstRate = round2(
      parseNumber(req.body.default_gst_rate ?? existing.default_gst_rate, 'GST rate', { min: 0, max: 100 })
    );
    const description = optionalText(req.body.description, 1000);
    const isActive = req.body.is_active === undefined ? existing.is_active : req.body.is_active ? 1 : 0;

    await pool.query(
      `UPDATE products
       SET name = ?, sku = ?, category = ?, unit = ?, purchase_price = ?, margin_percent = ?, selling_price = ?,
           stock_qty = ?, low_stock_threshold = ?, hsn_code = ?, default_gst_rate = ?, description = ?, is_active = ?
       WHERE id = ? AND ${guard.clause}`,
      [name, sku, category, unit, purchasePrice, marginPercent, sellingPrice, stockQty, lowStockThreshold, hsnCode, defaultGstRate, description, isActive, productId, ...guard.params]
    );

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.json({ product: rows[0] });
  })
);

// PATCH /api/products/:id/margin - quick margin & price update popup
router.patch(
  '/:id/margin',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM products WHERE id = ? AND ${guard.clause}`, [productId, ...guard.params]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');

    const { purchasePrice, marginPercent, sellingPrice } = resolvePricing(req.body, existingRows[0]);
    await pool.query(
      `UPDATE products SET purchase_price = ?, margin_percent = ?, selling_price = ? WHERE id = ? AND ${guard.clause}`,
      [purchasePrice, marginPercent, sellingPrice, productId, ...guard.params]
    );

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.json({ product: rows[0] });
  })
);

// PATCH /api/products/:id/stock - quick manual stock adjustment
router.patch(
  '/:id/stock',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM products WHERE id = ? AND ${guard.clause}`, [productId, ...guard.params]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');

    const mode = String(req.body.mode || 'SET').toUpperCase();
    const value = parseNumber(req.body.quantity, 'Quantity', { min: 0 });
    let nextQty = Number(existingRows[0].stock_qty);

    if (mode === 'ADD') nextQty += value;
    else if (mode === 'SUBTRACT') nextQty -= value;
    else nextQty = value;

    if (nextQty < 0) {
      throw new HttpError(400, 'Stock quantity cannot become negative.');
    }

    await pool.query(`UPDATE products SET stock_qty = ? WHERE id = ? AND ${guard.clause}`, [
      round3(nextQty),
      productId,
      ...guard.params,
    ]);

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.json({ product: rows[0] });
  })
);

// DELETE /api/products/:id
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(`DELETE FROM products WHERE id = ? AND ${guard.clause}`, [productId, ...guard.params]);
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found.');
    res.json({ message: 'Product deleted.' });
  })
);

module.exports = router;
