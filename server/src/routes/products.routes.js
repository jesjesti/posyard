const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope } = require('../utils/tenant');
const { requireText, optionalText, parseNumber, round2, round3 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

function resolvePricing(body, existing = null) {
  const purchasePrice = round2(
    parseNumber(body.purchase_price ?? existing?.purchase_price ?? 0, 'Purchase price', { min: 0, fallback: 0 })
  );
  const marginType = String(body.margin_type || existing?.margin_type || 'PERCENT').toUpperCase() === 'FIXED' ? 'FIXED' : 'PERCENT';

  const hasMarginVal = body.margin_value !== undefined && body.margin_value !== '' && body.margin_value !== null;
  const hasSelling = body.selling_price !== undefined && body.selling_price !== '' && body.selling_price !== null;

  let marginValue;
  let sellingPrice;

  if (hasMarginVal && !hasSelling) {
    marginValue = round2(parseNumber(body.margin_value, 'Margin', { min: -100000, max: 1000000 }));
    sellingPrice = marginType === 'FIXED' ? round2(purchasePrice + marginValue) : round2(purchasePrice * (1 + marginValue / 100));
  } else if (hasSelling && !hasMarginVal) {
    sellingPrice = round2(parseNumber(body.selling_price, 'Selling price', { min: 0 }));
    marginValue =
      marginType === 'FIXED'
        ? round2(sellingPrice - purchasePrice)
        : purchasePrice > 0
        ? round2(((sellingPrice - purchasePrice) / purchasePrice) * 100)
        : 0;
  } else if (hasMarginVal && hasSelling) {
    marginValue = round2(parseNumber(body.margin_value, 'Margin', { min: -100000, max: 1000000 }));
    sellingPrice = round2(parseNumber(body.selling_price, 'Selling price', { min: 0 }));
  } else {
    marginValue = existing ? Number(existing.margin_value) : 0;
    sellingPrice = existing ? Number(existing.selling_price) : purchasePrice;
  }

  const marginPercent =
    marginType === 'PERCENT'
      ? marginValue
      : purchasePrice > 0
      ? round2(((sellingPrice - purchasePrice) / purchasePrice) * 100)
      : 0;

  return { purchasePrice, marginType, marginValue, marginPercent, sellingPrice };
}

// GET /api/products - common product catalog with yard-specific stock (and stock_by_yard map)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const lowStock = req.query.lowStock === 'true';

    const where = ['p.is_deleted = 0'];
    const params = [];

    if (search) {
      where.push(`(p.name LIKE ? OR p.sku LIKE ? OR p.category LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category) {
      where.push(`p.category = ?`);
      params.push(category);
    }

    let query;
    let queryParams;
    if (scope.isAllTenants) {
      query = `
        SELECT p.id, p.name, p.sku, p.category, p.unit, p.purchase_price, p.margin_type, p.margin_value,
               p.margin_percent, p.selling_price, p.low_stock_threshold, p.description, p.is_active,
               COALESCE(ps_all.total_stock, 0) AS stock_qty
        FROM products p
        LEFT JOIN (
          SELECT product_id, SUM(stock_qty) AS total_stock
          FROM product_stocks
          GROUP BY product_id
        ) ps_all ON ps_all.product_id = p.id
        WHERE ${where.join(' AND ')}
        ${lowStock ? 'HAVING stock_qty <= p.low_stock_threshold' : ''}
        ORDER BY p.name ASC
      `;
      queryParams = params;
    } else {
      query = `
        SELECT p.id, p.name, p.sku, p.category, p.unit, p.purchase_price, p.margin_type, p.margin_value,
               p.margin_percent, p.selling_price,
               COALESCE(ps.low_stock_threshold, p.low_stock_threshold) AS low_stock_threshold,
               p.description, p.is_active,
               COALESCE(ps.stock_qty, 0) AS stock_qty
        FROM products p
        LEFT JOIN product_stocks ps ON ps.product_id = p.id AND ps.tenant_id = ?
        WHERE ${where.join(' AND ')}
        ${lowStock ? 'HAVING stock_qty <= low_stock_threshold' : ''}
        ORDER BY p.name ASC
      `;
      queryParams = [scope.tenantId, ...params];
    }

    const [rows] = await pool.query(query, queryParams);

    // Attach per-yard stock breakdown (super helpful for Super Admin & Sales screen)
    const [stockRows] = await pool.query(
      `SELECT ps.product_id, ps.tenant_id, ps.stock_qty, u.business_name AS yard_name
       FROM product_stocks ps
       JOIN users u ON u.id = ps.tenant_id
       WHERE u.is_deleted = 0`
    );
    const byProduct = new Map();
    for (const s of stockRows) {
      if (!byProduct.has(s.product_id)) byProduct.set(s.product_id, []);
      byProduct.get(s.product_id).push({
        tenant_id: Number(s.tenant_id),
        yard_name: s.yard_name,
        stock_qty: Number(s.stock_qty),
      });
    }

    res.json({
      products: rows.map((p) => ({
        ...p,
        stock_by_yard: byProduct.get(p.id) || [],
      })),
    });
  })
);

// POST /api/products (Common catalog; optional initial stock for a selected yard)
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Product name', 180);
    const sku = optionalText(req.body.sku, 80);
    const category = optionalText(req.body.category, 120);
    const unit = optionalText(req.body.unit, 40) || 'Foot';
    const { purchasePrice, marginType, marginValue, marginPercent, sellingPrice } = resolvePricing(req.body);
    const lowStockThreshold = round3(parseNumber(req.body.low_stock_threshold, 'Low stock alert', { min: 0, fallback: 10 }));
    const initialStock = round3(parseNumber(req.body.stock_qty, 'Initial stock', { min: 0, fallback: 0 }));
    const description = optionalText(req.body.description, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO products
       (tenant_id, name, sku, category, unit, purchase_price, margin_type, margin_value, margin_percent, selling_price, stock_qty, low_stock_threshold, hsn_code, default_gst_rate, description, is_deleted)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, 0, ?, 0)`,
      [name, sku, category, unit, purchasePrice, marginType, marginValue, marginPercent, sellingPrice, lowStockThreshold, description]
    );

    const productId = result.insertId;
    const stockTenantId = req.user.is_super_admin
      ? req.body.stock_tenant_id
        ? Number(req.body.stock_tenant_id)
        : null
      : req.user.id;

    if (stockTenantId && Number.isInteger(stockTenantId) && initialStock > 0) {
      await pool.query(
        `INSERT INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE stock_qty = VALUES(stock_qty), low_stock_threshold = VALUES(low_stock_threshold)`,
        [productId, stockTenantId, initialStock, lowStockThreshold]
      );
    }

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.status(201).json({ product: rows[0] });
  })
);

