import { Gender } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  getScheduleSeatMap,
  holdSeatsTransaction,
  releaseHold,
  updateHoldDetails,
} from '../services/booking.service';
import { normalizeIndianPhone } from '../utils/ist';

const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizeIndianPhone(val) ?? val)
  .refine((val) => /^\+91[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number (+91).',
  });

const passengerItemSchema = z.object({
  busSeatId: z.string().uuid(),
  name: z.string().trim().min(2, 'Passenger name is required.').max(60),
  age: z.coerce.number().int().min(1).max(110),
  gender: z.nativeEnum(Gender),
});

export const holdSeatsSchema = z.object({
  scheduleId: z.string().uuid(),
  seatIds: z.array(z.string().uuid()).min(1, 'Select at least 1 seat.').max(6),
  boardingPointId: z.string().uuid().optional(),
  droppingPointId: z.string().uuid().optional(),
  contactPhone: phoneSchema.optional(),
  contactEmail: z.string().trim().toLowerCase().email().optional(),
  passengers: z.array(passengerItemSchema).optional(),
});

export const updateHoldDetailsSchema = z.object({
  boardingPointId: z.string().uuid('Select a boarding point.'),
  droppingPointId: z.string().uuid('Select a dropping point.'),
  contactPhone: phoneSchema,
  contactEmail: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  passengers: z.array(passengerItemSchema).min(1),
});

export async function getSeatMapHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getScheduleSeatMap(req.params.scheduleId, req.user?.userId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function holdSeatsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof holdSeatsSchema>;
    const booking = await holdSeatsTransaction({
      userId: req.user!.userId,
      scheduleId: body.scheduleId,
      seatIds: body.seatIds,
      boardingPointId: body.boardingPointId,
      droppingPointId: body.droppingPointId,
      contactPhone: body.contactPhone ?? '+919999999999',
      contactEmail: body.contactEmail ?? req.user!.email,
      passengers: body.passengers,
    });

    res.status(201).json({
      success: true,
      message: `${booking.seatCount} seat(s) held for 5 minutes!`,
      data: {
        booking: {
          ...booking,
          baseSubtotal: Number(booking.baseSubtotal),
          gstPercent: Number(booking.gstPercent),
          gstAmount: Number(booking.gstAmount),
          totalAmount: Number(booking.totalAmount),
          passengers: booking.passengers.map((p) => ({
            ...p,
            seatFare: Number(p.seatFare),
          })),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateHoldDetailsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof updateHoldDetailsSchema>;
    const updated = await updateHoldDetails(req.params.bookingId, req.user!.userId, body);
    res.json({
      success: true,
      message: 'Passenger details and boarding points saved.',
      data: {
        booking: {
          ...updated,
          baseSubtotal: Number(updated.baseSubtotal),
          gstPercent: Number(updated.gstPercent),
          gstAmount: Number(updated.gstAmount),
          totalAmount: Number(updated.totalAmount),
          passengers: updated.passengers.map((p) => ({
            ...p,
            seatFare: Number(p.seatFare),
          })),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function releaseHoldHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await releaseHold(req.params.bookingId, req.user!.userId);
    res.json({ success: true, message: 'Seat hold released.' });
  } catch (err) {
    next(err);
  }
}
