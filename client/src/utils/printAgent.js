import { formatDate, formatQty } from './format';

export const DEFAULT_PRINT_CONFIG = {
  business_name: 'PosYard',
  subtitle: '',
  phone: '',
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

export const DEFAULT_PRINTER_SETTINGS = {
  agent_host: 'localhost',
  agent_port: 8000,
  printer_name: '',
  paper_width: '58mm',
  auto_print_on_sale: true,
  require_agent_for_sales: true,
  print_config: DEFAULT_PRINT_CONFIG,
  is_configured: false,
};

export function normalizeAgentHost(rawHost) {
  let host = String(rawHost || '').trim();
  if (!host) return 'localhost';
  host = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (host.includes(':') && !host.startsWith('[')) {
    host = host.split(':')[0];
  }
  return host.trim() || 'localhost';
}

export function buildAgentBaseUrl(host, port = 8000) {
  const cleanHost = normalizeAgentHost(host);
  const cleanPort = Number(port) > 0 && Number(port) <= 65535 ? Number(port) : 8000;
  return `http://${cleanHost}:${cleanPort}`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Connection timed out. Ensure the Print Agent is running and reachable on your network.');
    }
    throw new Error('Cannot reach the Print Agent. Check that it is running and the IP/Port are correct.');
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAgentHealth(host, port = 8000, timeoutMs = 2500) {
  const baseUrl = buildAgentBaseUrl(host, port);
  const res = await fetchWithTimeout(`${baseUrl}/agent/health`, { method: 'GET' }, timeoutMs);
  if (!res.ok) {
    throw new Error(`Print Agent responded with HTTP ${res.status}.`);
  }
  const data = await res.json();
  if (data?.status !== 'ok') {
    throw new Error('Unexpected response from Print Agent.');
  }
  return { ...data, base_url: baseUrl };
}

export async function fetchAgentPrinters(host, port = 8000, timeoutMs = 4000) {
  const baseUrl = buildAgentBaseUrl(host, port);
  const res = await fetchWithTimeout(`${baseUrl}/agent/printers`, { method: 'GET' }, timeoutMs);
  if (!res.ok) {
    throw new Error(`Could not fetch printers (HTTP ${res.status}).`);
  }
  const data = await res.json();
  return {
    printers: Array.isArray(data?.printers) ? data.printers : [],
    backend: data?.backend || 'unknown',
    error: data?.error || null,
  };
}

export async function testAgentPrinter(host, port, printerName, config = {}, timeoutMs = 10000) {
  if (!printerName) {
    throw new Error('Please select a printer first.');
  }
  const baseUrl = buildAgentBaseUrl(host, port);
  const res = await fetchWithTimeout(
    `${baseUrl}/agent/printer/test`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        printer_name: printerName,
        config,
      }),
    },
    timeoutMs
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail || `Test print failed (HTTP ${res.status}).`);
  }
  return res.json();
}

export function buildAgentConfigFromSettings(settings) {
  const pc = { ...DEFAULT_PRINT_CONFIG, ...(settings?.print_config || {}) };
  return {
    ...pc,
    paper_width: settings?.paper_width === '80mm' ? '80mm' : '58mm',
  };
}

export function buildGatePassPayload(sale, settings, options = {}) {
  const cfg = buildAgentConfigFromSettings(settings);
  const printerName = options.printerName || settings?.printer_name || '';

  const rawItems = Array.isArray(sale?.items) ? sale.items : [];
  const items = rawItems.map((it) => ({
    name: String(it.product_name || it.productName || it.name || 'Item'),
    quantity: formatQty(it.quantity ?? it.qty ?? 0),
    unit: String(it.unit || ''),
  }));

  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const payload = {
    printer_name: printerName,
    date: sale?.sale_date ? formatDate(sale.sale_date) : formatDate(now.toISOString()),
    time: timeStr,
    invoice: String(sale?.invoice_number || sale?.invoice || ''),
    vehicle_number: String(sale?.linked_vehicle_number || sale?.vehicle_number || ''),
    customer_name: String(sale?.customer_name || ''),
    driver_name: String(sale?.transport_driver_name || ''),
    notes: sale?.show_notes_on_invoice ? String(sale?.comments || '') : '',
    items,
    config: cfg,
  };

  if (Array.isArray(options.copyLabels) && options.copyLabels.length > 0) {
    payload.copy_labels = options.copyLabels;
  } else if (options.copyLabel) {
    payload.copy_label = options.copyLabel;
  }

  return payload;
}

export async function printSaleGatePass(sale, settings, options = {}) {
  if (!settings?.printer_name) {
    throw new Error('No thermal printer selected. Configure one in Settings → Thermal Printer.');
  }
  const baseUrl = buildAgentBaseUrl(settings.agent_host, settings.agent_port);
  const payload = buildGatePassPayload(sale, settings, options);
  const res = await fetchWithTimeout(
    `${baseUrl}/agent/print`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    15000
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.detail || `Printing failed (HTTP ${res.status}).`);
  }
  return res.json();
}

