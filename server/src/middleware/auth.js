const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getPool } = require('../config/db');

function parseDurationMs(value, fallbackMs = 8 * 60 * 60 * 1000) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value * 1000;
  }
  const str = String(value || '').trim().toLowerCase();
  const match = str.match(/^(\d+)\s*(ms|s|m|h|d)?$/);
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2] || 's';
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 1000);
}

function getSessionMaxAgeMs() {
  return parseDurationMs(env.jwt.expiresIn, 8 * 60 * 60 * 1000);
}

function setAuthCookie(res, payload) {
  const token = jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
  res.cookie(env.jwt.cookieName, token, {
    httpOnly: true,
    secure: env.jwt.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: getSessionMaxAgeMs(),
  });
  return token;
}

function clearAuthCookie(res) {
  res.clearCookie(env.jwt.cookieName, {
    httpOnly: true,
    secure: env.jwt.cookieSecure,
    sameSite: 'lax',
    path: '/',
  });
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[env.jwt.cookieName];
    if (!token) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }

    const decoded = jwt.verify(token, env.jwt.secret);
    const maxAgeMs = getSessionMaxAgeMs();
    if (decoded.iat && Date.now() - decoded.iat * 1000 > maxAgeMs) {
      clearAuthCookie(res);
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, username, business_name, phone, address, is_super_admin, is_active, is_deleted, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [decoded.sub]
    );

    if (!rows.length || !rows[0].is_active || rows[0].is_deleted) {
      clearAuthCookie(res);
      return res.status(401).json({ message: 'Your session is no longer valid. Please log in again.' });
    }

    const user = rows[0];
    req.user = {
      id: Number(user.id),
      username: user.username,
      business_name: user.business_name,
      phone: user.phone,
      address: user.address,
      is_super_admin: Boolean(user.is_super_admin),
      is_active: Boolean(user.is_active),
      created_at: user.created_at,
    };

    return next();
  } catch (err) {
    clearAuthCookie(res);
    return res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
}

function requireSuperAdmin(req, res, next) {
  if (!req.user?.is_super_admin) {
    return res.status(403).json({ message: 'Super admin access required.' });
  }
  return next();
}

module.exports = {
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  requireSuperAdmin,
};
