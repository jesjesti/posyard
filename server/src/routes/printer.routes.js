const path = require('path');
const fs = require('fs');
const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { optionalText } = require('../utils/validators');
const { buildDirectoryZipBuffer } = require('../utils/zipBuilder');

const router = express.Router();
router.use(requireAuth);

const AGENT_DIR = path.resolve(__dirname, '../../../agent');
const AGENT_VERSION = '2.0.0';

function buildDefaultPrintConfig(userRow = {}) {
  return {
    business_name: userRow.business_name || 'PosYard',
    subtitle: userRow.address || '',
    phone: userRow.phone || '',
    pass_title: 'GATE PASS [NOT INVOICE]',
    show_date: true,
    show_time: false,
    show_invoice: true,
    show_vehicle: true,
    show_customer: true,
    show_driver: true,
    show_unit: true,
    show_notes: true,
    copies_count: 2,
    copy_1_label: 'OPERATOR COPY (LOADING)',
    copy_2_label: 'CUSTOMER COPY (REFERENCE)',
    footer_line_1: 'Kindly present this pass at the delivery point',
    footer_line_2: 'Thank you for your business!',
    feed_lines: 4,
    cut_paper: true,
  };
}

function sanitizeHost(rawHost) {
  let host = String(rawHost || '').trim();
  if (!host) return 'localhost';
  // Strip protocol if user pasted http://192.168.1.5:8000
  host = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  // If host includes :port, take host portion only
  if (host.includes(':') && !host.startsWith('[')) {
    host = host.split(':')[0];
  }
  host = host.trim();
  if (!host || host.length > 120) {
    throw new HttpError(400, 'Please enter a valid Agent IP address or hostname.');
  }
  return host;
}

function sanitizePort(rawPort) {
  const num = Number(rawPort);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new HttpError(400, 'Agent port must be a number between 1 and 65535.');
  }
  return num;
}

function sanitizePrintConfig(raw, defaults) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const str = (val, fallback, maxLen = 160) => {
    if (val === undefined || val === null) return fallback;
    return String(val).trim().slice(0, maxLen);
  };
  const bool = (val, fallback) => (typeof val === 'boolean' ? val : fallback);
  const copiesCount = Number(src.copies_count) === 1 ? 1 : 2;
  const rawFeed = Number(src.feed_lines);
  const feedLines = Number.isFinite(rawFeed) ? Math.max(1, Math.min(8, Math.round(rawFeed))) : defaults.feed_lines;

  return {
    business_name: str(src.business_name, defaults.business_name, 80),
    subtitle: str(src.subtitle, defaults.subtitle, 200),
    phone: str(src.phone, defaults.phone, 40),
    pass_title: str(src.pass_title, defaults.pass_title, 80),
    show_date: bool(src.show_date, defaults.show_date),
    show_time: bool(src.show_time, defaults.show_time),
    show_invoice: bool(src.show_invoice, defaults.show_invoice),
    show_vehicle: bool(src.show_vehicle, defaults.show_vehicle),
    show_customer: bool(src.show_customer, defaults.show_customer),
    show_driver: bool(src.show_driver, defaults.show_driver),
    show_unit: bool(src.show_unit, defaults.show_unit),
    show_notes: bool(src.show_notes, defaults.show_notes),
    copies_count: copiesCount,
    copy_1_label: str(src.copy_1_label, defaults.copy_1_label, 48),
    copy_2_label: str(src.copy_2_label, defaults.copy_2_label, 48),
    footer_line_1: str(src.footer_line_1, defaults.footer_line_1, 160),
    footer_line_2: str(src.footer_line_2, defaults.footer_line_2, 160),
    feed_lines: feedLines,
    cut_paper: bool(src.cut_paper, defaults.cut_paper),
  };
}

function resolveSettingsTenantId(req) {
  if (!req.user.is_super_admin) return req.user.id;
  const raw = req.query?.tenantId ?? req.body?.tenant_id;
  if (!raw || raw === 'all') return req.user.id;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'Invalid yard selected.');
  }
  return parsed;
}

