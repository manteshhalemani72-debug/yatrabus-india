import {
  AllocationStatus,
  BookingStatus,
  PaymentStatus,
  RefundStatus,
} from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AppError } from '../middleware/errorHandler';
import { issueRefund } from '../services/payment.service';
import { emitSeatUpdate } from '../socket/seatSocket';
import { formatDateIST, formatTimeIST } from '../utils/ist';
import { calculateCancellationRefund } from '../utils/refund';

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(200).optional().default('Change of travel plans'),
});

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export async function getMyBookingsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const now = new Date();
    const bookings = await prisma.booking.findMany({
      where: {
        userId: req.user!.userId,
        status: { not: BookingStatus.EXPIRED },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        passengers: true,
        boardingPoint: true,
        droppingPoint: true,
        refunds: { orderBy: { createdAt: 'desc' }, take: 1 },
        review: true,
        schedule: {
          include: {
            bus: {
              select: {
                id: true,
                operatorName: true,
                busName: true,
                busNumber: true,
                acType: true,
                category: true,
              },
            },
            route: {
              include: {
                sourceCity: { select: { name: true, code: true } },
                destCity: { select: { name: true, code: true } },
              },
            },
          },
        },
      },
    });

    const formatted = bookings.map((b) => {
      const isPast = b.schedule.departureAt <= now;
      const canReview =
        b.status === BookingStatus.CONFIRMED &&
        !b.review &&
        (isPast || Boolean(b.qrVerifiedAt));

      let tab: 'UPCOMING' | 'COMPLETED' | 'CANCELLED' = 'UPCOMING';
      if (
        b.status === BookingStatus.CANCELLED ||
        b.status === BookingStatus.LATE_PAYMENT_CONFLICT ||
        b.status === BookingStatus.FAILED
      ) {
        tab = 'CANCELLED';
      } else if (b.status === BookingStatus.CONFIRMED && (isPast || b.qrVerifiedAt)) {
        tab = 'COMPLETED';
      }

      return {
        id: b.id,
        pnr: b.pnr,
        status: b.status,
        tab,
        canCancel: b.status === BookingStatus.CONFIRMED && !isPast,
        canReview,
        seatCount: b.seatCount,
        baseSubtotal: Number(b.baseSubtotal),
        gstPercent: Number(b.gstPercent),
        gstAmount: Number(b.gstAmount),
        totalAmount: Number(b.totalAmount),
        qrVerifiedAt: b.qrVerifiedAt?.toISOString() ?? null,
        cancelledAt: b.cancelledAt?.toISOString() ?? null,
        cancelReason: b.cancelReason,
        departureAt: b.schedule.departureAt.toISOString(),
        departureDateIST: formatDateIST(b.schedule.departureAt),
        departureTimeIST: formatTimeIST(b.schedule.departureAt),
        arrivalDateIST: formatDateIST(b.schedule.arrivalAt),
        arrivalTimeIST: formatTimeIST(b.schedule.arrivalAt),
        route: {
          from: b.schedule.route.sourceCity.name,
          fromCode: b.schedule.route.sourceCity.code,
          to: b.schedule.route.destCity.name,
          toCode: b.schedule.route.destCity.code,
        },
        bus: b.schedule.bus,
        boardingPoint: b.boardingPoint,
        droppingPoint: b.droppingPoint,
        seats: b.passengers.map((p) => p.seatNumber),
        refund: b.refunds[0]
          ? {
              id: b.refunds[0].id,
              razorpayRefundId: b.refunds[0].razorpayRefundId,
              refundPercent: Number(b.refunds[0].refundPercent),
              amountRupees: b.refunds[0].amountPaise / 100,
              status: b.refunds[0].status,
            }
          : null,
        review: b.review,
      };
    });

    res.json({ success: true, data: { bookings: formatted } });
  } catch (err) {
    next(err);
  }
}

