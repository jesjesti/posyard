const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getPool } = require('../config/db');

function setAuthCookie(res, payload) {
  const token = jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
  res.cookie(env.jwt.cookieName, token, {
    httpOnly: true,
    secure: env.jwt.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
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
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, name, email, business_name, phone, address, gst_number, is_super_admin, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [decoded.sub]
    );

    if (!rows.length || !rows[0].is_active) {
      clearAuthCookie(res);
      return res.status(401).json({ message: 'Your session is no longer valid. Please log in again.' });
    }

    const user = rows[0];
    req.user = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
      business_name: user.business_name,
      phone: user.phone,
      address: user.address,
      gst_number: user.gst_number,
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
