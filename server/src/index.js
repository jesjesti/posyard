const env = require('./config/env');
const { createApp } = require('./app');
const { runMigrations } = require('./db/migrator');
const { seedSuperAdmin } = require('./db/seed');
const { closePool } = require('./config/db');

async function bootstrap() {
  try {
    console.log('[server] Running MySQL Liquibase-style auto migrations...');
    await runMigrations();
    await seedSuperAdmin();
  } catch (err) {
    console.error('[server] Database startup/migration failed:', err.message);
    console.error('[server] Please verify MySQL is running and server/.env DB credentials are correct.');
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[server] PosYard API listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('[server] Shutting down gracefully...');
    server.close(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
