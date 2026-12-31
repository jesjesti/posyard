const express = require('express');
const bcrypt = require('bcryptjs');
const { getPool } = require('../config/db');
const { setAuthCookie, clearAuthCookie, requireAuth, requireSuperAdmin } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../middleware/errorHandler');
const { requireText, optionalText } = require('../utils/validators');

const router = express.Router();

function publicUser(u) {
  return {
    id: Number(u.id),
    name: u.name,
    email: u.email,
    business_name: u.business_name,
    phone: u.phone,
    address: u.address,
    gst_number: u.gst_number,
    is_super_admin: Boolean(u.is_super_admin),
    is_active: Boolean(u.is_active),
    created_at: u.created_at,
  };
}

// POST /api/auth/register - Create a new tenant user account and sign in
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Full name', 150);
    const email = requireText(req.body.email, 'Email', 190).toLowerCase();
    const password = requireText(req.body.password, 'Password', 100);
    if (password.length < 6) {
      throw new HttpError(400, 'Password must be at least 6 characters long.');
    }
    const businessName = optionalText(req.body.business_name, 200) || `${name}'s Yard`;
    const phone = optionalText(req.body.phone, 40);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);

    const pool = getPool();
    const [existing] = await pool.query(`SELECT id FROM users WHERE email = ? LIMIT 1`, [email]);
    if (existing.length > 0) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, email, password_hash, business_name, phone, address, gst_number, is_super_admin, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
      [name, email, passwordHash, businessName, phone, address, gstNumber]
    );

    const [rows] = await pool.query(
      `SELECT id, name, email, business_name, phone, address, gst_number, is_super_admin, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    const user = publicUser(rows[0]);
    setAuthCookie(res, { sub: user.id, email: user.email, is_super_admin: user.is_super_admin });
    res.status(201).json({ user });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = requireText(req.body.email, 'Email', 190).toLowerCase();
    const password = requireText(req.body.password, 'Password', 100);

    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, name, email, password_hash, business_name, phone, address, gst_number, is_super_admin, is_active, created_at
       FROM users WHERE email = ? LIMIT 1`,
      [email]
    );

    if (!rows.length) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const row = rows[0];
    if (!row.is_active) {
      throw new HttpError(403, 'This account has been deactivated. Please contact the administrator.');
    }

    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      throw new HttpError(401, 'Invalid email or password.');
    }

    const user = publicUser(row);
    setAuthCookie(res, { sub: user.id, email: user.email, is_super_admin: user.is_super_admin });
    res.json({ user });
  })
);

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// PUT /api/auth/profile
router.put(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Full name', 150);
    const businessName = requireText(req.body.business_name, 'Business name', 200);
    const phone = optionalText(req.body.phone, 40);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);

    const pool = getPool();
    await pool.query(
      `UPDATE users SET name = ?, business_name = ?, phone = ?, address = ?, gst_number = ? WHERE id = ?`,
      [name, businessName, phone, address, gstNumber, req.user.id]
    );

    const [rows] = await pool.query(
      `SELECT id, name, email, business_name, phone, address, gst_number, is_super_admin, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    res.json({ user: publicUser(rows[0]) });
  })
);

// GET /api/auth/tenants (Super Admin only)
router.get(
  '/tenants',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.business_name, u.phone, u.address, u.gst_number, u.is_super_admin, u.is_active, u.created_at,
        (SELECT COUNT(*) FROM products p WHERE p.tenant_id = u.id) AS product_count,
        (SELECT COUNT(*) FROM vendors v WHERE v.tenant_id = u.id) AS vendor_count,
        (SELECT COUNT(*) FROM customers c WHERE c.tenant_id = u.id) AS customer_count,
        (SELECT COUNT(*) FROM sales s WHERE s.tenant_id = u.id AND s.status = 'COMPLETED') AS sale_count
       FROM users u
       ORDER BY u.is_super_admin DESC, u.business_name ASC`
    );
    res.json({ tenants: rows.map((r) => ({ ...publicUser(r), stats: {
      products: Number(r.product_count),
      vendors: Number(r.vendor_count),
      customers: Number(r.customer_count),
      sales: Number(r.sale_count),
    } })) });
  })
);

// POST /api/auth/tenants (Super Admin creates a new tenant account without switching cookies)
router.post(
  '/tenants',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Full name', 150);
    const email = requireText(req.body.email, 'Email', 190).toLowerCase();
    const password = requireText(req.body.password, 'Password', 100);
    if (password.length < 6) {
      throw new HttpError(400, 'Password must be at least 6 characters long.');
    }
    const businessName = requireText(req.body.business_name, 'Business name', 200);
    const phone = optionalText(req.body.phone, 40);
    const address = optionalText(req.body.address, 500);
    const gstNumber = optionalText(req.body.gst_number, 40);

    const pool = getPool();
    const [existing] = await pool.query(`SELECT id FROM users WHERE email = ? LIMIT 1`, [email]);
    if (existing.length > 0) {
      throw new HttpError(409, 'A user with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, email, password_hash, business_name, phone, address, gst_number, is_super_admin, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)`,
      [name, email, passwordHash, businessName, phone, address, gstNumber]
    );

    const [rows] = await pool.query(
      `SELECT id, name, email, business_name, phone, address, gst_number, is_super_admin, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    res.status(201).json({ tenant: publicUser(rows[0]) });
  })
);

module.exports = router;
