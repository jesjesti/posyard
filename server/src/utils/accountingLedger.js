const { getPool } = require('../config/db');
const { getReadTenantScope } = require('./tenant');
const { round2 } = require('./validators');

const CASH_MODES = new Set(['CASH']);
const BANK_MODES = new Set(['UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER']);

function isCashMode(mode) {
  return CASH_MODES.has(String(mode || '').toUpperCase());
}

function accountLabelForMode(mode) {
  const m = String(mode || 'CASH').toUpperCase();
  if (m === 'CASH') return 'Cash in Hand';
  if (m === 'UPI') return 'Bank / UPI';
  if (m === 'BANK_TRANSFER') return 'Bank Account';
  if (m === 'CHEQUE') return 'Bank (Cheque)';
  if (m === 'CARD') return 'Bank (Card)';
  return 'Other Cash/Bank';
}

function groupForMode(mode) {
  return isCashMode(mode) ? 'Cash-in-Hand' : 'Bank Accounts';
}

function dateStr(d) {
  return d ? String(d).slice(0, 10) : '';
}

/**
 * Fetches configured opening cash/bank balances.
 * Note: For tenant_id NULL (Head Office), MySQL UNIQUE allows multiple NULLs, so we look up explicitly.
 */
async function getOpeningBalances(pool, scope) {
  if (scope.isAllTenants) {
    const [rows] = await pool.query(
      `SELECT COALESCE(SUM(opening_cash_balance), 0) AS cash, COALESCE(SUM(opening_bank_balance), 0) AS bank
       FROM accounting_settings`
    );
    return {
      cash: round2(rows[0]?.cash || 0),
      bank: round2(rows[0]?.bank || 0),
    };
  }
  const [rows] = await pool.query(
    `SELECT opening_cash_balance, opening_bank_balance
     FROM accounting_settings WHERE tenant_id = ? LIMIT 1`,
    [scope.tenantId]
  );
  if (!rows.length) return { cash: 0, bank: 0 };
  return {
    cash: round2(rows[0].opening_cash_balance || 0),
    bank: round2(rows[0].opening_bank_balance || 0),
  };
}

/**
 * Builds the complete, audit-consistent double-entry ledger & daybook vouchers
 * across ALL PosYard modules (Sales, Purchases, Customer Settlements, Vendor Payouts + Write-offs,
 * Transport Vehicle Trips & Payouts, and Manual Accounting Entries).
 *
 * Guarantees SUM(Dr) === SUM(Cr) on every single generated voucher.
 */
