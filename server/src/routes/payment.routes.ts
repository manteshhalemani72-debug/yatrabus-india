import { Router } from 'express';
import {
  applyCouponHandler,
  applyCouponSchema,
  createOrderHandler,
  createOrderSchema,
  getPaymentConfigHandler,
  simulatePaymentHandler,
  simulatePaymentSchema,
  verifyPaymentHandler,
  verifyPaymentSchema,
} from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.get('/config', getPaymentConfigHandler);
router.post('/apply-coupon', requireAuth, validate({ body: applyCouponSchema }), applyCouponHandler);
router.post('/create-order', requireAuth, validate({ body: createOrderSchema }), createOrderHandler);
router.post('/verify', requireAuth, validate({ body: verifyPaymentSchema }), verifyPaymentHandler);
router.post('/simulate', requireAuth, validate({ body: simulatePaymentSchema }), simulatePaymentHandler);

export default router;
