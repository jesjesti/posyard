const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { getReadTenantScope, getWriteTenantId, getRecordTenantGuard } = require('../utils/tenant');
const { buildIntegratedLedger, getOpeningBalances } = require('../utils/accountingLedger');
const { requireText, optionalText, parseNumber, parseDateOrToday, PAYMENT_MODES, round2 } = require('../utils/validators');

const router = express.Router();
router.use(requireAuth);

const VOUCHER_TYPES = ['PAYMENT', 'RECEIPT', 'CONTRA', 'JOURNAL'];

// GET /api/accounting/overview - Dedicated Accounting Dashboard (Tally-style P&L + Cash/Bank + Charts)
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const pool = getPool();

    const ledger = await buildIntegratedLedger(req, { from, to });
    const { vouchers, openingCash, openingBank, closingCash, closingBank, scope } = ledger;

    let totalPayIn = 0;
    let totalPayOut = 0;
    let cashPayIn = 0;
    let cashPayOut = 0;
    let bankPayIn = 0;
    let bankPayOut = 0;
    let salesRevenue = 0;
    let creditSales = 0;
    let cogs = 0;
    let freightExpenses = 0;
    let operatingExpenses = 0;
    let vendorWriteOffIncome = 0;
    let otherIncome = 0;
    let purchasesTotal = 0;

    const byDate = new Map();
    const byExpenseCategory = new Map();
    const byVoucherType = new Map();

    for (const v of vouchers) {
      totalPayIn += v.pay_in;
      totalPayOut += v.pay_out;
      if (v.cash_delta > 0) cashPayIn += v.cash_delta;
      if (v.cash_delta < 0) cashPayOut += Math.abs(v.cash_delta);
      if (v.bank_delta > 0) bankPayIn += v.bank_delta;
      if (v.bank_delta < 0) bankPayOut += Math.abs(v.bank_delta);

      if (v.source_type === 'SALE') {
        salesRevenue += v.revenue_amt;
        creditSales += v.credit_sales_amt;
        cogs += v.cogs_amt;
      } else if (v.source_type === 'FREIGHT') {
        freightExpenses += v.expense_amt;
      } else if (v.source_type === 'PURCHASE') {
        purchasesTotal += v.total_amount;
      } else if (v.source_type === 'VENDOR_PAYMENT') {
        vendorWriteOffIncome += v.discount_received_amt;
      } else if (v.source_type === 'STAFF_PAYMENT') {
        if (v.expense_amt > 0) {
          operatingExpenses += v.expense_amt;
          byExpenseCategory.set('Staff Wages & Payouts', (byExpenseCategory.get('Staff Wages & Payouts') || 0) + v.expense_amt);
        }
      } else if (v.source_type === 'MANUAL') {
        if (v.voucher_type === 'PAYMENT') {
          operatingExpenses += v.expense_amt;
          byExpenseCategory.set(v.category, (byExpenseCategory.get(v.category) || 0) + v.expense_amt);
        } else if (v.voucher_type === 'RECEIPT') {
          otherIncome += v.discount_received_amt;
        }
      }

      if (v.source_type === 'FREIGHT' && v.expense_amt > 0) {
        byExpenseCategory.set('Transport / Delivery', (byExpenseCategory.get('Transport / Delivery') || 0) + v.expense_amt);
      }

      // Daily cash flow series
      if (!byDate.has(v.date)) {
        byDate.set(v.date, { date: v.date, pay_in: 0, pay_out: 0, net: 0 });
      }
      const d = byDate.get(v.date);
      d.pay_in = round2(d.pay_in + v.pay_in);
      d.pay_out = round2(d.pay_out + v.pay_out);
      d.net = round2(d.pay_in - d.pay_out);

      byVoucherType.set(v.voucher_type, (byVoucherType.get(v.voucher_type) || 0) + 1);
    }

    // Current Receivables & Payables (Balance Sheet Snapshot — always lifetime active balance!)
    const [[salesAll]] = await pool.query(
      `SELECT COALESCE(SUM(final_amount), 0) AS billed, COALESCE(SUM(paid_amount), 0) AS upfront
       FROM sales WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED'`,
      scope.params
    );
    const [[custSettAll]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS settled FROM customer_payments WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );
    const [[poAll]] = await pool.query(
      `SELECT COALESCE(SUM(total_amount), 0) AS total FROM purchase_orders WHERE ${scope.clause} AND is_deleted = 0 AND status = 'RECEIVED'`,
      scope.params
    );
    const [[vendPayAll]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS paid, COALESCE(SUM(write_off_amount), 0) AS wo
       FROM vendor_payments WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );
    const [[frtAll]] = await pool.query(
      `SELECT COALESCE(SUM(transport_cost), 0) AS total, COALESCE(SUM(transport_paid_amount), 0) AS paid
       FROM sales WHERE ${scope.clause} AND is_deleted = 0 AND status = 'COMPLETED' AND transport_vehicle_id IS NOT NULL`,
      scope.params
    );
    const [[vehPayAll]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS paid FROM vehicle_payments WHERE ${scope.clause} AND is_deleted = 0`,
      scope.params
    );

    const stockQuery = scope.isAllTenants
      ? `SELECT COALESCE(SUM(ps.stock_qty * p.purchase_price), 0) AS val
         FROM product_stocks ps JOIN products p ON p.id = ps.product_id WHERE p.is_deleted = 0`
      : `SELECT COALESCE(SUM(ps.stock_qty * p.purchase_price), 0) AS val
         FROM product_stocks ps JOIN products p ON p.id = ps.product_id WHERE p.is_deleted = 0 AND ps.tenant_id = ?`;
    const [[invVal]] = await pool.query(stockQuery, scope.isAllTenants ? [] : [scope.tenantId]);

    const receivables = Math.max(0, round2(Number(salesAll.billed) - Number(salesAll.upfront) - Number(custSettAll.settled)));
    const vendorPayable = Math.max(0, round2(Number(poAll.total) - Number(vendPayAll.paid) - Number(vendPayAll.wo)));
    const vehiclePayable = Math.max(0, round2(Number(frtAll.total) - Number(frtAll.paid) - Number(vehPayAll.paid)));

    const grossProfit = round2(salesRevenue - cogs);
    const netProfit = round2(grossProfit - freightExpenses - operatingExpenses + vendorWriteOffIncome + otherIncome);

    res.json({
      period: { from: from || null, to: to || null },
      cashAndBank: {
        opening_cash: openingCash,
        opening_bank: openingBank,
        cash_pay_in: round2(cashPayIn),
        cash_pay_out: round2(cashPayOut),
        closing_cash: closingCash,
        bank_pay_in: round2(bankPayIn),
        bank_pay_out: round2(bankPayOut),
        closing_bank: closingBank,
        total_pay_in: round2(totalPayIn),
        total_pay_out: round2(totalPayOut),
        net_cash_flow: round2(totalPayIn - totalPayOut),
        total_liquid_funds: round2(closingCash + closingBank),
      },
      pnl: {
        sales_revenue: round2(salesRevenue),
        credit_sales: round2(creditSales),
        cogs: round2(cogs),
        gross_profit: grossProfit,
        freight_expenses: round2(freightExpenses),
        operating_expenses: round2(operatingExpenses),
        vendor_discounts: round2(vendorWriteOffIncome),
        other_income: round2(otherIncome),
        purchases_total: round2(purchasesTotal),
        net_profit: netProfit,
      },
      balanceSheet: {
        cash_in_hand: closingCash,
        bank_balance: closingBank,
        receivables,
        inventory_value: round2(invVal?.val || 0),
        vendor_payable: vendorPayable,
        vehicle_payable: vehiclePayable,
        total_payables: round2(vendorPayable + vehiclePayable),
      },
      dailyCashFlow: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
      expenseBreakdown: [...byExpenseCategory.entries()]
        .map(([name, value]) => ({ name, value: round2(value) }))
        .sort((a, b) => b.value - a.value),
      voucherCounts: [...byVoucherType.entries()].map(([type, count]) => ({ type, count })),
      totalVouchers: vouchers.length,
    });
  })
);

// GET /api/accounting/daybook - Unified integrated Day Book (Pay-In & Pay-Out from ALL modules)
router.get(
  '/daybook',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const voucherType = String(req.query.voucherType || '').toUpperCase();
    const paymentMode = String(req.query.paymentMode || '').toUpperCase();
    const sourceType = String(req.query.source || '').toUpperCase();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const ledger = await buildIntegratedLedger(req, { from, to });
    let entries = ledger.vouchers;

    if (voucherType) entries = entries.filter((v) => v.voucher_type === voucherType);
    if (paymentMode) entries = entries.filter((v) => v.payment_mode === paymentMode);
    if (sourceType) entries = entries.filter((v) => v.source_type === sourceType);
    if (search) {
      entries = entries.filter((v) =>
        [v.voucher_no, v.party_name, v.narration, v.category, v.yard_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search)
      );
    }

    const totalPayIn = round2(entries.reduce((s, v) => s + v.pay_in, 0));
    const totalPayOut = round2(entries.reduce((s, v) => s + v.pay_out, 0));

    res.json({
      summary: {
        opening_cash: ledger.openingCash,
        opening_bank: ledger.openingBank,
        total_pay_in: totalPayIn,
        total_pay_out: totalPayOut,
        closing_cash: ledger.closingCash,
        closing_bank: ledger.closingBank,
        count: entries.length,
      },
      // Newest first for screen readability (running balances already computed chronologically!)
      entries: [...entries].reverse(),
    });
  })
);

// GET /api/accounting/journal - Double-Entry Journal Register + Trial Balance verification
router.get(
  '/journal',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const voucherType = String(req.query.voucherType || '').toUpperCase();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const ledger = await buildIntegratedLedger(req, { from, to });
    let entries = ledger.vouchers;

    if (voucherType) entries = entries.filter((v) => v.voucher_type === voucherType);
    if (search) {
      entries = entries.filter((v) => {
        const lineText = v.journal_lines.map((l) => l.account).join(' ');
        return [v.voucher_no, v.party_name, v.narration, lineText].filter(Boolean).join(' ').toLowerCase().includes(search);
      });
    }

    let totalDr = 0;
    let totalCr = 0;
    for (const v of entries) {
      for (const line of v.journal_lines) {
        if (line.side === 'Dr') totalDr += Number(line.amount);
        else totalCr += Number(line.amount);
      }
    }
    totalDr = round2(totalDr);
    totalCr = round2(totalCr);

    res.json({
      trialBalance: {
        total_debit: totalDr,
        total_credit: totalCr,
        is_balanced: Math.abs(totalDr - totalCr) < 0.02,
      },
      entries: [...entries].reverse(),
    });
  })
);

// GET /api/accounting/petty-cash - Dedicated Cash-in-Hand (Petty Cash) Drawer Book
router.get(
  '/petty-cash',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';
    const ledger = await buildIntegratedLedger(req, { from, to });

    const cashEntries = ledger.vouchers.filter((v) => v.cash_delta !== 0);
    const cashIn = round2(cashEntries.filter((v) => v.cash_delta > 0).reduce((s, v) => s + v.cash_delta, 0));
    const cashOut = round2(cashEntries.filter((v) => v.cash_delta < 0).reduce((s, v) => s + Math.abs(v.cash_delta), 0));

    res.json({
      summary: {
        opening_cash: ledger.openingCash,
        cash_in: cashIn,
        cash_out: cashOut,
        closing_cash: ledger.closingCash,
        count: cashEntries.length,
      },
      entries: [...cashEntries].reverse(),
    });
  })
);

// GET /api/accounting/opening-balance
router.get(
  '/opening-balance',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'tenant_id');
    const balances = await getOpeningBalances(pool, scope);
    res.json(balances);
  })
);

// PUT /api/accounting/opening-balance
router.put(
  '/opening-balance',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const tenantId = getWriteTenantId(req);
    const openingCash = round2(parseNumber(req.body.opening_cash_balance, 'Opening Cash Balance', { fallback: 0 }));
    const openingBank = round2(parseNumber(req.body.opening_bank_balance, 'Opening Bank Balance', { fallback: 0 }));

    await pool.query(
      `INSERT INTO accounting_settings (tenant_id, opening_cash_balance, opening_bank_balance, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE opening_cash_balance = VALUES(opening_cash_balance),
                               opening_bank_balance = VALUES(opening_bank_balance),
                               updated_by = VALUES(updated_by)`,
      [tenantId, openingCash, openingBank, req.user.id]
    );

    res.json({ cash: openingCash, bank: openingBank, message: 'Opening balances updated.' });
  })
);

async function computeYardDaySummary(req, today) {
  const pool = getPool();
  const ledger = await buildIntegratedLedger(req, { from: today, to: today });

  const [existingRows] = await pool.query(
    `SELECT * FROM daily_cash_checks WHERE tenant_id = ? AND check_date = ? LIMIT 1`,
    [req.user.id, today]
  );
  const existing = existingRows[0] || null;

  let totalSales = 0, cashSales = 0, bankSales = 0, creditSales = 0;
  let settlementsCash = 0, settlementsBank = 0;
  let vendorPaidCash = 0, vendorPaidBank = 0;
  let vehiclePaidCash = 0, vehiclePaidBank = 0;
  let staffPaidCash = 0, staffPaidBank = 0;
  let transportCost = 0, transportPaid = 0, transportDue = 0;
  let expensesCash = 0, expensesBank = 0;
  let otherIncomeCash = 0, otherIncomeBank = 0;
  let cashIn = 0, cashOut = 0;
  let totalDebit = 0, totalCredit = 0;

  for (const v of ledger.vouchers) {
    if (v.cash_delta > 0) cashIn += v.cash_delta;
    if (v.cash_delta < 0) cashOut += Math.abs(v.cash_delta);
    totalCredit += v.pay_in;
    totalDebit += v.pay_out;

    if (v.source_type === 'SALE') {
      totalSales += v.revenue_amt;
      creditSales += v.credit_sales_amt;
      if (v.cash_delta > 0) cashSales += v.cash_delta;
      if (v.bank_delta > 0) bankSales += v.bank_delta;
    } else if (v.source_type === 'CUSTOMER_PAYMENT') {
      if (v.cash_delta > 0) settlementsCash += v.cash_delta;
      if (v.bank_delta > 0) settlementsBank += v.bank_delta;
    } else if (v.source_type === 'VENDOR_PAYMENT') {
      if (v.cash_delta < 0) vendorPaidCash += Math.abs(v.cash_delta);
      if (v.bank_delta < 0) vendorPaidBank += Math.abs(v.bank_delta);
    } else if (v.source_type === 'VEHICLE_PAYMENT') {
      if (v.cash_delta < 0) vehiclePaidCash += Math.abs(v.cash_delta);
      if (v.bank_delta < 0) vehiclePaidBank += Math.abs(v.bank_delta);
    } else if (v.source_type === 'STAFF_PAYMENT') {
      if (v.cash_delta < 0) staffPaidCash += Math.abs(v.cash_delta);
      if (v.bank_delta < 0) staffPaidBank += Math.abs(v.bank_delta);
    } else if (v.source_type === 'FREIGHT') {
      transportCost += v.expense_amt;
      transportPaid += v.pay_out;
      transportDue += Math.max(0, v.expense_amt - v.pay_out);
    } else if (v.source_type === 'MANUAL') {
      if (v.voucher_type === 'PAYMENT') {
        if (v.cash_delta < 0) expensesCash += Math.abs(v.cash_delta);
        if (v.bank_delta < 0) expensesBank += Math.abs(v.bank_delta);
      } else if (v.voucher_type === 'RECEIPT') {
        if (v.cash_delta > 0) otherIncomeCash += v.cash_delta;
        if (v.bank_delta > 0) otherIncomeBank += v.bank_delta;
      }
    }
  }

  // Expected closing cash starts from today's counted opening cash (if marked), otherwise ledger opening cash
  const openingBase = existing ? Number(existing.counted_cash) : ledger.openingCash;
  const expectedClosingCash = round2(openingBase + cashIn - cashOut);

  return {
    existing,
    expectedOpeningCash: ledger.openingCash,
    daySummary: {
      opening_cash: round2(openingBase),
      total_sales: round2(totalSales),
      cash_sales: round2(cashSales),
      bank_sales: round2(bankSales),
      credit_sales: round2(creditSales),
      settlements_cash: round2(settlementsCash),
      settlements_bank: round2(settlementsBank),
      vendor_paid_cash: round2(vendorPaidCash),
      vendor_paid_bank: round2(vendorPaidBank),
      vehicle_paid_cash: round2(vehiclePaidCash),
      vehicle_paid_bank: round2(vehiclePaidBank),
      staff_paid_cash: round2(staffPaidCash),
      staff_paid_bank: round2(staffPaidBank),
      transport_cost: round2(transportCost),
      transport_paid: round2(transportPaid),
      transport_due: round2(transportDue),
      expenses_cash: round2(expensesCash),
      expenses_bank: round2(expensesBank),
      other_income_cash: round2(otherIncomeCash),
      other_income_bank: round2(otherIncomeBank),
      total_cash_in: round2(cashIn),
      total_cash_out: round2(cashOut),
      total_money_in: round2(totalCredit),
      total_money_out: round2(totalDebit),
      expected_closing_cash: expectedClosingCash,
    },
  };
}

// GET /api/accounting/daily-cash-check/status - Opening status + live end-of-day Cash Drawer summary
router.get(
  '/daily-cash-check/status',
  asyncHandler(async (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    if (req.user.is_super_admin) {
      return res.json({ required: false, is_closed: false, date: today, expected_cash: 0, existingCheck: null, daySummary: null });
    }

    const { existing, expectedOpeningCash, daySummary } = await computeYardDaySummary(req, today);
    return res.json({
      required: !existing,
      is_closed: Boolean(existing?.is_closed),
      date: today,
      expected_cash: expectedOpeningCash,
      existingCheck: existing,
      daySummary,
    });
  })
);

// POST /api/accounting/daily-cash-check - Save/edit yard's morning opening cash count
router.post(
  '/daily-cash-check',
  asyncHandler(async (req, res) => {
    if (req.user.is_super_admin) {
      throw new HttpError(400, 'Cash drawer check is only for yard accounts.');
    }
    const today = new Date().toISOString().slice(0, 10);
    const countedCash = round2(parseNumber(req.body.counted_cash, 'Counted cash in drawer', { min: 0 }));
    const notes = optionalText(req.body.notes, 500);

    const ledger = await buildIntegratedLedger(req, { from: today, to: today });
    const expectedCash = round2(ledger.openingCash);
    const difference = round2(countedCash - expectedCash);

    const pool = getPool();
    await pool.query(
      `INSERT INTO daily_cash_checks (tenant_id, check_date, expected_cash, counted_cash, difference, notes, checked_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE expected_cash = VALUES(expected_cash),
                               counted_cash = VALUES(counted_cash),
                               difference = VALUES(difference),
                               notes = VALUES(notes),
                               checked_by = VALUES(checked_by)`,
      [req.user.id, today, expectedCash, countedCash, difference, notes, req.user.id]
    );

    const [rows] = await pool.query(
      `SELECT * FROM daily_cash_checks WHERE tenant_id = ? AND check_date = ? LIMIT 1`,
      [req.user.id, today]
    );
    res.status(201).json({ check: rows[0] });
  })
);

// POST /api/accounting/daily-cash-check/close - Save/edit end-of-day closing cash count
router.post(
  '/daily-cash-check/close',
  asyncHandler(async (req, res) => {
    if (req.user.is_super_admin) {
      throw new HttpError(400, 'Cash drawer closing is only for yard accounts.');
    }
    const today = new Date().toISOString().slice(0, 10);
    const countedCash = round2(parseNumber(req.body.counted_cash, 'Closing counted cash', { min: 0 }));
    const notes = optionalText(req.body.notes, 500);

    const { existing, expectedOpeningCash, daySummary } = await computeYardDaySummary(req, today);
    const expectedClosing = daySummary.expected_closing_cash;
    const difference = round2(countedCash - expectedClosing);

    const pool = getPool();
    if (!existing) {
      // Auto-record opening cash from ledger if closing directly so row always exists cleanly
      await pool.query(
        `INSERT INTO daily_cash_checks
         (tenant_id, check_date, expected_cash, counted_cash, difference, notes, checked_by,
          is_closed, closing_expected_cash, closing_counted_cash, closing_difference, closing_notes, closed_by, closed_at)
         VALUES (?, ?, ?, ?, 0, 'Auto-filled on day close', ?, 1, ?, ?, ?, ?, ?, NOW())`,
        [req.user.id, today, expectedOpeningCash, expectedOpeningCash, req.user.id, expectedClosing, countedCash, difference, notes, req.user.id]
      );
    } else {
      await pool.query(
        `UPDATE daily_cash_checks
         SET is_closed = 1,
             closing_expected_cash = ?,
             closing_counted_cash = ?,
             closing_difference = ?,
             closing_notes = ?,
             closed_by = ?,
             closed_at = NOW()
         WHERE id = ?`,
        [expectedClosing, countedCash, difference, notes, req.user.id, existing.id]
      );
    }

    const [rows] = await pool.query(
      `SELECT * FROM daily_cash_checks WHERE tenant_id = ? AND check_date = ? LIMIT 1`,
      [req.user.id, today]
    );
    res.json({ check: rows[0], daySummary });
  })
);

// GET /api/accounting/daily-cash-check/history - Audit history of morning cash checks
router.get(
  '/daily-cash-check/history',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'dcc.tenant_id');
    const [rows] = await pool.query(
      `SELECT dcc.*, u.business_name AS yard_name, cb.business_name AS checked_by_name
       FROM daily_cash_checks dcc
       JOIN users u ON u.id = dcc.tenant_id
       LEFT JOIN users cb ON cb.id = dcc.checked_by
       WHERE ${scope.clause}
       ORDER BY dcc.check_date DESC, dcc.id DESC
       LIMIT 30`,
      scope.params
    );
    res.json({ checks: rows });
  })
);

// GET /api/accounting - Manual daybook entries list
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const scope = getReadTenantScope(req, 'ae.tenant_id');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const entryType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : '';
    const voucherType = typeof req.query.voucherType === 'string' ? req.query.voucherType.trim().toUpperCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const fromDate = typeof req.query.from === 'string' && req.query.from ? req.query.from.slice(0, 10) : '';
    const toDate = typeof req.query.to === 'string' && req.query.to ? req.query.to.slice(0, 10) : '';

    const where = [scope.clause, 'ae.is_deleted = 0'];
    const params = [...scope.params];

    if (search) {
      where.push(`(ae.title LIKE ? OR ae.category LIKE ? OR ae.other_category_details LIKE ? OR ae.party_name LIKE ? OR ae.notes LIKE ?)`);
      const like = `%${search}%`;
      params.push(like, like, like, like, like);
    }
    if (['DEBIT', 'CREDIT'].includes(entryType)) {
      where.push(`ae.entry_type = ?`);
      params.push(entryType);
    }
    if (VOUCHER_TYPES.includes(voucherType)) {
      where.push(`ae.voucher_type = ?`);
      params.push(voucherType);
    }
    if (category) {
      where.push(`ae.category = ?`);
      params.push(category);
    }
    if (fromDate) {
      where.push(`ae.entry_date >= ?`);
      params.push(fromDate);
    }
    if (toDate) {
      where.push(`ae.entry_date <= ?`);
      params.push(toDate);
    }

    const whereSql = where.join(' AND ');

    const [entries] = await pool.query(
      `SELECT ae.*, u.business_name AS tenant_name
       FROM accounting_entries ae
       JOIN users u ON u.id = ae.tenant_id
       WHERE ${whereSql}
       ORDER BY ae.entry_date DESC, ae.id DESC`,
      params
    );

    const [[totals]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN ae.voucher_type = 'PAYMENT' THEN ae.amount ELSE 0 END), 0) AS total_debit,
         COALESCE(SUM(CASE WHEN ae.voucher_type = 'RECEIPT' THEN ae.amount ELSE 0 END), 0) AS total_credit
       FROM accounting_entries ae
       WHERE ${whereSql}`,
      params
    );

    const totalDebit = Number(totals.total_debit);
    const totalCredit = Number(totals.total_credit);

    res.json({
      entries,
      summary: {
        total_debit: round2(totalDebit),
        total_credit: round2(totalCredit),
        net_balance: round2(totalCredit - totalDebit),
      },
    });
  })
);

