const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth, requireSuperAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { requireText } = require('../utils/validators');

const router = express.Router();

const DEFAULT_BUSINESS_NAME = 'Default';

async function readAppSettings(pool) {
  const [rows] = await pool.query(
    `SELECT id, business_name, updated_by, updated_at FROM app_settings WHERE id = 1 LIMIT 1`
  );
  if (!rows.length) {
    return {
      business_name: DEFAULT_BUSINESS_NAME,
      updated_by: null,
      updated_at: null,
    };
  }
  return {
    business_name: rows[0].business_name || DEFAULT_BUSINESS_NAME,
    updated_by: rows[0].updated_by ? Number(rows[0].updated_by) : null,
    updated_at: rows[0].updated_at || null,
  };
}

// GET /api/settings/public - unauthenticated endpoint for login screen & global branding
router.get(
  '/public',
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const settings = await readAppSettings(pool);
    res.json({
      business_name: settings.business_name,
      updated_at: settings.updated_at,
    });
  })
);

// GET /api/settings - authenticated view of global app settings
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const pool = getPool();
    const settings = await readAppSettings(pool);
    res.json({ settings });
  })
);

// PUT /api/settings - Super Admin updates global business name across all tenants & logins
router.put(
  '/',
  requireAuth,
  requireSuperAdmin,
  asyncHandler(async (req, res) => {
    const businessName = requireText(req.body.business_name, 'Business name', 150);
    const pool = getPool();

    await pool.query(
      `INSERT INTO app_settings (id, business_name, updated_by)
       VALUES (1, ?, ?)
       ON DUPLICATE KEY UPDATE
         business_name = VALUES(business_name),
         updated_by = VALUES(updated_by)`,
      [businessName, req.user.id]
    );

    const settings = await readAppSettings(pool);
    res.json({
      settings,
      message: 'Business name updated across the application.',
    });
  })
);

module.exports = router;
