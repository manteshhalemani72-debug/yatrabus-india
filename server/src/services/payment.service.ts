import crypto from 'crypto';
import {
  AllocationStatus,
  BookingStatus,
  PaymentStatus,
  RefundStatus,
} from '@prisma/client';
import { prisma } from '../config/db';
import { sendEmail } from '../config/mailer';
import {
  getPaymentSigningSecret,
  getRazorpayClient,
  getWebhookSigningSecret,
  isRazorpayConfigured,
} from '../config/razorpay';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { emitBookingUpdate, emitSeatUpdate } from '../socket/seatSocket';
import {
  buildBookingConfirmationEmailHtml,
  buildLatePaymentRefundEmailHtml,
} from '../utils/emailTemplates';
import { generateTicketPdfBuffer } from '../utils/pdfTicket';
import { signQrPayload } from '../utils/pnr';

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Creates a Razorpay test order (or simulated test order when keys are blank) */
export async function createPaymentOrder(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      schedule: { include: { bus: true, route: { include: { sourceCity: true, destCity: true } } } },
    },
  });

  if (!booking || booking.userId !== userId) {
    throw new AppError('Booking not found.', 404);
  }
  if (booking.status === BookingStatus.CONFIRMED) {
    throw new AppError('This booking is already paid and confirmed.', 400);
  }
  if (booking.status !== BookingStatus.HOLD) {
    throw new AppError(
      'Your seat hold is no longer active. Please select seats again.',
      410,
      'HOLD_EXPIRED'
    );
  }
  if (!booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) {
    throw new AppError(
      'Your 5-minute seat hold has expired. Please select seats again.',
      410,
      'HOLD_EXPIRED'
    );
  }

  // Amount ALWAYS computed from authoritative DB record
  const amountPaise = Math.round(Number(booking.totalAmount) * 100);
  const razorpay = getRazorpayClient();

  let orderId: string;
  let mode: 'razorpay_test' | 'simulator_test';

  if (razorpay) {
    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: booking.pnr,
      notes: {
        bookingId: booking.id,
        pnr: booking.pnr,
        userId,
      },
    });
    orderId = order.id;
    mode = 'razorpay_test';
  } else {
    orderId = `order_sim_${crypto.randomBytes(6).toString('hex')}`;
    mode = 'simulator_test';
  }

  const payment = await prisma.payment.create({
    data: {
      bookingId: booking.id,
      razorpayOrderId: orderId,
      amountPaise,
      currency: 'INR',
      status: PaymentStatus.CREATED,
    },
  });

  return {
    mode,
    keyId: razorpay ? env.RAZORPAY_KEY_ID : null,
    orderId: payment.razorpayOrderId,
    amountPaise,
    currency: 'INR',
    pnr: booking.pnr,
    holdExpiresAt: booking.holdExpiresAt.toISOString(),
    routeLabel: `${booking.schedule.route.sourceCity.name} → ${booking.schedule.route.destCity.name}`,
    contact: {
      email: booking.contactEmail,
      phone: booking.contactPhone,
    },
  };
}

/** Verifies HMAC-SHA256 signature for Razorpay checkout OR simulator test mode */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const expected = crypto
    .createHmac('sha256', getPaymentSigningSecret())
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