// POST /api/accounting - Create manual voucher (PAYMENT, RECEIPT, CONTRA, JOURNAL)
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tenantId = getWriteTenantId(req);
    const entryDate = parseDateOrToday(req.body.entry_date);
    const voucherType = VOUCHER_TYPES.includes(String(req.body.voucher_type || '').toUpperCase())
      ? String(req.body.voucher_type).toUpperCase()
      : String(req.body.entry_type || 'DEBIT').toUpperCase() === 'CREDIT'
      ? 'RECEIPT'
      : 'PAYMENT';
    const entryType = voucherType === 'RECEIPT' ? 'CREDIT' : 'DEBIT';

    const category =
      voucherType === 'CONTRA'
        ? 'Contra Transfer'
        : requireText(req.body.category, 'Category', 120);
    const otherCategoryDetails =
      category === 'Other' ? requireText(req.body.other_category_details, 'Other category details', 200) : null;
    const title = requireText(req.body.title, 'Description / Narration', 200);
    const amount = round2(parseNumber(req.body.amount, 'Amount', { min: 0.01 }));
    const paymentMode = String(req.body.payment_mode || 'CASH').toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const toPaymentMode =
      voucherType === 'CONTRA'
        ? String(req.body.to_payment_mode || (paymentMode === 'CASH' ? 'BANK_TRANSFER' : 'CASH')).toUpperCase()
        : null;
    if (voucherType === 'CONTRA' && (!PAYMENT_MODES.includes(toPaymentMode) || toPaymentMode === paymentMode)) {
      throw new HttpError(400, 'For Contra transfers, From and To accounts must be different.');
    }

    const isPettyCash = req.body.is_petty_cash !== undefined ? (req.body.is_petty_cash ? 1 : 0) : paymentMode === 'CASH' ? 1 : 0;
    const partyName = optionalText(req.body.party_name, 180);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    const pool = getPool();
    const [result] = await pool.query(
      `INSERT INTO accounting_entries
       (tenant_id, entry_date, entry_type, voucher_type, category, other_category_details, title, amount,
        payment_mode, to_payment_mode, is_petty_cash, party_name, reference_no, notes, created_by, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        tenantId, entryDate, entryType, voucherType, category, otherCategoryDetails, title, amount,
        paymentMode, toPaymentMode, isPettyCash, partyName, referenceNo, notes, req.user.id,
      ]
    );

    const [rows] = await pool.query(`SELECT * FROM accounting_entries WHERE id = ?`, [result.insertId]);
    res.status(201).json({ entry: rows[0] });
  })
);

// PUT /api/accounting/:id
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const entryId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();

    const [existing] = await pool.query(
      `SELECT * FROM accounting_entries WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [entryId, ...guard.params]
    );
    if (!existing.length) throw new HttpError(404, 'Accounting entry not found.');

    const entryDate = parseDateOrToday(req.body.entry_date ?? existing[0].entry_date);
    const voucherType = VOUCHER_TYPES.includes(String(req.body.voucher_type || '').toUpperCase())
      ? String(req.body.voucher_type).toUpperCase()
      : existing[0].voucher_type || (String(req.body.entry_type || existing[0].entry_type).toUpperCase() === 'CREDIT' ? 'RECEIPT' : 'PAYMENT');
    const entryType = voucherType === 'RECEIPT' ? 'CREDIT' : 'DEBIT';

    const category =
      voucherType === 'CONTRA'
        ? 'Contra Transfer'
        : requireText(req.body.category, 'Category', 120);
    const otherCategoryDetails =
      category === 'Other' ? requireText(req.body.other_category_details, 'Other category details', 200) : null;
    const title = requireText(req.body.title, 'Description / Narration', 200);
    const amount = round2(parseNumber(req.body.amount, 'Amount', { min: 0.01 }));
    const paymentMode = String(req.body.payment_mode || existing[0].payment_mode).toUpperCase();
    if (!PAYMENT_MODES.includes(paymentMode)) {
      throw new HttpError(400, 'Invalid payment mode.');
    }
    const toPaymentMode =
      voucherType === 'CONTRA'
        ? String(req.body.to_payment_mode || existing[0].to_payment_mode || (paymentMode === 'CASH' ? 'BANK_TRANSFER' : 'CASH')).toUpperCase()
        : null;
    if (voucherType === 'CONTRA' && (!PAYMENT_MODES.includes(toPaymentMode) || toPaymentMode === paymentMode)) {
      throw new HttpError(400, 'For Contra transfers, From and To accounts must be different.');
    }

    const isPettyCash = req.body.is_petty_cash !== undefined ? (req.body.is_petty_cash ? 1 : 0) : paymentMode === 'CASH' ? 1 : 0;
    const partyName = optionalText(req.body.party_name, 180);
    const referenceNo = optionalText(req.body.reference_no, 120);
    const notes = optionalText(req.body.notes, 1000);

    await pool.query(
      `UPDATE accounting_entries
       SET entry_date = ?, entry_type = ?, voucher_type = ?, category = ?, other_category_details = ?, title = ?, amount = ?,
           payment_mode = ?, to_payment_mode = ?, is_petty_cash = ?, party_name = ?, reference_no = ?, notes = ?
       WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [
        entryDate, entryType, voucherType, category, otherCategoryDetails, title, amount,
        paymentMode, toPaymentMode, isPettyCash, partyName, referenceNo, notes, entryId, ...guard.params,
      ]
    );

    const [rows] = await pool.query(`SELECT * FROM accounting_entries WHERE id = ?`, [entryId]);
    res.json({ entry: rows[0] });
  })
);

// DELETE /api/accounting/:id (Soft delete)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const entryId = Number(req.params.id);
    const guard = getRecordTenantGuard(req, 'tenant_id');
    const pool = getPool();
    const [result] = await pool.query(
      `UPDATE accounting_entries SET is_deleted = 1, deleted_at = NOW(), deleted_by = ?
       WHERE id = ? AND is_deleted = 0 AND ${guard.clause}`,
      [req.user.id, entryId, ...guard.params]
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'Accounting entry not found.');
    res.json({ message: 'Accounting entry deleted.' });
  })
);

module.exports = router;