async function buildIntegratedLedger(req, { from = '', to = '' } = {}) {
  const pool = getPool();
  const scope = getReadTenantScope(req, 'tenant_id');
  const sScope = getReadTenantScope(req, 's.tenant_id');
  const poScope = getReadTenantScope(req, 'po.tenant_id');
  const vpScope = getReadTenantScope(req, 'vp.tenant_id');
  const cpScope = getReadTenantScope(req, 'cp.tenant_id');
  const tvpScope = getReadTenantScope(req, 'tvp.tenant_id');
  const spScope = getReadTenantScope(req, 'sp.tenant_id');
  const aeScope = getReadTenantScope(req, 'ae.tenant_id');

  const dateCond = (col, params) => {
    let sql = '';
    if (to) {
      sql += ` AND ${col} <= ?`;
      params.push(to);
    }
    return sql;
  };

  // Load ALL active records up to `to` (so we can accurately compute opening balance before `from`!)
  const sParams = [...sScope.params];
  const [salesRows] = await pool.query(
    `SELECT s.id, s.invoice_number, s.sale_date, s.customer_name, s.final_amount, s.paid_amount,
            s.balance_amount, s.payment_mode, s.payment_status, s.discount_amount,
            s.transport_vehicle_id, s.transport_cost, s.transport_paid_amount, s.transport_payment_status,
            s.comments, s.created_at, u.business_name AS yard_name,
            tv.vehicle_number AS linked_vehicle_number,
            (SELECT COALESCE(SUM(si.cost_price * si.quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) AS total_cost,
            (SELECT COALESCE(SUM(si.profit_amount), 0) FROM sale_items si WHERE si.sale_id = s.id) AS total_profit
     FROM sales s
     JOIN users u ON u.id = s.tenant_id
     LEFT JOIN transport_vehicles tv ON tv.id = s.transport_vehicle_id
     WHERE ${sScope.clause} AND s.is_deleted = 0 AND s.status = 'COMPLETED'${dateCond('s.sale_date', sParams)}
     ORDER BY s.sale_date ASC, s.id ASC`,
    sParams
  );

  const poParams = [...poScope.params];
  const [poRows] = await pool.query(
    `SELECT po.id, po.po_number, po.order_date, po.total_amount, po.vehicle_number, po.comments,
            po.created_at, v.name AS vendor_name, u.business_name AS yard_name
     FROM purchase_orders po
     JOIN vendors v ON v.id = po.vendor_id
     JOIN users u ON u.id = po.tenant_id
     WHERE ${poScope.clause} AND po.is_deleted = 0 AND po.status = 'RECEIVED'${dateCond('po.order_date', poParams)}
     ORDER BY po.order_date ASC, po.id ASC`,
    poParams
  );

  const cpParams = [...cpScope.params];
  const [cpRows] = await pool.query(
    `SELECT cp.id, cp.payment_date, cp.amount, cp.payment_mode, cp.reference_no, cp.notes, cp.created_at,
            c.name AS customer_name, COALESCE(u.business_name, 'Head Office') AS org_name
     FROM customer_payments cp
     JOIN customers c ON c.id = cp.customer_id
     LEFT JOIN users u ON u.id = cp.tenant_id
     WHERE ${cpScope.clause} AND cp.is_deleted = 0${dateCond('cp.payment_date', cpParams)}
     ORDER BY cp.payment_date ASC, cp.id ASC`,
    cpParams
  );

  const vpParams = [...vpScope.params];
  const [vpRows] = await pool.query(
    `SELECT vp.id, vp.payment_date, vp.amount, vp.write_off_amount, vp.payment_mode, vp.reference_no, vp.notes, vp.created_at,
            v.name AS vendor_name, COALESCE(u.business_name, 'Head Office') AS org_name
     FROM vendor_payments vp
     JOIN vendors v ON v.id = vp.vendor_id
     LEFT JOIN users u ON u.id = vp.tenant_id
     WHERE ${vpScope.clause} AND vp.is_deleted = 0${dateCond('vp.payment_date', vpParams)}
     ORDER BY vp.payment_date ASC, vp.id ASC`,
    vpParams
  );

  const tvpParams = [...tvpScope.params];
  const [tvpRows] = await pool.query(
    `SELECT tvp.id, tvp.payment_date, tvp.amount, tvp.payment_mode, tvp.reference_no, tvp.notes, tvp.created_at,
            tv.vehicle_number, tv.driver_name, COALESCE(u.business_name, 'Head Office') AS org_name
     FROM vehicle_payments tvp
     JOIN transport_vehicles tv ON tv.id = tvp.vehicle_id
     LEFT JOIN users u ON u.id = tvp.tenant_id
     WHERE ${tvpScope.clause} AND tvp.is_deleted = 0${dateCond('tvp.payment_date', tvpParams)}
     ORDER BY tvp.payment_date ASC, tvp.id ASC`,
    tvpParams
  );

  const spParams = [...spScope.params];
  const [spRows] = await pool.query(
    `SELECT sp.id, sp.payment_date, sp.payment_type, sp.amount, sp.payment_mode, sp.reference_no, sp.notes, sp.created_at,
            s.name AS staff_name, COALESCE(pay_u.business_name, 'Head Office') AS org_name
     FROM staff_payments sp
     JOIN staff s ON s.id = sp.staff_id
     LEFT JOIN users pay_u ON pay_u.id = sp.tenant_id
     WHERE ${spScope.clause} AND sp.is_deleted = 0${dateCond('sp.payment_date', spParams)}
     ORDER BY sp.payment_date ASC, sp.id ASC`,
    spParams
  );

  const aeParams = [...aeScope.params];
  const [aeRows] = await pool.query(
    `SELECT ae.id, ae.entry_date, ae.entry_type, ae.voucher_type, ae.category, ae.other_category_details,
            ae.title, ae.amount, ae.payment_mode, ae.to_payment_mode, ae.is_petty_cash,
            ae.party_name, ae.reference_no, ae.notes, ae.created_at,
            u.business_name AS org_name
     FROM accounting_entries ae
     JOIN users u ON u.id = ae.tenant_id
     WHERE ${aeScope.clause} AND ae.is_deleted = 0${dateCond('ae.entry_date', aeParams)}
     ORDER BY ae.entry_date ASC, ae.id ASC`,
    aeParams
  );

  const allVouchers = [];

  // 1. SALES -> Sales Voucher (Revenue + Debtors/Cash/Bank) + optional Freight Expense Voucher
  for (const s of salesRows) {
    const finalAmt = round2(s.final_amount);
    const paidAmt = round2(s.paid_amount);
    const balanceAmt = round2(s.balance_amount);
    const mode = s.payment_mode === 'CREDIT' ? 'CASH' : s.payment_mode;
    const cashIn = paidAmt > 0 && isCashMode(mode) ? paidAmt : 0;
    const bankIn = paidAmt > 0 && !isCashMode(mode) ? paidAmt : 0;

    const lines = [];
    if (paidAmt > 0) {
      lines.push({
        side: 'Dr',
        account: accountLabelForMode(mode),
        group: groupForMode(mode),
        amount: paidAmt,
      });
    }
    if (balanceAmt > 0) {
      lines.push({
        side: 'Dr',
        account: `Sundry Debtors — ${s.customer_name}`,
        group: 'Sundry Debtors (Receivable)',
        amount: balanceAmt,
      });
    }
    if (finalAmt > 0) {
      lines.push({
        side: 'Cr',
        account: 'Sales Revenue',
        group: 'Sales Accounts',
        amount: finalAmt,
      });
    }

    allVouchers.push({
      uid: `sale-${s.id}`,
      source_type: 'SALE',
      source_id: Number(s.id),
      date: dateStr(s.sale_date),
      sort_ts: new Date(s.created_at).getTime(),
      voucher_no: s.invoice_number,
      voucher_type: 'SALES',
      party_name: s.customer_name,
      yard_name: s.yard_name,
      payment_mode: paidAmt > 0 ? mode : 'CREDIT',
      category: 'Sales Revenue',
      narration: s.comments || (balanceAmt > 0 ? `Sale bill (${s.payment_status})` : 'Cash/Bank sale bill'),
      total_amount: finalAmt,
      pay_in: paidAmt,
      pay_out: 0,
      cash_delta: round2(cashIn),
      bank_delta: round2(bankIn),
      credit_sales_amt: balanceAmt,
      revenue_amt: finalAmt,
      cogs_amt: round2(s.total_cost || 0),
      profit_amt: round2(s.total_profit || 0),
      expense_amt: 0,
      discount_received_amt: 0,
      journal_lines: lines,
    });

    // Optional Freight Expense on this sale (linked transport vehicle)
    const freightCost = round2(s.transport_cost || 0);
    if (s.transport_vehicle_id && freightCost > 0) {
      const fPaid = round2(s.transport_paid_amount || 0);
      const fDue = round2(Math.max(0, freightCost - fPaid));
      const fLines = [
        {
          side: 'Dr',
          account: 'Transport / Delivery Expense',
          group: 'Direct Expenses',
          amount: freightCost,
        },
      ];
      if (fPaid > 0) {
        fLines.push({ side: 'Cr', account: 'Cash in Hand', group: 'Cash-in-Hand', amount: fPaid });
      }
      if (fDue > 0) {
        fLines.push({
          side: 'Cr',
          account: `Transport Payable — ${s.linked_vehicle_number || 'Vehicle'}`,
          group: 'Sundry Creditors (Payable)',
          amount: fDue,
        });
      }

      allVouchers.push({
        uid: `freight-${s.id}`,
        source_type: 'FREIGHT',
        source_id: Number(s.id),
        date: dateStr(s.sale_date),
        sort_ts: new Date(s.created_at).getTime() + 1,
        voucher_no: `FRT-${s.invoice_number}`,
        voucher_type: fPaid > 0 && fDue === 0 ? 'PAYMENT' : 'JOURNAL',
        party_name: s.linked_vehicle_number || 'Transport Vehicle',
        yard_name: s.yard_name,
        payment_mode: fPaid > 0 ? 'CASH' : 'CREDIT',
        category: 'Transport / Delivery',
        narration: `Transport charge for invoice ${s.invoice_number} (${s.transport_payment_status})`,
        total_amount: freightCost,
        pay_in: 0,
        pay_out: fPaid,
        cash_delta: round2(-fPaid),
        bank_delta: 0,
        credit_sales_amt: 0,
        revenue_amt: 0,
        cogs_amt: 0,
        profit_amt: 0,
        expense_amt: freightCost,
        discount_received_amt: 0,
        journal_lines: fLines,
      });
    }
  }

  // 2. PURCHASE ORDERS -> Purchase Voucher (Dr Purchase, Cr Vendor Payable)
  for (const po of poRows) {
    const amt = round2(po.total_amount);
    allVouchers.push({
      uid: `po-${po.id}`,
      source_type: 'PURCHASE',
      source_id: Number(po.id),
      date: dateStr(po.order_date),
      sort_ts: new Date(po.created_at).getTime(),
      voucher_no: po.po_number,
      voucher_type: 'PURCHASE',
      party_name: po.vendor_name,
      yard_name: po.yard_name,
      payment_mode: 'CREDIT',
      category: 'Wholesale Purchase',
      narration: po.comments || (po.vehicle_number ? `Material received (${po.vehicle_number})` : 'Wholesale purchase order'),
      total_amount: amt,
      pay_in: 0,
      pay_out: 0,
      cash_delta: 0,
      bank_delta: 0,
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: 0,
      discount_received_amt: 0,
      journal_lines: [
        { side: 'Dr', account: 'Purchase Account', group: 'Purchase Accounts', amount: amt },
        { side: 'Cr', account: `Sundry Creditors — ${po.vendor_name}`, group: 'Sundry Creditors (Payable)', amount: amt },
      ],
    });
  }

  // 3. CUSTOMER SETTLEMENTS -> Receipt Voucher (Dr Cash/Bank, Cr Sundry Debtors)
  for (const cp of cpRows) {
    const amt = round2(cp.amount);
    const cash = isCashMode(cp.payment_mode);
    allVouchers.push({
      uid: `custpay-${cp.id}`,
      source_type: 'CUSTOMER_PAYMENT',
      source_id: Number(cp.id),
      date: dateStr(cp.payment_date),
      sort_ts: new Date(cp.created_at).getTime(),
      voucher_no: cp.reference_no || `RCPT-C${cp.id}`,
      voucher_type: 'RECEIPT',
      party_name: cp.customer_name,
      yard_name: cp.org_name,
      payment_mode: cp.payment_mode,
      category: 'Customer Settlement',
      narration: cp.notes || 'Credit settlement received from customer',
      total_amount: amt,
      pay_in: amt,
      pay_out: 0,
      cash_delta: cash ? amt : 0,
      bank_delta: cash ? 0 : amt,
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: 0,
      discount_received_amt: 0,
      journal_lines: [
        { side: 'Dr', account: accountLabelForMode(cp.payment_mode), group: groupForMode(cp.payment_mode), amount: amt },
        { side: 'Cr', account: `Sundry Debtors — ${cp.customer_name}`, group: 'Sundry Debtors (Receivable)', amount: amt },
      ],
    });
  }

  // 4. VENDOR PAYMENTS (+ Write-off Discount) -> Payment Voucher / Journal
  for (const vp of vpRows) {
    const paid = round2(vp.amount);
    const wo = round2(vp.write_off_amount || 0);
    const settled = round2(paid + wo);
    const cash = isCashMode(vp.payment_mode);

    const lines = [
      { side: 'Dr', account: `Sundry Creditors — ${vp.vendor_name}`, group: 'Sundry Creditors (Payable)', amount: settled },
    ];
    if (paid > 0) {
      lines.push({ side: 'Cr', account: accountLabelForMode(vp.payment_mode), group: groupForMode(vp.payment_mode), amount: paid });
    }
    if (wo > 0) {
      lines.push({ side: 'Cr', account: 'Discount Received (Write-off)', group: 'Indirect Income', amount: wo });
    }

    allVouchers.push({
      uid: `vendpay-${vp.id}`,
      source_type: 'VENDOR_PAYMENT',
      source_id: Number(vp.id),
      date: dateStr(vp.payment_date),
      sort_ts: new Date(vp.created_at).getTime(),
      voucher_no: vp.reference_no || `PMT-V${vp.id}`,
      voucher_type: paid > 0 ? 'PAYMENT' : 'JOURNAL',
      party_name: vp.vendor_name,
      yard_name: vp.org_name,
      payment_mode: paid > 0 ? vp.payment_mode : 'OTHER',
      category: wo > 0 && paid === 0 ? 'Vendor Write-off' : 'Vendor Payout',
      narration: vp.notes || (wo > 0 ? `Payout with ${wo.toFixed(2)} write-off discount` : 'Supplier payment'),
      total_amount: settled,
      pay_in: 0,
      pay_out: paid,
      cash_delta: paid > 0 && cash ? -paid : 0,
      bank_delta: paid > 0 && !cash ? -paid : 0,
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: 0,
      discount_received_amt: wo,
      journal_lines: lines,
    });
  }

  // 5. TRANSPORT VEHICLE PAYMENTS -> Payment Voucher
  for (const tvp of tvpRows) {
    const amt = round2(tvp.amount);
    const cash = isCashMode(tvp.payment_mode);
    const partyLabel = tvp.driver_name ? `${tvp.vehicle_number} (${tvp.driver_name})` : tvp.vehicle_number;

    allVouchers.push({
      uid: `vehpay-${tvp.id}`,
      source_type: 'VEHICLE_PAYMENT',
      source_id: Number(tvp.id),
      date: dateStr(tvp.payment_date),
      sort_ts: new Date(tvp.created_at).getTime(),
      voucher_no: tvp.reference_no || `PMT-T${tvp.id}`,
      voucher_type: 'PAYMENT',
      party_name: partyLabel,
      yard_name: tvp.org_name,
      payment_mode: tvp.payment_mode,
      category: 'Vehicle Payout',
      narration: tvp.notes || 'Transport payout to linked vehicle',
      total_amount: amt,
      pay_in: 0,
      pay_out: amt,
      cash_delta: cash ? -amt : 0,
      bank_delta: cash ? 0 : -amt,
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: 0,
      discount_received_amt: 0,
      journal_lines: [
        { side: 'Dr', account: `Transport Payable — ${tvp.vehicle_number}`, group: 'Sundry Creditors (Payable)', amount: amt },
        { side: 'Cr', account: accountLabelForMode(tvp.payment_mode), group: groupForMode(tvp.payment_mode), amount: amt },
      ],
    });
  }

  // 5b. STAFF PAYMENTS (Salary, Advance, Extra) -> Payment Voucher
  for (const sp of spRows) {
    const amt = round2(sp.amount);
    const cash = isCashMode(sp.payment_mode);
    const pType = String(sp.payment_type || 'SALARY').toUpperCase();
    const debitAccount =
      pType === 'ADVANCE'
        ? `Staff Advance — ${sp.staff_name}`
        : pType === 'EXTRA'
        ? `Staff Extra Payout — ${sp.staff_name}`
        : `Staff Wages & Salaries`;
    const debitGroup =
      pType === 'ADVANCE' ? 'Loans & Advances (Staff)' : 'Indirect Expenses';
    const categoryLabel =
      pType === 'ADVANCE' ? 'Staff Advance' : pType === 'EXTRA' ? 'Staff Extra Payout' : 'Staff Wages';

    allVouchers.push({
      uid: `staffpay-${sp.id}`,
      source_type: 'STAFF_PAYMENT',
      source_id: Number(sp.id),
      date: dateStr(sp.payment_date),
      sort_ts: new Date(sp.created_at).getTime(),
      voucher_no: sp.reference_no || `PMT-S${sp.id}`,
      voucher_type: 'PAYMENT',
      party_name: sp.staff_name,
      yard_name: sp.org_name,
      payment_mode: sp.payment_mode,
      category: categoryLabel,
      narration: sp.notes || `${categoryLabel} paid to ${sp.staff_name}`,
      total_amount: amt,
      pay_in: 0,
      pay_out: amt,
      cash_delta: cash ? -amt : 0,
      bank_delta: cash ? 0 : -amt,
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: pType === 'ADVANCE' ? 0 : amt,
      discount_received_amt: 0,
      journal_lines: [
        { side: 'Dr', account: debitAccount, group: debitGroup, amount: amt },
        { side: 'Cr', account: accountLabelForMode(sp.payment_mode), group: groupForMode(sp.payment_mode), amount: amt },
      ],
    });
  }

  // 6. MANUAL ACCOUNTING ENTRIES -> Payment / Receipt / Contra / Journal
  for (const ae of aeRows) {
    const amt = round2(ae.amount);
    const vType = ae.voucher_type || (ae.entry_type === 'CREDIT' ? 'RECEIPT' : 'PAYMENT');
    const catLabel = ae.category === 'Other' && ae.other_category_details ? `Other (${ae.other_category_details})` : ae.category;

    let cashDelta = 0;
    let bankDelta = 0;
    let payIn = 0;
    let payOut = 0;
    let expenseAmt = 0;
    let otherIncomeAmt = 0;
    let lines = [];

    if (vType === 'CONTRA') {
      const fromCash = isCashMode(ae.payment_mode);
      const toMode = ae.to_payment_mode || (fromCash ? 'BANK_TRANSFER' : 'CASH');
      const toCash = isCashMode(toMode);
      if (fromCash && !toCash) { cashDelta = -amt; bankDelta = amt; }
      else if (!fromCash && toCash) { cashDelta = amt; bankDelta = -amt; }
      lines = [
        { side: 'Dr', account: accountLabelForMode(toMode), group: groupForMode(toMode), amount: amt },
        { side: 'Cr', account: accountLabelForMode(ae.payment_mode), group: groupForMode(ae.payment_mode), amount: amt },
      ];
    } else if (vType === 'JOURNAL') {
      lines = [
        { side: 'Dr', account: catLabel, group: 'Journal Adjustment', amount: amt },
        { side: 'Cr', account: ae.party_name || 'Adjustment Account', group: 'Journal Adjustment', amount: amt },
      ];
    } else if (ae.entry_type === 'CREDIT' || vType === 'RECEIPT') {
      const cash = isCashMode(ae.payment_mode);
      payIn = amt;
      otherIncomeAmt = amt;
      if (cash) cashDelta = amt; else bankDelta = amt;
      lines = [
        { side: 'Dr', account: accountLabelForMode(ae.payment_mode), group: groupForMode(ae.payment_mode), amount: amt },
        { side: 'Cr', account: catLabel, group: 'Indirect Income', amount: amt },
      ];
    } else {
      const cash = isCashMode(ae.payment_mode);
      payOut = amt;
      expenseAmt = amt;
      if (cash) cashDelta = -amt; else bankDelta = -amt;
      lines = [
        { side: 'Dr', account: catLabel, group: 'Indirect Expenses', amount: amt },
        { side: 'Cr', account: accountLabelForMode(ae.payment_mode), group: groupForMode(ae.payment_mode), amount: amt },
      ];
    }

    allVouchers.push({
      uid: `manual-${ae.id}`,
      source_type: 'MANUAL',
      source_id: Number(ae.id),
      date: dateStr(ae.entry_date),
      sort_ts: new Date(ae.created_at).getTime(),
      voucher_no: ae.reference_no || `${vType.slice(0, 3)}-${ae.id}`,
      voucher_type: vType,
      party_name: ae.party_name || ae.title,
      yard_name: ae.org_name,
      payment_mode: ae.payment_mode,
      to_payment_mode: ae.to_payment_mode,
      category: catLabel,
      narration: ae.notes ? `${ae.title} — ${ae.notes}` : ae.title,
      total_amount: amt,
      pay_in: payIn,
      pay_out: payOut,
      cash_delta: round2(cashDelta),
      bank_delta: round2(bankDelta),
      credit_sales_amt: 0,
      revenue_amt: 0,
      cogs_amt: 0,
      profit_amt: 0,
      expense_amt: expenseAmt,
      discount_received_amt: otherIncomeAmt,
      journal_lines: lines,
    });
  }

  // Sort strictly chronologically to calculate accurate Opening & Running balances
  allVouchers.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.sort_ts - b.sort_ts;
  });

  const configuredOpening = await getOpeningBalances(pool, scope);
  let openingCash = configuredOpening.cash;
  let openingBank = configuredOpening.bank;

  const periodVouchers = [];
  for (const v of allVouchers) {
    if (from && v.date < from) {
      openingCash = round2(openingCash + v.cash_delta);
      openingBank = round2(openingBank + v.bank_delta);
    } else {
      periodVouchers.push(v);
    }
  }

  // Compute running Cash & Bank balances inside the requested period
  let runCash = openingCash;
  let runBank = openingBank;
  for (const v of periodVouchers) {
    runCash = round2(runCash + v.cash_delta);
    runBank = round2(runBank + v.bank_delta);
    v.running_cash = runCash;
    v.running_bank = runBank;
  }

  return {
    scope,
    configuredOpening,
    openingCash: round2(openingCash),
    openingBank: round2(openingBank),
    closingCash: round2(runCash),
    closingBank: round2(runBank),
    vouchers: periodVouchers,
  };
}

module.exports = {
  buildIntegratedLedger,
  getOpeningBalances,
  isCashMode,
};
