import { Router } from 'express';
import { getSeatMapHandler } from '../controllers/booking.controller';
import {
  searchSchedules,
  searchSchedulesQuerySchema,
} from '../controllers/schedule.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.get('/search', validate({ query: searchSchedulesQuerySchema }), searchSchedules);
router.get('/:scheduleId/seats', requireAuth, getSeatMapHandler);

export default router;