/** Helper used by simulator endpoint ONLY when real Razorpay keys are absent */
export function signSimulatedPayment(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', getPaymentSigningSecret())
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

/** Triggers a Razorpay test refund (or simulated refund ref in simulator mode) */
export async function issueRefund(params: {
  bookingId: string;
  paymentId: string;
  razorpayPaymentId: string | null;
  amountPaise: number;
  refundPercent: number;
  reason: string;
}) {
  const razorpay = getRazorpayClient();
  let razorpayRefundId: string | null = null;
  let status: RefundStatus = RefundStatus.INITIATED;
  let failureReason: string | null = null;

  if (params.amountPaise <= 0) {
    return prisma.refund.create({
      data: {
        bookingId: params.bookingId,
        paymentId: params.paymentId,
        reason: params.reason,
        refundPercent: params.refundPercent,
        amountPaise: 0,
        status: RefundStatus.PROCESSED,
        processedAt: new Date(),
      },
    });
  }

  if (razorpay && params.razorpayPaymentId && !params.razorpayPaymentId.startsWith('pay_sim_')) {
    try {
      const r = await razorpay.payments.refund(params.razorpayPaymentId, {
        amount: params.amountPaise,
        notes: { bookingId: params.bookingId, reason: params.reason },
      });
      razorpayRefundId = r.id;
      status = r.status === 'processed' ? RefundStatus.PROCESSED : RefundStatus.INITIATED;
    } catch (err) {
      status = RefundStatus.FAILED;
      failureReason = (err as Error).message || 'Razorpay refund API error';
    }
  } else {
    razorpayRefundId = `rfnd_sim_${crypto.randomBytes(6).toString('hex')}`;
    status = RefundStatus.PROCESSED;
  }

  return prisma.refund.create({
    data: {
      bookingId: params.bookingId,
      paymentId: params.paymentId,
      razorpayRefundId,
      reason: params.reason,
      refundPercent: params.refundPercent,
      amountPaise: params.amountPaise,
      status,
      failureReason,
      processedAt: status === RefundStatus.PROCESSED ? new Date() : null,
    },
  });
}

/**
 * Idempotently finalizes a captured payment (safe for both checkout verify & webhook).
 * Handles late payments arriving AFTER hold expiry:
 *  - If seats are still free -> re-acquires & confirms booking!
 *  - If seats were taken -> marks LATE_PAYMENT_CONFLICT & auto-refunds 100%!
 */
export async function finalizeCapturedPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  method?: string;
}) {
  const outcome = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
      include: {
        booking: {
          include: {
            passengers: true,
            boardingPoint: true,
            droppingPoint: true,
            schedule: {
              include: {
                bus: true,
                route: { include: { sourceCity: true, destCity: true } },
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new AppError('Payment order not found.', 404);
    }

    const booking = payment.booking;

    // Already confirmed idempotently
    if (booking.status === BookingStatus.CONFIRMED && payment.status === PaymentStatus.CAPTURED) {
      return { kind: 'ALREADY_CONFIRMED' as const, booking, payment };
    }

    // Already flagged as late conflict idempotently
    if (booking.status === BookingStatus.LATE_PAYMENT_CONFLICT) {
      return { kind: 'ALREADY_CONFLICT' as const, booking, payment };
    }

    // Lock the Schedule row to guarantee zero double-booking
    await tx.$queryRaw`
      SELECT id FROM "Schedule" WHERE id = ${booking.scheduleId} FOR UPDATE
    `;

    const now = new Date();
    const seatIds = booking.passengers.map((p) => p.busSeatId);

    // Clear expired holds by others on this schedule
    const expiredOthers = await tx.seatAllocation.findMany({
      where: {
        scheduleId: booking.scheduleId,
        status: AllocationStatus.HELD,
        holdExpiresAt: { lte: now },
        bookingId: { not: booking.id },
      },
      select: { id: true, bookingId: true },
    });
    if (expiredOthers.length > 0) {
      await tx.seatAllocation.deleteMany({
        where: { id: { in: expiredOthers.map((e) => e.id) } },
      });
      await tx.booking.updateMany({
        where: {
          id: { in: Array.from(new Set(expiredOthers.map((e) => e.bookingId))) },
          status: BookingStatus.HOLD,
        },
        data: { status: BookingStatus.EXPIRED },
      });
    }

    // Check if any requested seat is currently held/booked by ANOTHER booking
    const takenByOther = await tx.seatAllocation.findMany({
      where: {
        scheduleId: booking.scheduleId,
        busSeatId: { in: seatIds },
        bookingId: { not: booking.id },
      },
      include: { busSeat: { select: { seatNumber: true } } },
    });

    // Save captured payment details
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature ?? payment.razorpaySignature,
        method: params.method ?? payment.method ?? 'upi',
        status: PaymentStatus.CAPTURED,
        paidAt: now,
      },
    });

    // CASE B: Late payment conflict — DO NOT DOUBLE BOOK!
    if (takenByOther.length > 0) {
      const updatedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.LATE_PAYMENT_CONFLICT,
          holdExpiresAt: null,
        },
        include: {
          passengers: true,
          boardingPoint: true,
          droppingPoint: true,
          schedule: {
            include: {
              bus: true,
              route: { include: { sourceCity: true, destCity: true } },
            },
          },
        },
      });
      return {
        kind: 'LATE_CONFLICT' as const,
        booking: updatedBooking,
        payment: updatedPayment,
        conflictedSeats: takenByOther.map((t) => t.busSeat.seatNumber),
      };
    }

    // CASE A: Seats are still held by us OR still free after expiry -> confirm!
    const existingOurs = await tx.seatAllocation.findMany({
      where: { bookingId: booking.id },
      select: { busSeatId: true },
    });
    const existingSet = new Set(existingOurs.map((e) => e.busSeatId));

    // Promote existing allocations
    if (existingOurs.length > 0) {
      await tx.seatAllocation.updateMany({
        where: { bookingId: booking.id },
        data: { status: AllocationStatus.BOOKED, holdExpiresAt: null },
      });
    }

    // Re-create any allocations that were swept after expiry
    const missingSeatIds = seatIds.filter((id) => !existingSet.has(id));
    if (missingSeatIds.length > 0) {
      await tx.seatAllocation.createMany({
        data: missingSeatIds.map((busSeatId) => ({
          scheduleId: booking.scheduleId,
          busSeatId,
          bookingId: booking.id,
          userId: booking.userId,
          status: AllocationStatus.BOOKED,
          holdExpiresAt: null,
        })),
      });
    }

    const qrPayload = signQrPayload(booking.pnr, booking.id, booking.scheduleId);

    const confirmedBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONFIRMED,
        holdExpiresAt: null,
        qrPayload,
      },
      include: {
        passengers: true,
        boardingPoint: true,
        droppingPoint: true,
        schedule: {
          include: {
            bus: true,
            route: { include: { sourceCity: true, destCity: true } },
          },
        },
      },
    });

    return {
      kind: 'CONFIRMED' as const,
      booking: confirmedBooking,
      payment: updatedPayment,
      wasLateReacquired: booking.status === BookingStatus.EXPIRED,
      seatIds,
    };
  });

  // Post-commit side effects (Socket.io, refunds, PDF + email)
  if (outcome.kind === 'ALREADY_CONFIRMED' || outcome.kind === 'ALREADY_CONFLICT') {
    return {
      status: outcome.booking.status,
      bookingId: outcome.booking.id,
      pnr: outcome.booking.pnr,
      emailPreviewUrl: null,
      refund: null,
    };
  }

  if (outcome.kind === 'LATE_CONFLICT') {
    const refund = await issueRefund({
      bookingId: outcome.booking.id,
      paymentId: outcome.payment.id,
      razorpayPaymentId: outcome.payment.razorpayPaymentId,
      amountPaise: outcome.payment.amountPaise,
      refundPercent: 100,
      reason: 'LATE_PAYMENT_CONFLICT',
    });

    if (refund.status === RefundStatus.PROCESSED) {
      await prisma.payment.update({
        where: { id: outcome.payment.id },
        data: { status: PaymentStatus.REFUNDED },
      });
    }

    const emailRes = await sendEmail({
      to: outcome.booking.contactEmail,
      subject: `YatraBus Refund Initiated — PNR ${outcome.booking.pnr}`,
      html: buildLatePaymentRefundEmailHtml({
        pnr: outcome.booking.pnr,
        amountRupees: outcome.payment.amountPaise / 100,
        refundId: refund.razorpayRefundId ?? refund.id,
      }),
    });

    emitBookingUpdate(outcome.booking.userId, {
      bookingId: outcome.booking.id,
      status: BookingStatus.LATE_PAYMENT_CONFLICT,
      refundId: refund.razorpayRefundId,
    });

    return {
      status: BookingStatus.LATE_PAYMENT_CONFLICT,
      bookingId: outcome.booking.id,
      pnr: outcome.booking.pnr,
      conflictedSeats: outcome.conflictedSeats,
      emailPreviewUrl: emailRes.previewUrl,
      refund: {
        id: refund.id,
        razorpayRefundId: refund.razorpayRefundId,
        status: refund.status,
        amountRupees: refund.amountPaise / 100,
      },
    };
  }

  // CONFIRMED!
  emitSeatUpdate({
    scheduleId: outcome.booking.scheduleId,
    seatIds: outcome.seatIds,
    action: 'BOOKED',
    userId: outcome.booking.userId,
  });
  emitBookingUpdate(outcome.booking.userId, {
    bookingId: outcome.booking.id,
    status: BookingStatus.CONFIRMED,
    pnr: outcome.booking.pnr,
  });

  // Generate PDF & send confirmation email asynchronously-safe
  let emailPreviewUrl: string | null = null;
  try {
    const b = outcome.booking;
    const pdfBuffer = await generateTicketPdfBuffer({
      pnr: b.pnr,
      status: b.status,
      operatorName: b.schedule.bus.operatorName,
      busName: b.schedule.bus.busName,
      busNumber: b.schedule.bus.busNumber,
      acType: b.schedule.bus.acType,
      category: b.schedule.bus.category,
      fromCity: b.schedule.route.sourceCity.name,
      toCity: b.schedule.route.destCity.name,
      departureAt: b.schedule.departureAt,
      arrivalAt: b.schedule.arrivalAt,
      boardingName: b.boardingPoint?.name,
      boardingLandmark: b.boardingPoint?.landmark,
      droppingName: b.droppingPoint?.name,
      droppingLandmark: b.droppingPoint?.landmark,
      contactPhone: b.contactPhone,
      contactEmail: b.contactEmail,
      baseSubtotal: Number(b.baseSubtotal),
      gstPercent: Number(b.gstPercent),
      gstAmount: Number(b.gstAmount),
      totalAmount: Number(b.totalAmount),
      qrPayload: b.qrPayload!,
      passengers: b.passengers.map((p) => ({
        seatNumber: p.seatNumber,
        name: p.name,
        age: p.age,
        gender: p.gender,
        seatFare: Number(p.seatFare),
      })),
    });

    const mailResult = await sendEmail({
      to: b.contactEmail,
      subject: `YatraBus Ticket Confirmed — PNR ${b.pnr} (${b.schedule.route.sourceCity.name} → ${b.schedule.route.destCity.name})`,
      html: buildBookingConfirmationEmailHtml({
        pnr: b.pnr,
        passengerLead: b.passengers[0]?.name ?? 'Traveller',
        fromCity: b.schedule.route.sourceCity.name,
        toCity: b.schedule.route.destCity.name,
        departureAt: b.schedule.departureAt,
        operatorName: b.schedule.bus.operatorName,
        seats: b.passengers.map((p) => p.seatNumber),
        totalAmount: Number(b.totalAmount),
        gstPercent: Number(b.gstPercent),
      }),
      attachments: [
        {
          filename: `YatraBus-${b.pnr}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    emailPreviewUrl = mailResult.previewUrl;
    if (mailResult.sent) {
      await prisma.booking.update({
        where: { id: b.id },
        data: { emailSentAt: new Date() },
      });
    }
  } catch (err) {
    console.error('⚠️ Ticket PDF/email post-booking step error:', err);
  }

  return {
    status: BookingStatus.CONFIRMED,
    bookingId: outcome.booking.id,
    pnr: outcome.booking.pnr,
    wasLateReacquired: outcome.wasLateReacquired,
    emailPreviewUrl,
    refund: null,
  };
}

export async function recordFailedPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  failureCode?: string;
  failureReason?: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: params.razorpayOrderId },
  });
  if (!payment) return null;

  return prisma.payment.update({
    where: { id: payment.id },
    data: {
      ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
      status: PaymentStatus.FAILED,
      failureCode: params.failureCode ?? 'PAYMENT_FAILED',
      failureReason: params.failureReason ?? 'Payment was declined or cancelled.',
    },
  });
}

/** Verifies raw-body Razorpay webhook signature and enforces idempotency */
export async function processRazorpayWebhook(
  rawBody: Buffer,
  signature: string,
  eventId: string
) {
  const expected = crypto
    .createHmac('sha256', getWebhookSigningSecret())
    .update(rawBody)
    .digest('hex');

  if (!signature || !timingSafeHexEqual(expected, signature)) {
    throw new AppError('Invalid webhook signature.', 401, 'INVALID_WEBHOOK_SIG');
  }

  const parsed = JSON.parse(rawBody.toString('utf8')) as {
    event: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          method?: string;
          error_code?: string;
          error_description?: string;
        };
      };
      refund?: {
        entity?: { id?: string; status?: string };
      };
    };
  };

  // Idempotency check
  const existingLog = await prisma.paymentWebhookLog.findUnique({
    where: { eventId },
  });
  if (existingLog?.processed) {
    return { duplicate: true, event: parsed.event };
  }

  await prisma.paymentWebhookLog.upsert({
    where: { eventId },
    update: {},
    create: {
      eventId,
      eventType: parsed.event,
      payload: parsed as object,
      processed: false,
    },
  });

  try {
    if (parsed.event === 'payment.captured') {
      const entity = parsed.payload?.payment?.entity;
      if (entity?.order_id && entity?.id) {
        await finalizeCapturedPayment({
          razorpayOrderId: entity.order_id,
          razorpayPaymentId: entity.id,
          method: entity.method,
        });
      }
    } else if (parsed.event === 'payment.failed') {
      const entity = parsed.payload?.payment?.entity;
      if (entity?.order_id) {
        await recordFailedPayment({
          razorpayOrderId: entity.order_id,
          razorpayPaymentId: entity.id,
          failureCode: entity.error_code,
          failureReason: entity.error_description,
        });
      }
    } else if (parsed.event === 'refund.processed') {
      const refundEntity = parsed.payload?.refund?.entity;
      if (refundEntity?.id) {
        await prisma.refund.updateMany({
          where: { razorpayRefundId: refundEntity.id },
          data: { status: RefundStatus.PROCESSED, processedAt: new Date() },
        });
      }
    }

    await prisma.paymentWebhookLog.update({
      where: { eventId },
      data: { processed: true },
    });

    return { duplicate: false, event: parsed.event };
  } catch (err) {
    await prisma.paymentWebhookLog.update({
      where: { eventId },
      data: { error: (err as Error).message },
    });
    throw err;
  }
}
