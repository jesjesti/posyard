const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT || 5001),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'posyard',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_only_posyard_change_this_secret_in_production',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    cookieName: process.env.COOKIE_NAME || 'posyard_token',
    cookieSecure: process.env.COOKIE_SECURE === 'true',
  },
  seed: {
    enabled: process.env.SEED_SUPER_ADMIN !== 'false',
    name: process.env.SUPER_ADMIN_NAME || 'Super Admin',
    username: (process.env.SUPER_ADMIN_USERNAME || 'admin').toLowerCase(),
    email: (process.env.SUPER_ADMIN_EMAIL || 'admin@posyard.local').toLowerCase(),
    password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@123',
    businessName: process.env.SUPER_ADMIN_BUSINESS || 'PosYard Head Office',
  },
};

if (env.nodeEnv === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable must be set in production.');
}

module.exports = env;