// ---------- Live Receipt Preview Helper ----------

function wrapPreviewText(text, width) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines = [];
  let current = '';
  for (let word of words) {
    while (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatRowPreview(left, right, leftWidth, rightWidth) {
  const l = String(left || '').slice(0, leftWidth).padEnd(leftWidth, ' ');
  const r = String(right || '').slice(0, rightWidth).padStart(rightWidth, ' ');
  return `${l}${r}`;
}

export function buildGatePassPreview(settings, copyIndex = 0) {
  const cfg = buildAgentConfigFromSettings(settings);
  const width = cfg.paper_width === '80mm' ? 48 : 32;
  const sep = '-'.repeat(width);
  const qtyCol = width <= 32 ? 12 : 16;
  const nameCol = width - qtyCol;

  const sample = {
    date: '02 Jan 2027',
    time: '11:30 AM',
    invoice: 'INV-20270102-014',
    vehicle_number: 'KL-72-E-5885',
    driver_name: 'Rajan K',
    customer_name: 'ABC Constructions',
    notes: 'Deliver to West Gate',
    items: [
      { name: 'M-Sand', quantity: '150', unit: 'Foot' },
      { name: '20MM Aggregate', quantity: '100', unit: 'Foot' },
      { name: 'Cement Bag (50kg)', quantity: '10', unit: 'Bag' },
    ],
  };

  const lines = [];
  const pushCenter = (text, bold = false, large = false) => {
    wrapPreviewText(text, width).forEach((ln) => lines.push({ align: 'center', text: ln, bold, large }));
  };
  const pushKV = (label, value, bold = false, labelWidth = 9) => {
    const prefix = `${label.padEnd(labelWidth, ' ')}: `;
    const valWidth = Math.max(8, width - prefix.length);
    const wrapped = wrapPreviewText(value, valWidth);
    if (!wrapped.length) return;
    lines.push({ align: 'left', text: prefix + wrapped[0], bold });
    const indent = ' '.repeat(prefix.length);
    for (let i = 1; i < wrapped.length; i += 1) {
      lines.push({ align: 'left', text: indent + wrapped[i], bold });
    }
  };

  if (cfg.business_name) pushCenter(cfg.business_name, true, true);
  if (cfg.subtitle) pushCenter(cfg.subtitle);
  if (cfg.phone) pushCenter(`Ph: ${cfg.phone}`);
  if (cfg.pass_title) pushCenter(cfg.pass_title, true);

  const label =
    copyIndex === 1 && cfg.copies_count >= 2
      ? cfg.copy_2_label || 'CUSTOMER COPY (REFERENCE)'
      : cfg.copy_1_label || 'OPERATOR COPY (LOADING)';
  if (label) {
    lines.push({ align: 'center', text: `[ ${label} ]`, badge: true, bold: true });
  }

  lines.push({ align: 'left', text: sep });
  if (cfg.show_date) pushKV('Date', sample.date);
  if (cfg.show_time) pushKV('Time', sample.time);
  if (cfg.show_invoice) pushKV('Invoice', sample.invoice, true);
  if (cfg.show_vehicle) pushKV('Vehicle', sample.vehicle_number, true);
  if (cfg.show_driver) pushKV('Driver', sample.driver_name);
  if (cfg.show_customer) pushKV('Customer', sample.customer_name);

  lines.push({ align: 'left', text: sep });
  lines.push({ align: 'left', text: formatRowPreview('Item', 'Qty', nameCol, qtyCol), bold: true });
  lines.push({ align: 'left', text: sep });

  for (const item of sample.items) {
    const qtyStr = cfg.show_unit && item.unit ? `${item.quantity} ${item.unit}` : item.quantity;
    const wrappedNames = wrapPreviewText(item.name, Math.max(8, nameCol - 1));
    lines.push({ align: 'left', text: formatRowPreview(wrappedNames[0], qtyStr, nameCol, qtyCol) });
    for (let i = 1; i < wrappedNames.length; i += 1) {
      lines.push({ align: 'left', text: wrappedNames[i] });
    }
  }

  lines.push({ align: 'left', text: sep });
  if (cfg.show_notes && sample.notes) {
    pushKV('Notes', sample.notes, false, 6);
    lines.push({ align: 'left', text: sep });
  }
  const isCustomerCopy = copyIndex === 1 && cfg.copies_count >= 2;
  if (cfg.footer_line_1 && !isCustomerCopy) pushCenter(cfg.footer_line_1);
  if (cfg.footer_line_2) pushCenter(cfg.footer_line_2);
  lines.push({ align: 'center', text: '************' });

  return { width, lines };
}
