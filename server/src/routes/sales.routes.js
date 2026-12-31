const express = require('express');
const { getPool, withTransaction } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
const {
  optionalText,
  parseNumber,
  parseDateOrToday,
  generateDocNumber,
  PAYMENT_MODES,
  CUSTOMER_TYPES,
  round2,
  round3,
} = require('../utils/validators');
const { streamSaleInvoicePdf } = require('../utils/pdfInvoice');

const router = express.Router();
router.use(requireAuth);

// GET /api/sales
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 's.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const paymentStatus = typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim().toUpperCase() : '';
    const customerId = req.query.customerId ? Number(req.query.customerId) : null;

    const where = [scope.clause];
    const params = [...scope.params];

    if (search) {
      where.push(`(s.invoice_number LIKE ? OR s.customer_name LIKE ? OR s.customer_phone LIKE ? OR s.vehicle_number LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (['PAID', 'PARTIAL', 'CREDIT'].includes(paymentStatus)) {
      where.push(`s.payment_status = ?`);
      params.push(paymentStatus);
    }
    if (customerId && Number.isInteger(customerId)) {
      where.push(`s.customer_id = ?`);
      params.push(customerId);
    }

    const [sales] = await pool.query(
      `SELECT
         s.*,
         u.business_name AS tenant_name,
         (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count,
         (SELECT GROUP_CONCAT(CONCAT(si.product_name, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM si.quantity)), ' ', si.unit, ')') SEPARATOR ', ')
          FROM sale_items si WHERE si.sale_id = s.id) AS item_summary
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE ${where.join(' AND ')}
       ORDER BY s.sale_date DESC, s.id DESC`,
      params
    );

    res.json({ sales });
  })
);

// GET /api/sales/:id
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 's.tenant_id');
    const pool = getPool();

    const [sales] = await pool.query(
      `SELECT s.*, u.business_name AS tenant_name, u.phone AS tenant_phone, u.address AS tenant_address, u.gst_number AS tenant_gst
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE s.id = ? AND ${guard.clause}`,
      [saleId, ...guard.params]
    );
    if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');

    const [items] = await pool.query(`SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC`, [saleId]);
    res.json({ sale: { ...sales[0], items } });
  })
);

// GET /api/sales/:id/pdf - stream printable PDF invoice
router.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 's.tenant_id');
    const pool = getPool();

    const [sales] = await pool.query(
      `SELECT s.*, u.business_name, u.phone AS biz_phone, u.address AS biz_address, u.gst_number AS biz_gst
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE s.id = ? AND ${guard.clause}`,
      [saleId, ...guard.params]
    );
    if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');

    const [items] = await pool.query(`SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC`, [saleId]);
    const sale = sales[0];

    streamSaleInvoicePdf(res, {
      sale,
      items,
      business: {
        business_name: sale.business_name,
        phone: sale.biz_phone,
        address: sale.biz_address,
        gst_number: sale.biz_gst,
      },
    });
  })
);

// POST /api/sales - create sale, compute discount/GST/final price, deduct stock atomically
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const saleDate = parseDateOrToday(req.body.sale_date);
    const invoiceNumber = optionalText(req.body.invoice_number, 60) || generateDocNumber('INV');
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

    if (rawItems.length === 0) {
      throw new HttpError(400, 'Please add at least one product to the sale.');
    }

    const discountType = String(req.body.discount_type || 'FLAT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'FLAT';
    const discountValue = round2(parseNumber(req.body.discount_value, 'Discount value', { min: 0, fallback: 0 }));
    const isGstApplied = Boolean(req.body.is_gst_applied);
    const gstRate = isGstApplied
      ? round2(parseNumber(req.body.gst_rate, 'GST %', { min: 0, max: 100, fallback: 18 }))
      : 0;
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const comments = optionalText(req.body.comments, 1000);
    const allowNegativeStock = Boolean(req.body.allow_negative_stock);

    const created = await withTransaction(async (conn) => {
      let customerId = req.body.customer_id ? Number(req.body.customer_id) : null;
      let effectiveTenantId = tenantId;
      let customerName = optionalText(req.body.customer_name, 180) || 'Walk-in Customer';
      let customerType = String(req.body.customer_type || 'WALK_IN').toUpperCase();
      if (!CUSTOMER_TYPES.includes(customerType)) customerType = 'WALK_IN';
      let customerPhone = optionalText(req.body.customer_phone, 40);
      let customerGst = optionalText(req.body.customer_gst, 40);
      let vehicleNumber = optionalText(req.body.vehicle_number, 60);

      if (customerId) {
        const [custRows] = await conn.query(`SELECT * FROM customers WHERE id = ?`, [customerId]);
        if (!custRows.length) throw new HttpError(404, 'Selected customer not found.');
        const cust = custRows[0];
        if (!req.user.is_super_admin && Number(cust.tenant_id) !== req.user.id) {
          throw new HttpError(403, 'Selected customer does not belong to your account.');
        }
        effectiveTenantId = Number(cust.tenant_id);
        customerName = cust.name;
        customerType = cust.customer_type;
        customerPhone = customerPhone || cust.phone;
        customerGst = customerGst || cust.gst_number;
        vehicleNumber = vehicleNumber || cust.vehicle_number;
      }

      const resolvedItems = [];
      let subtotal = 0;

      for (const raw of rawItems) {
        const productId = Number(raw.product_id);
        if (!Number.isInteger(productId) || productId <= 0) {
          throw new HttpError(400, 'Each line item must have a valid product.');
        }
        const qty = round3(parseNumber(raw.quantity, 'Quantity', { min: 0.001 }));

        const [products] = await conn.query(
          `SELECT id, tenant_id, name, hsn_code, unit, selling_price, stock_qty FROM products WHERE id = ? FOR UPDATE`,
          [productId]
        );
        if (!products.length || Number(products[0].tenant_id) !== effectiveTenantId) {
          throw new HttpError(400, 'One of the selected products does not belong to this tenant.');
        }
        const prod = products[0];

        if (!allowNegativeStock && Number(prod.stock_qty) < qty) {
          throw new HttpError(
            400,
            `Insufficient stock for "${prod.name}". Available: ${prod.stock_qty} ${prod.unit}, Requested: ${qty} ${prod.unit}.`
          );
        }

        const unitPrice = round2(
          raw.unit_price !== undefined && raw.unit_price !== '' && raw.unit_price !== null
            ? parseNumber(raw.unit_price, 'Unit price', { min: 0 })
            : Number(prod.selling_price)
        );
        const lineTotal = round2(qty * unitPrice);
        subtotal += lineTotal;

        resolvedItems.push({
          productId: prod.id,
          productName: prod.name,
          hsnCode: prod.hsn_code,
          unit: prod.unit,
          quantity: qty,
          unitPrice,
          lineTotal,
        });
      }

      subtotal = round2(subtotal);
      let discountAmount = discountType === 'PERCENT' ? round2((subtotal * discountValue) / 100) : round2(discountValue);
      if (discountAmount > subtotal) discountAmount = subtotal;

      const taxableAmount = round2(subtotal - discountAmount);
      const gstAmount = isGstApplied ? round2((taxableAmount * gstRate) / 100) : 0;
      const finalAmount = round2(taxableAmount + gstAmount);

      // Compute upfront paid amount vs credit balance
      let paidAmount;
      if (paymentMode === 'CREDIT') {
        paidAmount = 0;
      } else if (req.body.paid_amount !== undefined && req.body.paid_amount !== '' && req.body.paid_amount !== null) {
        paidAmount = round2(parseNumber(req.body.paid_amount, 'Paid amount', { min: 0 }));
      } else {
        paidAmount = finalAmount;
      }

      if (paidAmount > finalAmount) paidAmount = finalAmount;
      const balanceAmount = round2(finalAmount - paidAmount);

      let paymentStatus = 'PAID';
      if (paidAmount <= 0 && finalAmount > 0) paymentStatus = 'CREDIT';
      else if (balanceAmount > 0) paymentStatus = 'PARTIAL';

      if (balanceAmount > 0 && !customerId) {
        throw new HttpError(
          400,
          'Please select or add a saved Customer record when making a Credit or Partial payment sale.'
        );
      }

      const [saleResult] = await conn.query(
        `INSERT INTO sales
         (tenant_id, invoice_number, customer_id, customer_name, customer_type, customer_phone, customer_gst, vehicle_number,
          sale_date, subtotal, discount_type, discount_value, discount_amount, is_gst_applied, gst_rate, gst_amount,
          final_amount, paid_amount, balance_amount, payment_mode, payment_status, status, comments, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?)`,
        [
          effectiveTenantId,
          invoiceNumber,
          customerId,
          customerName,
          customerType,
          customerPhone,
          customerGst,
          vehicleNumber,
          saleDate,
          subtotal,
          discountType,
          discountValue,
          discountAmount,
          isGstApplied ? 1 : 0,
          gstRate,
          gstAmount,
          finalAmount,
          paidAmount,
          balanceAmount,
          paymentMode,
          paymentStatus,
          comments,
          req.user.id,
        ]
      );

      const saleId = saleResult.insertId;

      for (const item of resolvedItems) {
        await conn.query(
          `INSERT INTO sale_items
           (tenant_id, sale_id, product_id, product_name, hsn_code, unit, quantity, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [effectiveTenantId, saleId, item.productId, item.productName, item.hsnCode, item.unit, item.quantity, item.unitPrice, item.lineTotal]
        );

        await conn.query(`UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?`, [item.quantity, item.productId]);
      }

      const [rows] = await conn.query(`SELECT * FROM sales WHERE id = ?`, [saleId]);
      return { ...rows[0], items: resolvedItems };
    });

    res.status(201).json({ sale: created });
  })
);

// POST /api/sales/:id/cancel - cancel sale and restore stock
router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');

    await withTransaction(async (conn) => {
      const [sales] = await conn.query(`SELECT * FROM sales WHERE id = ? AND ${guard.clause} FOR UPDATE`, [
        saleId,
        ...guard.params,
      ]);
      if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');
      if (sales[0].status === 'CANCELLED') {
        throw new HttpError(400, 'This sale invoice is already cancelled.');
      }

      const [items] = await conn.query(`SELECT product_id, quantity FROM sale_items WHERE sale_id = ?`, [saleId]);
      for (const item of items) {
        await conn.query(`UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?`, [item.quantity, item.product_id]);
      }

      await conn.query(`UPDATE sales SET status = 'CANCELLED' WHERE id = ?`, [saleId]);
    });

    res.json({ message: 'Sale cancelled and product stock restored.' });
  })
);

module.exports = router;
