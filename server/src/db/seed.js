const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { getPool } = require('../config/db');

async function seedSuperAdmin({ logger = console } = {}) {
  if (!env.seed.enabled) {
    return;
  }

  const pool = getPool();
  const [rows] = await pool.query(`SELECT id, email FROM users WHERE email = ? LIMIT 1`, [
    env.seed.email,
  ]);

  if (rows.length > 0) {
    return;
  }

  const passwordHash = await bcrypt.hash(env.seed.password, 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, business_name, is_super_admin, is_active)
     VALUES (?, ?, ?, ?, 1, 1)`,
    [env.seed.name, env.seed.email, passwordHash, env.seed.businessName]
  );

  logger.log(`[seed] Created initial Super Admin account: ${env.seed.email}`);
}

module.exports = { seedSuperAdmin };
