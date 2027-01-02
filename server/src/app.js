const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const vendorsRoutes = require('./routes/vendors.routes');
const productsRoutes = require('./routes/products.routes');
const customersRoutes = require('./routes/customers.routes');
const purchasesRoutes = require('./routes/purchases.routes');
const salesRoutes = require('./routes/sales.routes');
const accountingRoutes = require('./routes/accounting.routes');
const vehiclesRoutes = require('./routes/vehicles.routes');
const staffRoutes = require('./routes/staff.routes');
const reportsRoutes = require('./routes/reports.routes');
const printerRoutes = require('./routes/printer.routes');
const settingsRoutes = require('./routes/settings.routes');

function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.clientOrigin.split(',').map((o) => o.trim()).filter(Boolean);
  const isPrivateLanOrigin = (origin) =>
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/i.test(
      origin
    );

  app.use(
    cors({
      origin(origin, callback) {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          (env.nodeEnv !== 'production' && isPrivateLanOrigin(origin))
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'posyard-server', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/vendors', vendorsRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/customers', customersRoutes);
  app.use('/api/purchases', purchasesRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/accounting', accountingRoutes);
  app.use('/api/vehicles', vehiclesRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/printer', printerRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use('/api/*', (req, res) => {
    res.status(404).json({ message: 'API route not found.' });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
