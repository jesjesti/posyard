const express = require('express');
const { getPool, withTransaction } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, resolveYardTenantId, getRecordTenantGuard } = require('../utils/tenant');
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
const { getGlobalBusinessName } = require('../utils/appSettings');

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
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 's.is_deleted = 0'];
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
    if (from) {
      where.push(`s.sale_date >= ?`);
      params.push(from);
    }
    if (to) {
      where.push(`s.sale_date <= ?`);
      params.push(to);
    }

    const [sales] = await pool.query(
      `SELECT
         s.*,
         u.business_name AS tenant_name,
         tv.driver_name AS transport_driver_name,
         tv.vehicle_number AS linked_vehicle_number,
         (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count,
         (SELECT GROUP_CONCAT(CONCAT(si.product_name, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM si.quantity)), ' ', si.unit, ')') SEPARATOR ', ')
          FROM sale_items si WHERE si.sale_id = s.id) AS item_summary
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN transport_vehicles tv ON tv.id = s.transport_vehicle_id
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
      `SELECT s.*, u.business_name AS tenant_name, u.phone AS tenant_phone, u.address AS tenant_address,
              tv.driver_name AS transport_driver_name, tv.vehicle_type AS transport_vehicle_type
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       LEFT JOIN transport_vehicles tv ON tv.id = s.transport_vehicle_id
       WHERE s.id = ? AND s.is_deleted = 0 AND ${guard.clause}`,
      [saleId, ...guard.params]
    );
    if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');

    const [items] = await pool.query(`SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC`, [saleId]);
    res.json({ sale: { ...sales[0], items } });
  })
);

// GET /api/sales/:id/pdf
router.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 's.tenant_id');
    const pool = getPool();

    const [sales] = await pool.query(
      `SELECT s.*, u.business_name, u.phone AS biz_phone, u.address AS biz_address
       FROM sales s
       JOIN users u ON u.id = s.tenant_id
       WHERE s.id = ? AND s.is_deleted = 0 AND ${guard.clause}`,
      [saleId, ...guard.params]
    );
    if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');

    const [items] = await pool.query(`SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC`, [saleId]);
    const sale = sales[0];
    const globalBusinessName = await getGlobalBusinessName(pool);

    streamSaleInvoicePdf(res, {
      sale,
      items,
      business: {
        global_business_name: globalBusinessName,
        tenant_name: sale.business_name,
        business_name: sale.business_name,
        phone: sale.biz_phone,
        address: sale.biz_address,
      },
    });
  })
);

// POST /api/sales - Super Admin must select yard; GST flag is info-only; transport vehicle + credit tracking
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const saleDate = parseDateOrToday(req.body.sale_date);
    const invoiceNumber = optionalText(req.body.invoice_number, 60) || generateDocNumber('INV');
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

    if (rawItems.length === 0) {
      throw new HttpError(400, 'Please add at least one product to the sale.');
    }

    const discountType = String(req.body.discount_type || 'FLAT').toUpperCase() === 'PERCENT' ? 'PERCENT' : 'FLAT';
    const discountValue = round2(parseNumber(req.body.discount_value, 'Discount value', { min: 0, fallback: 0 }));
    const isGstApplied = Boolean(req.body.is_gst_applied); // Info-only flag, no tax calculation
    const salePaymentType = String(req.body.sale_payment_type || 'PAID').toUpperCase(); // PAID | CREDIT | PARTIAL
    const rawMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    const paymentMode = salePaymentType === 'CREDIT' ? 'CREDIT' : PAYMENT_MODES.includes(rawMode) ? rawMode : 'CASH';
    const comments = optionalText(req.body.comments, 1000);
    const showNotesOnInvoice = Boolean(req.body.show_notes_on_invoice);

    const created = await withTransaction(async (conn) => {
      const effectiveTenantId = await resolveYardTenantId(conn, req);

      let customerId = req.body.customer_id ? Number(req.body.customer_id) : null;
      let customerName = optionalText(req.body.customer_name, 180) || 'Walk-in Customer';
      let customerType = String(req.body.customer_type || 'WALK_IN').toUpperCase();
      if (!CUSTOMER_TYPES.includes(customerType)) customerType = 'WALK_IN';
      let customerPhone = optionalText(req.body.customer_phone, 40);
      let vehicleNumber = optionalText(req.body.vehicle_number, 60);

      if (customerId) {
        const [custRows] = await conn.query(`SELECT * FROM customers WHERE id = ? AND is_deleted = 0`, [customerId]);
        if (!custRows.length) throw new HttpError(404, 'Selected customer not found.');
        const cust = custRows[0];
        customerName = cust.name;
        customerType = cust.customer_type;
        customerPhone = customerPhone || cust.phone;
        vehicleNumber = vehicleNumber || cust.vehicle_number;
      }

      // Optional linked transport vehicle & freight payout tracking
      let transportVehicleId = req.body.transport_vehicle_id ? Number(req.body.transport_vehicle_id) : null;
      let transportCost = 0;
      let transportPaymentStatus = 'NONE';
      let transportPaidAmount = 0;

      if (transportVehicleId) {
        const [tvRows] = await conn.query(
          `SELECT id, vehicle_number FROM transport_vehicles WHERE id = ? AND is_deleted = 0`,
          [transportVehicleId]
        );
        if (!tvRows.length) throw new HttpError(404, 'Selected transport vehicle not found.');
        vehicleNumber = vehicleNumber || tvRows[0].vehicle_number;
        transportCost = round2(parseNumber(req.body.transport_cost, 'Transport cost', { min: 0, fallback: 0 }));

        const tType = String(req.body.transport_payment_status || 'CREDIT').toUpperCase();
        if (transportCost <= 0) {
          transportPaymentStatus = 'NONE';
          transportPaidAmount = 0;
        } else if (tType === 'PAID') {
          transportPaymentStatus = 'PAID';
          transportPaidAmount = transportCost;
        } else if (tType === 'PARTIAL') {
          transportPaidAmount = round2(parseNumber(req.body.transport_paid_amount, 'Transport paid amount', { min: 0, fallback: 0 }));
          if (transportPaidAmount >= transportCost) {
            transportPaidAmount = transportCost;
            transportPaymentStatus = 'PAID';
          } else if (transportPaidAmount <= 0) {
            transportPaymentStatus = 'CREDIT';
          } else {
            transportPaymentStatus = 'PARTIAL';
          }
        } else {
          transportPaymentStatus = 'CREDIT';
          transportPaidAmount = 0;
        }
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
          `SELECT id, name, unit, purchase_price, margin_type, margin_value, selling_price, low_stock_threshold
           FROM products WHERE id = ? AND is_deleted = 0`,
          [productId]
        );
        if (!products.length) {
          throw new HttpError(400, 'One of the selected products was not found.');
        }
        const prod = products[0];

        const [stockRows] = await conn.query(
          `SELECT stock_qty FROM product_stocks WHERE product_id = ? AND tenant_id = ? FOR UPDATE`,
          [productId, effectiveTenantId]
        );
        const available = stockRows.length ? Number(stockRows[0].stock_qty) : 0;

        if (available < qty) {
          throw new HttpError(
            400,
            `Insufficient stock in this yard for "${prod.name}". Available: ${available} ${prod.unit}, Requested: ${qty} ${prod.unit}.`
          );
        }

        const unitPrice = round2(
          raw.unit_price !== undefined && raw.unit_price !== '' && raw.unit_price !== null
            ? parseNumber(raw.unit_price, 'Unit price', { min: 0 })
            : Number(prod.selling_price)
        );
        const lineTotal = round2(qty * unitPrice);
        const costPrice = round2(Number(prod.purchase_price || 0));
        const marginType = prod.margin_type === 'FIXED' ? 'FIXED' : 'PERCENT';
        const marginValue = round2(Number(prod.margin_value || 0));
        const profitAmount = round2((unitPrice - costPrice) * qty);
        subtotal += lineTotal;

        resolvedItems.push({
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          quantity: qty,
          unitPrice,
          costPrice,
          marginType,
          marginValue,
          lineTotal,
          profitAmount,
        });
      }

      subtotal = round2(subtotal);
      let discountAmount = discountType === 'PERCENT' ? round2((subtotal * discountValue) / 100) : round2(discountValue);
      if (discountAmount > subtotal) discountAmount = subtotal;
      const finalAmount = round2(subtotal - discountAmount);

      let paidAmount;
      if (salePaymentType === 'CREDIT') {
        paidAmount = 0;
      } else if (salePaymentType === 'PARTIAL') {
        paidAmount = round2(parseNumber(req.body.paid_amount, 'Paid amount', { min: 0, fallback: 0 }));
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
          'Please select a saved Customer record when making a Credit or Partial payment sale.'
        );
      }

      const [saleResult] = await conn.query(
        `INSERT INTO sales
         (tenant_id, invoice_number, customer_id, customer_name, customer_type, customer_phone, customer_gst,
          vehicle_number, transport_vehicle_id, sale_date, subtotal, discount_type, discount_value, discount_amount,
          is_gst_applied, gst_rate, gst_amount, final_amount, paid_amount, balance_amount,
          transport_cost, transport_payment_status, transport_paid_amount,
          payment_mode, payment_status, status, comments, show_notes_on_invoice, created_by, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, 0)`,
        [
          effectiveTenantId,
          invoiceNumber,
          customerId,
          customerName,
          customerType,
          customerPhone,
          vehicleNumber,
          transportVehicleId,
          saleDate,
          subtotal,
          discountType,
          discountValue,
          discountAmount,
          isGstApplied ? 1 : 0,
          finalAmount,
          paidAmount,
          balanceAmount,
          transportCost,
          transportPaymentStatus,
          transportPaidAmount,
          paymentMode,
          paymentStatus,
          comments,
          showNotesOnInvoice ? 1 : 0,
          req.user.id,
        ]
      );

      const saleId = saleResult.insertId;

      for (const item of resolvedItems) {
        await conn.query(
          `INSERT INTO sale_items
           (tenant_id, sale_id, product_id, product_name, hsn_code, unit, quantity, unit_price, cost_price, margin_type, margin_value, line_total, profit_amount)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            effectiveTenantId,
            saleId,
            item.productId,
            item.productName,
            item.unit,
            item.quantity,
            item.unitPrice,
            item.costPrice,
            item.marginType,
            item.marginValue,
            item.lineTotal,
            item.profitAmount,
          ]
        );

        await conn.query(
          `UPDATE product_stocks SET stock_qty = stock_qty - ? WHERE product_id = ? AND tenant_id = ?`,
          [item.quantity, item.productId, effectiveTenantId]
        );
      }

      const [rows] = await conn.query(
        `SELECT s.*, tv.driver_name AS transport_driver_name, tv.vehicle_number AS linked_vehicle_number
         FROM sales s
         LEFT JOIN transport_vehicles tv ON tv.id = s.transport_vehicle_id
         WHERE s.id = ?`,
        [saleId]
      );
      return { ...rows[0], items: resolvedItems };
    });

    res.status(201).json({ sale: created });
  })
);