async function loadSettingsForTenant(pool, tenantId) {
  const [userRows] = await pool.query(
    `SELECT id, business_name, phone, address FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
    [tenantId]
  );
  if (!userRows.length) {
    throw new HttpError(404, 'Yard account not found.');
  }
  const userRow = userRows[0];
  const defaults = buildDefaultPrintConfig(userRow);

  const [rows] = await pool.query(
    `SELECT * FROM printer_settings WHERE tenant_id = ? LIMIT 1`,
    [tenantId]
  );

  if (!rows.length) {
    return {
      tenant_id: Number(tenantId),
      tenant_name: userRow.business_name,
      agent_host: 'localhost',
      agent_port: 8000,
      printer_name: '',
      paper_width: '58mm',
      auto_print_on_sale: true,
      require_agent_for_sales: true,
      print_config: defaults,
      is_configured: false,
      updated_at: null,
    };
  }

  const row = rows[0];
  let parsedConfig = {};
  if (row.print_config_json) {
    try {
      parsedConfig = JSON.parse(row.print_config_json);
    } catch {
      parsedConfig = {};
    }
  }

  return {
    tenant_id: Number(tenantId),
    tenant_name: userRow.business_name,
    agent_host: row.agent_host || 'localhost',
    agent_port: Number(row.agent_port || 8000),
    printer_name: row.printer_name || '',
    paper_width: row.paper_width === '80mm' ? '80mm' : '58mm',
    auto_print_on_sale: Boolean(row.auto_print_on_sale),
    require_agent_for_sales: Boolean(row.require_agent_for_sales),
    print_config: sanitizePrintConfig(parsedConfig, defaults),
    is_configured: true,
    updated_at: row.updated_at,
  };
}

// GET /api/printer/settings
router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const tenantId = resolveSettingsTenantId(req);
    const settings = await loadSettingsForTenant(pool, tenantId);
    res.json({ settings });
  })
);

// PUT /api/printer/settings
router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const tenantId = resolveSettingsTenantId(req);

    const [userRows] = await pool.query(
      `SELECT id, business_name, phone, address FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1`,
      [tenantId]
    );
    if (!userRows.length) {
      throw new HttpError(404, 'Yard account not found.');
    }

    const defaults = buildDefaultPrintConfig(userRows[0]);
    const agentHost = sanitizeHost(req.body.agent_host);
    const agentPort = sanitizePort(req.body.agent_port ?? 8000);
    const printerName = optionalText(req.body.printer_name, 255) || '';
    const paperWidth = req.body.paper_width === '80mm' ? '80mm' : '58mm';
    const autoPrintOnSale = req.body.auto_print_on_sale === false ? 0 : 1;
    const requireAgentForSales = req.body.require_agent_for_sales === false ? 0 : 1;
    const printConfig = sanitizePrintConfig(req.body.print_config, defaults);
    const printConfigJson = JSON.stringify(printConfig);

    await pool.query(
      `INSERT INTO printer_settings
         (tenant_id, agent_host, agent_port, printer_name, paper_width, auto_print_on_sale, require_agent_for_sales, print_config_json, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         agent_host = VALUES(agent_host),
         agent_port = VALUES(agent_port),
         printer_name = VALUES(printer_name),
         paper_width = VALUES(paper_width),
         auto_print_on_sale = VALUES(auto_print_on_sale),
         require_agent_for_sales = VALUES(require_agent_for_sales),
         print_config_json = VALUES(print_config_json),
         updated_by = VALUES(updated_by)`,
      [
        tenantId,
        agentHost,
        agentPort,
        printerName || null,
        paperWidth,
        autoPrintOnSale,
        requireAgentForSales,
        printConfigJson,
        req.user.id,
      ]
    );

    const settings = await loadSettingsForTenant(pool, tenantId);
    res.json({ settings, message: 'Printer settings saved successfully.' });
  })
);

// GET /api/printer/agent/info
router.get('/agent/info', (req, res) => {
  const available = fs.existsSync(AGENT_DIR);
  res.json({
    version: AGENT_VERSION,
    available,
    filename: 'posyard-print-agent.zip',
    default_port: 8000,
  });
});

// GET /api/printer/agent/download
router.get(
  '/agent/download',
  asyncHandler(async (req, res) => {
    if (!fs.existsSync(AGENT_DIR)) {
      throw new HttpError(404, 'Print agent package is not available on the server.');
    }
    const zipBuffer = buildDirectoryZipBuffer(AGENT_DIR, {
      rootPrefix: 'posyard-print-agent',
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="posyard-print-agent.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  })
);

module.exports = router;