// PUT /api/products/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM products WHERE id = ? AND is_deleted = 0`, [productId]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');
    const existing = existingRows[0];

    const name = requireText(req.body.name, 'Product name', 180);
    const sku = optionalText(req.body.sku, 80);
    const category = optionalText(req.body.category, 120);
    const unit = optionalText(req.body.unit, 40) || 'Foot';
    const { purchasePrice, marginType, marginValue, marginPercent, sellingPrice } = resolvePricing(req.body, existing);
    const lowStockThreshold = round3(
      parseNumber(req.body.low_stock_threshold ?? existing.low_stock_threshold, 'Low stock alert', { min: 0 })
    );
    const description = optionalText(req.body.description, 1000);

    await pool.query(
      `UPDATE products
       SET name = ?, sku = ?, category = ?, unit = ?, purchase_price = ?, margin_type = ?, margin_value = ?,
           margin_percent = ?, selling_price = ?, low_stock_threshold = ?, description = ?
       WHERE id = ? AND is_deleted = 0`,
      [name, sku, category, unit, purchasePrice, marginType, marginValue, marginPercent, sellingPrice, lowStockThreshold, description, productId]
    );

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.json({ product: rows[0] });
  })
);

// PATCH /api/products/:id/margin - update margin (% or fixed ₹) & selling price
router.patch(
  '/:id/margin',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT * FROM products WHERE id = ? AND is_deleted = 0`, [productId]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');

    const { purchasePrice, marginType, marginValue, marginPercent, sellingPrice } = resolvePricing(req.body, existingRows[0]);
    await pool.query(
      `UPDATE products
       SET purchase_price = ?, margin_type = ?, margin_value = ?, margin_percent = ?, selling_price = ?
       WHERE id = ? AND is_deleted = 0`,
      [purchasePrice, marginType, marginValue, marginPercent, sellingPrice, productId]
    );

    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.json({ product: rows[0] });
  })
);

// PATCH /api/products/:id/stock - adjust stock for a specific yard
router.patch(
  '/:id/stock',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const pool = getPool();
    const [existingRows] = await pool.query(`SELECT id, low_stock_threshold FROM products WHERE id = ? AND is_deleted = 0`, [productId]);
    if (!existingRows.length) throw new HttpError(404, 'Product not found.');

    let yardId = req.user.is_super_admin ? Number(req.body.tenant_id) : req.user.id;
    if (!Number.isInteger(yardId) || yardId <= 0) {
      throw new HttpError(400, 'Please select which Yard to adjust stock for.');
    }

    const [stockRows] = await pool.query(
      `SELECT stock_qty, low_stock_threshold FROM product_stocks WHERE product_id = ? AND tenant_id = ?`,
      [productId, yardId]
    );
    const currentQty = stockRows.length ? Number(stockRows[0].stock_qty) : 0;
    const threshold = stockRows.length ? Number(stockRows[0].low_stock_threshold) : Number(existingRows[0].low_stock_threshold);

    const mode = String(req.body.mode || 'SET').toUpperCase();
    const value = parseNumber(req.body.quantity, 'Quantity', { min: 0 });
    let nextQty = currentQty;
    if (mode === 'ADD') nextQty += value;
    else if (mode === 'SUBTRACT') nextQty -= value;
    else nextQty = value;

    if (nextQty < 0) {
      throw new HttpError(400, 'Yard stock quantity cannot become negative.');
    }

    await pool.query(
      `INSERT INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE stock_qty = VALUES(stock_qty)`,
      [productId, yardId, round3(nextQty), threshold]
    );

    res.json({ stock_qty: round3(nextQty), tenant_id: yardId });
  })
);

// DELETE /api/products/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const productId = Number(req.params.id);
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE products SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE id = ? AND is_deleted = 0`,
      [req.user.id, productId]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found.');
    res.json({ message: 'Product deleted.' });
  })
);

module.exports = router;