// POST /api/sales/:id/cancel - cancel sale and restore yard stock
router.post(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');

    await withTransaction(async (conn) => {
      const [sales] = await conn.query(
        `SELECT * FROM sales WHERE id = ? AND is_deleted = 0 AND ${guard.clause} FOR UPDATE`,
        [saleId, ...guard.params]
      );
      if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');
      if (sales[0].status === 'CANCELLED') {
        throw new HttpError(400, 'This sale invoice is already cancelled.');
      }

      const yardId = Number(sales[0].tenant_id);
      const [items] = await conn.query(`SELECT product_id, quantity FROM sale_items WHERE sale_id = ?`, [saleId]);
      for (const item of items) {
        await conn.query(
          `INSERT INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
           VALUES (?, ?, ?, 10)
           ON DUPLICATE KEY UPDATE stock_qty = stock_qty + VALUES(stock_qty)`,
          [item.product_id, yardId, item.quantity]
        );
      }

      await conn.query(`UPDATE sales SET status = 'CANCELLED' WHERE id = ?`, [saleId]);
    });

    res.json({ message: 'Sale cancelled and yard stock restored.' });
  })
);

// DELETE /api/sales/:id (Soft delete; restores yard stock if previously completed)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const saleId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');

    await withTransaction(async (conn) => {
      const [sales] = await conn.query(
        `SELECT * FROM sales WHERE id = ? AND is_deleted = 0 AND ${guard.clause} FOR UPDATE`,
        [saleId, ...guard.params]
      );
      if (!sales.length) throw new HttpError(404, 'Sale invoice not found.');

      if (sales[0].status === 'COMPLETED') {
        const yardId = Number(sales[0].tenant_id);
        const [items] = await conn.query(`SELECT product_id, quantity FROM sale_items WHERE sale_id = ?`, [saleId]);
        for (const item of items) {
          await conn.query(
            `INSERT INTO product_stocks (product_id, tenant_id, stock_qty, low_stock_threshold)
             VALUES (?, ?, ?, 10)
             ON DUPLICATE KEY UPDATE stock_qty = stock_qty + VALUES(stock_qty)`,
            [item.product_id, yardId, item.quantity]
          );
        }
      }

      await conn.query(
        `UPDATE sales SET is_deleted = 1, status = 'CANCELLED', deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
        [req.user.id, saleId]
      );
    });

    res.json({ message: 'Sale deleted.' });
  })
);

module.exports = router;
