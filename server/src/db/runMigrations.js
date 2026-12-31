const { runMigrations } = require('./migrator');
const { seedSuperAdmin } = require('./seed');
const { closePool } = require('../config/db');

(async () => {
  try {
    await runMigrations();
    await seedSuperAdmin();
    await closePool();
    process.exit(0);
  } catch (err) {
    console.error('[migrations] Failed:', err.message);
    await closePool().catch(() => {});
    process.exit(1);
  }
})();
