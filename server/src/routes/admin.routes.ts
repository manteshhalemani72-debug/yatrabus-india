import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  createBusHandler,
  createBusSchema,
  createRouteHandler,
  createRouteSchema,
  createScheduleHandler,
  createScheduleSchema,
  exportBookingsCsvHandler,
  getAdminDashboardHandler,
  getSettingsHandler,
  listAdminFleetHandler,
  updateScheduleHandler,
  updateScheduleSchema,
  updateSettingsHandler,
  updateSettingsSchema,
  verifyQrTicketHandler,
  verifyTicketSchema,
} from '../controllers/admin.controller';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

// Strictly ADMIN only
router.use(requireAuth, requireRole(Role.ADMIN));

router.get('/dashboard', getAdminDashboardHandler);
router.get('/export-bookings', exportBookingsCsvHandler);
router.get('/fleet', listAdminFleetHandler);
router.post('/buses', validate({ body: createBusSchema }), createBusHandler);
router.post('/routes', validate({ body: createRouteSchema }), createRouteHandler);
router.post('/schedules', validate({ body: createScheduleSchema }), createScheduleHandler);
router.patch('/schedules/:scheduleId', validate({ body: updateScheduleSchema }), updateScheduleHandler);
router.post('/verify-ticket', validate({ body: verifyTicketSchema }), verifyQrTicketHandler);
router.get('/settings', getSettingsHandler);
router.put('/settings', validate({ body: updateSettingsSchema }), updateSettingsHandler);

export default router;