export async function getRefundPreviewHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: req.params.bookingId },
      include: { schedule: true },
    });
    if (!booking || booking.userId !== req.user!.userId) {
      throw new AppError('Booking not found.', 404);
    }
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new AppError('Only confirmed bookings can be cancelled.', 400);
    }

    const cfg = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    const preview = calculateCancellationRefund(
      booking.schedule.departureAt,
      Number(booking.totalAmount),
      cfg?.refundRulesJson
    );

    res.json({
      success: true,
      data: {
        pnr: booking.pnr,
        totalPaid: Number(booking.totalAmount),
        ...preview,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { reason } = req.body as z.infer<typeof cancelBookingSchema>;
    const bookingId = req.params.bookingId;

    const txResult = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          schedule: true,
          allocations: true,
          payments: {
            where: { status: PaymentStatus.CAPTURED },
            orderBy: { paidAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!booking || booking.userId !== req.user!.userId) {
        throw new AppError('Booking not found.', 404);
      }
      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new AppError('Only confirmed bookings can be cancelled.', 400);
      }
      if (booking.schedule.departureAt <= new Date()) {
        throw new AppError('Cannot cancel a trip that has already departed.', 400);
      }

      const cfg = await tx.systemConfig.findUnique({ where: { id: 1 } });
      const calc = calculateCancellationRefund(
        booking.schedule.departureAt,
        Number(booking.totalAmount),
        cfg?.refundRulesJson
      );

      const freedSeatIds = booking.allocations.map((a) => a.busSeatId);

      // Free seats atomically
      await tx.seatAllocation.deleteMany({
        where: { bookingId: booking.id, status: AllocationStatus.BOOKED },
      });

      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason: reason,
        },
      });

      return {
        booking: updated,
        payment: booking.payments[0] ?? null,
        calc,
        freedSeatIds,
      };
    });

    // Release seats live on Socket.io
    if (txResult.freedSeatIds.length > 0) {
      emitSeatUpdate({
        scheduleId: txResult.booking.scheduleId,
        seatIds: txResult.freedSeatIds,
        action: 'RELEASED',
      });
    }

    // Issue refund via Razorpay test API (or simulator)
    let refund = null;
    if (txResult.payment) {
      refund = await issueRefund({
        bookingId: txResult.booking.id,
        paymentId: txResult.payment.id,
        razorpayPaymentId: txResult.payment.razorpayPaymentId,
        amountPaise: txResult.calc.refundAmountPaise,
        refundPercent: txResult.calc.refundPercent,
        reason: 'USER_CANCELLATION',
      });
      if (refund.status === RefundStatus.PROCESSED && txResult.calc.refundAmountPaise > 0) {
        await prisma.payment.update({
          where: { id: txResult.payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });
      }
    }

    res.json({
      success: true,
      message: `Booking cancelled. Refund: ${txResult.calc.refundPercent}% (₹${txResult.calc.refundAmountRupees.toFixed(2)}).`,
      data: {
        bookingId: txResult.booking.id,
        status: txResult.booking.status,
        ...txResult.calc,
        refund: refund
          ? {
              id: refund.id,
              razorpayRefundId: refund.razorpayRefundId,
              status: refund.status,
              amountRupees: refund.amountPaise / 100,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function submitReviewHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { rating, comment } = req.body as z.infer<typeof reviewSchema>;
    const bookingId = req.params.bookingId;

    const review = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { schedule: { include: { bus: true } }, review: true },
      });

      if (!booking || booking.userId !== req.user!.userId) {
        throw new AppError('Booking not found.', 404);
      }
      if (booking.status !== BookingStatus.CONFIRMED) {
        throw new AppError('Only confirmed journeys can be rated.', 400);
      }
      if (booking.review) {
        throw new AppError('You have already rated this journey.', 409);
      }
      if (booking.schedule.departureAt > new Date() && !booking.qrVerifiedAt) {
        throw new AppError(
          'You can rate this bus after departure or once your QR ticket is verified.',
          400
        );
      }

      const created = await tx.review.create({
        data: {
          bookingId: booking.id,
          userId: req.user!.userId,
          rating,
          comment: comment || null,
        },
      });

      // Recompute running average rating on Bus
      const bus = booking.schedule.bus;
      const newCount = bus.ratingCount + 1;
      const newAvg =
        Math.round(((Number(bus.ratingAvg) * bus.ratingCount + rating) / newCount) * 100) /
        100;

      await tx.bus.update({
        where: { id: bus.id },
        data: { ratingAvg: newAvg, ratingCount: newCount },
      });

      return created;
    });

    res.status(201).json({
      success: true,
      message: 'Thanks for rating your journey!',
      data: { review },
    });
  } catch (err) {
    next(err);
  }
}
