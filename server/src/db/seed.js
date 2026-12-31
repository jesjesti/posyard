const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { getPool } = require('../config/db');

async function seedSuperAdmin({ logger = console } = {}) {
  if (!env.seed.enabled) {
    return;
  }

  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT id, username FROM users WHERE username = ? OR email = ? LIMIT 1`,
    [env.seed.username, env.seed.email]
  );

  if (rows.length > 0) {
    return;
  }

  const passwordHash = await bcrypt.hash(env.seed.password, 10);
  await pool.query(
    `INSERT INTO users (name, username, email, password_hash, business_name, is_super_admin, is_active, is_deleted)
     VALUES (?, ?, NULL, ?, ?, 1, 1, 0)`,
    [env.seed.name, env.seed.username, passwordHash, env.seed.businessName]
  );

  logger.log(`[seed] Created initial Super Admin account with username: ${env.seed.username}`);
}

module.exports = { seedSuperAdmin };
