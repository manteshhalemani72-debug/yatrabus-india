import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './config/db';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimit';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import bookingRoutes from './routes/booking.routes';
import cityRoutes from './routes/city.routes';
import paymentRoutes from './routes/payment.routes';
import scheduleRoutes from './routes/schedule.routes';
import { webhookHandler } from './controllers/payment.controller';
import { formatDateIST, formatTimeIST } from './utils/ist';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(generalLimiter);

  // Raw body webhook MUST be mounted BEFORE express.json() for HMAC verification
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    webhookHandler
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health & IST sanity check endpoint
  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const [cities, routes, buses, schedules] = await Promise.all([
        prisma.city.count(),
        prisma.route.count(),
        prisma.bus.count(),
        prisma.schedule.count(),
      ]);
      const now = new Date();
      res.json({
        success: true,
        status: 'ok',
        istDate: formatDateIST(now),
        istTime: formatTimeIST(now),
        database: 'connected',
        seededCounts: { cities, routes, buses, schedules },
      });
    } catch {
      res.status(503).json({
        success: false,
        status: 'degraded',
        database: 'disconnected',
      });
    }
  });

  // Module 1–5 routes
  app.use('/api/auth', authRoutes);
  app.use('/api/cities', cityRoutes);
  app.use('/api/schedules', scheduleRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
