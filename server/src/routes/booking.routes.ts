import { Router } from 'express';
import {
  holdSeatsHandler,
  holdSeatsSchema,
  releaseHoldHandler,
  updateHoldDetailsHandler,
  updateHoldDetailsSchema,
} from '../controllers/booking.controller';
import {
  cancelBookingHandler,
  cancelBookingSchema,
  getMyBookingsHandler,
  getRefundPreviewHandler,
  reviewSchema,
  submitReviewHandler,
} from '../controllers/myBookings.controller';
import {
  downloadTicketPdfHandler,
  getTicketHandler,
} from '../controllers/ticket.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.get('/my', requireAuth, getMyBookingsHandler);
router.post('/hold', requireAuth, validate({ body: holdSeatsSchema }), holdSeatsHandler);
router.patch(
  '/:bookingId/details',
  requireAuth,
  validate({ body: updateHoldDetailsSchema }),
  updateHoldDetailsHandler
);
router.delete('/:bookingId/hold', requireAuth, releaseHoldHandler);
router.get('/:bookingId/ticket', requireAuth, getTicketHandler);
router.get('/:bookingId/pdf', requireAuth, downloadTicketPdfHandler);
router.get('/:bookingId/refund-preview', requireAuth, getRefundPreviewHandler);
router.post(
  '/:bookingId/cancel',
  requireAuth,
  validate({ body: cancelBookingSchema }),
  cancelBookingHandler
);
router.post(
  '/:bookingId/review',
  requireAuth,
  validate({ body: reviewSchema }),
  submitReviewHandler
);

export default router;
