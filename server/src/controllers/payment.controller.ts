import { BookingStatus } from '@prisma/client';
import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { env } from '../config/env';
import { isRazorpayConfigured } from '../config/razorpay';
import { AppError } from '../middleware/errorHandler';
import {
  createPaymentOrder,
  finalizeCapturedPayment,
  processRazorpayWebhook,
  recordFailedPayment,
  signSimulatedPayment,
  verifyPaymentSignature,
} from '../services/payment.service';
import { evaluateCoupon, PROMO_COUPONS } from '../utils/coupons';

export const createOrderSchema = z.object({
  bookingId: z.string().uuid(),
});

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
  method: z.enum(['upi', 'card', 'netbanking']).optional(),
});

export const simulatePaymentSchema = z.object({
  orderId: z.string().min(1),
  outcome: z.enum(['success', 'fail']),
  method: z.enum(['upi', 'card', 'netbanking']).default('upi'),
});

export const applyCouponSchema = z.object({
  bookingId: z.string().uuid(),
  couponCode: z.string().trim().min(2).max(24),
});

export async function getPaymentConfigHandler(
  _req: Request,
  res: Response
): Promise<void> {
  res.json({
    success: true,
    data: {
      razorpayMode: isRazorpayConfigured() ? 'razorpay_test' : 'simulator_test',
      smtpConfigured: Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
      coupons: PROMO_COUPONS.map((c) => ({ code: c.code, description: c.description })),
    },
  });
}

export async function applyCouponHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { bookingId, couponCode } = req.body as z.infer<typeof applyCouponSchema>;
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { passengers: true },
    });
    if (!booking || booking.userId !== req.user!.userId) {
      throw new AppError('Booking not found.', 404);
    }
    if (booking.status !== BookingStatus.HOLD || !booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) {
      throw new AppError('Promo codes can only be applied while your seat hold is active.', 400);
    }

    // Recompute authoritative base subtotal from passenger seat fares (so applying twice doesn't double-discount!)
    const originalBase = Math.round(
      booking.passengers.reduce((s, p) => s + Number(p.seatFare), 0) * 100
    ) / 100;

    const evalResult = evaluateCoupon(couponCode, originalBase);
    if (!evalResult.valid) {
      throw new AppError(evalResult.message, 400, 'INVALID_COUPON');
    }

    const discountedBase = Math.round((originalBase - evalResult.discountRupees) * 100) / 100;
    const gstPercent = Number(booking.gstPercent);
    const gstAmount = Math.round(((discountedBase * gstPercent) / 100) * 100) / 100;
    const totalAmount = Math.round((discountedBase + gstAmount) * 100) / 100;

    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        baseSubtotal: discountedBase,
        gstAmount,
        totalAmount,
      },
    });

    res.json({
      success: true,
      message: `Promo ${evalResult.coupon.code} applied! You saved ₹${evalResult.discountRupees.toFixed(2)}.`,
      data: {
        couponCode: evalResult.coupon.code,
        discountRupees: evalResult.discountRupees,
        originalBase,
        baseSubtotal: discountedBase,
        gstPercent,
        gstAmount,
        totalAmount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createOrderHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { bookingId } = req.body as z.infer<typeof createOrderSchema>;
    const order = await createPaymentOrder(bookingId, req.user!.userId);
    res.status(201).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
}

export async function verifyPaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof verifyPaymentSchema>;
    const ok = verifyPaymentSignature(
      body.razorpay_order_id,
      body.razorpay_payment_id,
      body.razorpay_signature
    );

    if (!ok) {
      throw new AppError(
        'Payment signature verification failed.',
        400,
        'INVALID_SIGNATURE'
      );
    }

    const result = await finalizeCapturedPayment({
      razorpayOrderId: body.razorpay_order_id,
      razorpayPaymentId: body.razorpay_payment_id,
      razorpaySignature: body.razorpay_signature,
      method: body.method,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/** Test-mode simulator ONLY active when Razorpay test keys are not set in .env */
export async function simulatePaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (isRazorpayConfigured()) {
      throw new AppError('Simulator disabled when Razorpay test keys are configured.', 403);
    }
    const { orderId, outcome, method } = req.body as z.infer<typeof simulatePaymentSchema>;
    const paymentId = `pay_sim_${crypto.randomBytes(6).toString('hex')}`;

    if (outcome === 'fail') {
      await recordFailedPayment({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        failureCode: 'SIMULATED_DECLINE',
        failureReason: 'Test payment declined by user simulator.',
      });
      res.status(402).json({
        success: false,
        message: 'Payment failed (simulated decline). If your hold is still active, you can retry.',
        code: 'PAYMENT_FAILED',
      });
      return;
    }

    const sig = signSimulatedPayment(orderId, paymentId);
    const result = await finalizeCapturedPayment({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: sig,
      method,
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function webhookHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const eventId = String(
      req.headers['x-razorpay-event-id'] || `evt_${crypto.randomBytes(8).toString('hex')}`
    );
    const rawBody = req.body as Buffer;

    if (!Buffer.isBuffer(rawBody)) {
      throw new AppError('Webhook requires raw JSON body.', 400);
    }

    const result = await processRazorpayWebhook(rawBody, signature, eventId);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}
