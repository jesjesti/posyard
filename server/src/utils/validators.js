const { HttpError } = require('../middleware/errorHandler');

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function round3(n) {
  return Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
}

function requireText(value, fieldLabel, maxLen = 200) {
  const str = typeof value === 'string' ? value.trim() : '';
  if (!str) {
    throw new HttpError(400, `${fieldLabel} is required.`);
  }
  if (str.length > maxLen) {
    throw new HttpError(400, `${fieldLabel} must be at most ${maxLen} characters.`);
  }
  return str;
}

function optionalText(value, maxLen = 500) {
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str.slice(0, maxLen);
}

function parseNumber(value, fieldLabel, { min = null, max = null, fallback = null } = {}) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== null) return fallback;
    throw new HttpError(400, `${fieldLabel} is required.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new HttpError(400, `${fieldLabel} must be a valid number.`);
  }
  if (min !== null && num < min) {
    throw new HttpError(400, `${fieldLabel} must be at least ${min}.`);
  }
  if (max !== null && num > max) {
    throw new HttpError(400, `${fieldLabel} must be at most ${max}.`);
  }
  return num;
}

function parseDateOrToday(value) {
  if (!value) {
    return new Date().toISOString().slice(0, 10);
  }
  const str = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new HttpError(400, 'Please enter a valid date (YYYY-MM-DD).');
  }
  return str;
}

function generateDocNumber(prefix) {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${y}${m}${d}-${rand}`;
}

const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'OTHER'];
const SALE_PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CARD', 'CREDIT', 'OTHER'];
const CUSTOMER_TYPES = ['WALK_IN', 'REGISTERED', 'DRIVER'];

module.exports = {
  round2,
  round3,
  requireText,
  optionalText,
  parseNumber,
  parseDateOrToday,
  generateDocNumber,
  PAYMENT_MODES,
  NON_CREDIT_PAYMENT_MODES: PAYMENT_MODES,
  SALE_PAYMENT_MODES,
  CUSTOMER_TYPES,
};
