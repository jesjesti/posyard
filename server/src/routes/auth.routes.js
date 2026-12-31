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
    username: u.username,
    business_name: u.business_name,
    phone: u.phone,
    address: u.address,
    is_super_admin: Boolean(u.is_super_admin),
    is_active: Boolean(u.is_active),
    created_at: u.created_at,
  };
}

// POST /api/auth/login - username + password login
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const username = requireText(req.body.username, 'Username', 80).toLowerCase();
    const password = requireText(req.body.password, 'Password', 100);

    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, name, username, password_hash, business_name, phone, address, is_super_admin, is_active, is_deleted, created_at
       FROM users WHERE LOWER(username) = ? AND is_deleted = 0 LIMIT 1`,
      [username]
    );

    if (!rows.length) {
      throw new HttpError(401, 'Invalid username or password.');
    }

    const row = rows[0];
    if (!row.is_active) {
      throw new HttpError(403, 'This account has been deactivated. Please contact Head Office.');
    }

    const valid = await bcrypt.compare(password, row.password_hash);
    if (!valid) {
      throw new HttpError(401, 'Invalid username or password.');
    }

    const user = publicUser(row);
    setAuthCookie(res, { sub: user.id, username: user.username, is_super_admin: user.is_super_admin });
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

// GET /api/auth/yards - lightweight list of active non-super-admin yards (needed for selectors)
router.get(
  '/yards',
  requireAuth,
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT id, name, username, business_name, phone
       FROM users
       WHERE is_super_admin = 0 AND is_deleted = 0 AND is_active = 1
       ORDER BY business_name ASC`
    );
    res.json({ yards: rows.map((r) => ({ ...r, id: Number(r.id) })) });
  })
);

// GET /api/auth/tenants (Super Admin only) - list all tenant yards with stats
router.get(
  '/tenants',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.username, u.business_name, u.phone, u.address, u.is_super_admin, u.is_active, u.created_at,
        (SELECT COUNT(*) FROM purchase_orders po WHERE po.tenant_id = u.id AND po.is_deleted = 0) AS po_count,
        (SELECT COUNT(*) FROM sales s WHERE s.tenant_id = u.id AND s.status = 'COMPLETED' AND s.is_deleted = 0) AS sale_count
       FROM users u
       WHERE u.is_deleted = 0
       ORDER BY u.is_super_admin DESC, u.business_name ASC`
    );
    res.json({
      tenants: rows.map((r) => ({
        ...publicUser(r),
        stats: {
          purchases: Number(r.po_count),
          sales: Number(r.sale_count),
        },
      })),
    });
  })
);

// POST /api/auth/tenants (Super Admin manually creates a yard user account)
router.post(
  '/tenants',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const name = requireText(req.body.name, 'Full name', 150);
    const username = requireText(req.body.username, 'Username', 80).toLowerCase().replace(/\s+/g, '');
    if (!/^[a-z0-9._-]{3,80}$/.test(username)) {
      throw new HttpError(400, 'Username must be 3-80 characters (letters, numbers, dot, underscore, or dash).');
    }
    const password = requireText(req.body.password, 'Password', 100);
    if (password.length < 6) {
      throw new HttpError(400, 'Password must be at least 6 characters long.');
    }
    const businessName = requireText(req.body.business_name, 'Yard / Business name', 200);
    const phone = optionalText(req.body.phone, 40);
    const address = optionalText(req.body.address, 500);

    const pool = getPool();
    const [existing] = await pool.query(`SELECT id FROM users WHERE LOWER(username) = ? LIMIT 1`, [username]);
    if (existing.length > 0) {
      throw new HttpError(409, 'A user with this username already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, business_name, phone, address, is_super_admin, is_active, is_deleted)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 0, 1, 0)`,
      [name, username, passwordHash, businessName, phone, address]
    );

    const [rows] = await pool.query(
      `SELECT id, name, username, business_name, phone, address, is_super_admin, is_active, created_at
       FROM users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    res.status(201).json({ tenant: publicUser(rows[0]) });
  })
);

// PUT /api/auth/tenants/:id (Super Admin edit yard user)
router.put(
  '/tenants/:id',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pool = getPool();
    const [existing] = await pool.query(`SELECT * FROM users WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existing.length) throw new HttpError(404, 'Yard account not found.');

    const name = requireText(req.body.name, 'Full name', 150);
    const businessName = requireText(req.body.business_name, 'Yard / Business name', 200);
    const phone = optionalText(req.body.phone, 40);
    const address = optionalText(req.body.address, 500);
    const isActive = req.body.is_active === undefined ? existing[0].is_active : req.body.is_active ? 1 : 0;

    if (req.body.password && String(req.body.password).trim().length > 0) {
      const pw = String(req.body.password).trim();
      if (pw.length < 6) throw new HttpError(400, 'Password must be at least 6 characters long.');
      const hash = await bcrypt.hash(pw, 10);
      await pool.query(
        `UPDATE users SET name = ?, business_name = ?, phone = ?, address = ?, is_active = ?, password_hash = ? WHERE id = ?`,
        [name, businessName, phone, address, isActive, hash, id]
      );
    } else {
      await pool.query(
        `UPDATE users SET name = ?, business_name = ?, phone = ?, address = ?, is_active = ? WHERE id = ?`,
        [name, businessName, phone, address, isActive, id]
      );
    }

    const [rows] = await pool.query(
      `SELECT id, name, username, business_name, phone, address, is_super_admin, is_active, created_at FROM users WHERE id = ?`,
      [id]
    );
    res.json({ tenant: publicUser(rows[0]) });
  })
);

// POST /api/auth/tenants/:id/reset-password (Super Admin only - reset password for any user)
router.post(
  '/tenants/:id/reset-password',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid user ID.');
    }
    const newPassword = requireText(req.body.password, 'New password', 100);
    if (newPassword.length < 6) {
      throw new HttpError(400, 'New password must be at least 6 characters long.');
    }

    const pool = getPool();
    const [existing] = await pool.query(`SELECT id, username FROM users WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existing.length) throw new HttpError(404, 'User account not found.');

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query(`UPDATE users SET password_hash = ? WHERE id = ?`, [hash, id]);

    res.json({ message: `Password reset successfully for @${existing[0].username}.` });
  })
);

// DELETE /api/auth/tenants/:id (Soft delete yard account)
router.delete(
  '/tenants/:id',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) {
      throw new HttpError(400, 'You cannot delete your own logged-in account.');
    }
    const pool = getPool();
    const [existing] = await pool.query(`SELECT id, is_super_admin FROM users WHERE id = ? AND is_deleted = 0`, [id]);
    if (!existing.length) throw new HttpError(404, 'Yard account not found.');
    if (existing[0].is_super_admin) {
      throw new HttpError(400, 'Super Admin accounts cannot be deleted.');
    }
    await pool.query(
      `UPDATE users SET is_deleted = 1, is_active = 0, deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [req.user.id, id]
    );
    res.json({ message: 'Yard account deleted.' });
  })
);

module.exports = router;
