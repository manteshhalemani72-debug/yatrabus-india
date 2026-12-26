import { Role } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import QRCode from 'qrcode';
import { prisma } from '../config/db';
import { AppError } from '../middleware/errorHandler';
import { formatDateIST, formatTimeIST } from '../utils/ist';
import { generateTicketPdfBuffer } from '../utils/pdfTicket';

async function loadAuthorizedBooking(bookingId: string, userId: string, role: Role) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      passengers: true,
      boardingPoint: true,
      droppingPoint: true,
      payments: { orderBy: { createdAt: 'desc' }, take: 3 },
      refunds: { orderBy: { createdAt: 'desc' } },
      review: true,
      schedule: {
        include: {
          bus: true,
          route: { include: { sourceCity: true, destCity: true } },
        },
      },
    },
  });

  if (!booking) throw new AppError('Booking not found.', 404);
  if (booking.userId !== userId && role !== Role.ADMIN) {
    throw new AppError('You do not have access to this ticket.', 403);
  }
  return booking;
}

export async function getTicketHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const b = await loadAuthorizedBooking(
      req.params.bookingId,
      req.user!.userId,
      req.user!.role
    );

    const qrDataUrl = b.qrPayload
      ? await QRCode.toDataURL(b.qrPayload, {
          width: 240,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
      : null;

    res.json({
      success: true,
      data: {
        ticket: {
          id: b.id,
          pnr: b.pnr,
          status: b.status,
          seatCount: b.seatCount,
          baseSubtotal: Number(b.baseSubtotal),
          gstPercent: Number(b.gstPercent),
          gstAmount: Number(b.gstAmount),
          totalAmount: Number(b.totalAmount),
          contactPhone: b.contactPhone,
          contactEmail: b.contactEmail,
          qrPayload: b.qrPayload,
          qrDataUrl,
          qrVerifiedAt: b.qrVerifiedAt?.toISOString() ?? null,
          emailSentAt: b.emailSentAt?.toISOString() ?? null,
          route: {
            from: b.schedule.route.sourceCity.name,
            fromCode: b.schedule.route.sourceCity.code,
            to: b.schedule.route.destCity.name,
            toCode: b.schedule.route.destCity.code,
            distanceKm: b.schedule.route.distanceKm,
            durationMins: b.schedule.route.durationMins,
          },
          bus: {
            operatorName: b.schedule.bus.operatorName,
            busName: b.schedule.bus.busName,
            busNumber: b.schedule.bus.busNumber,
            acType: b.schedule.bus.acType,
            category: b.schedule.bus.category,
          },
          departureAt: b.schedule.departureAt.toISOString(),
          arrivalAt: b.schedule.arrivalAt.toISOString(),
          departureDateIST: formatDateIST(b.schedule.departureAt),
          departureTimeIST: formatTimeIST(b.schedule.departureAt),
          arrivalDateIST: formatDateIST(b.schedule.arrivalAt),
          arrivalTimeIST: formatTimeIST(b.schedule.arrivalAt),
          boardingPoint: b.boardingPoint,
          droppingPoint: b.droppingPoint,
          passengers: b.passengers.map((p) => ({
            ...p,
            seatFare: Number(p.seatFare),
          })),
          payments: b.payments.map((p) => ({
            id: p.id,
            razorpayOrderId: p.razorpayOrderId,
            razorpayPaymentId: p.razorpayPaymentId,
            method: p.method,
            status: p.status,
            amountRupees: p.amountPaise / 100,
            paidAt: p.paidAt?.toISOString() ?? null,
          })),
          refunds: b.refunds.map((r) => ({
            id: r.id,
            razorpayRefundId: r.razorpayRefundId,
            reason: r.reason,
            refundPercent: Number(r.refundPercent),
            amountRupees: r.amountPaise / 100,
            status: r.status,
            processedAt: r.processedAt?.toISOString() ?? null,
          })),
          review: b.review,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function downloadTicketPdfHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const b = await loadAuthorizedBooking(
      req.params.bookingId,
      req.user!.userId,
      req.user!.role
    );

    if (!b.qrPayload) {
      throw new AppError('PDF e-ticket is available only for confirmed bookings.', 400);
    }

    const pdf = await generateTicketPdfBuffer({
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
      qrPayload: b.qrPayload,
      passengers: b.passengers.map((p) => ({
        seatNumber: p.seatNumber,
        name: p.name,
        age: p.age,
        gender: p.gender,
        seatFare: Number(p.seatFare),
      })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="YatraBus-${b.pnr}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}
