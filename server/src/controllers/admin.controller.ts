import {
  AcType,
  BookingStatus,
  BusCategory,
  PointType,
  ScheduleStatus,
} from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AppError } from '../middleware/errorHandler';
import { formatDateIST, formatTimeIST } from '../utils/ist';
import { verifyQrPayload } from '../utils/pnr';
import { generateSeatLayout } from '../utils/seatLayouts';

// ─── Schemas ──────────────────────────────────────────────

export const createBusSchema = z.object({
  operatorName: z.string().trim().min(2).max(80),
  busNumber: z.string().trim().min(4).max(20).toUpperCase(),
  busName: z.string().trim().min(2).max(80),
  acType: z.nativeEnum(AcType),
  category: z.nativeEnum(BusCategory),
  layoutCode: z.enum(['2+1_SLEEPER', '2+2_SEATER', '2+1_HYBRID']),
  amenities: z.array(z.string().trim().min(1)).optional().default(['Charging Point', 'GPS Tracking']),
});

export const createRouteSchema = z.object({
  sourceCityId: z.string().uuid(),
  destCityId: z.string().uuid(),
  distanceKm: z.coerce.number().int().min(10).max(3000),
  durationMins: z.coerce.number().int().min(30).max(3000),
  baseFare: z.coerce.number().min(50).max(10000),
});

export const createScheduleSchema = z.object({
  busId: z.string().uuid(),
  routeId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departureTime: z.string().regex(/^\d{2}:\d{2}$/), // HH:mm IST
  baseFare: z.coerce.number().min(50).max(15000),
  repeatDays: z.coerce.number().int().min(1).max(30).optional().default(1),
});

export const updateScheduleSchema = z.object({
  baseFare: z.coerce.number().min(50).max(15000).optional(),
  status: z.nativeEnum(ScheduleStatus).optional(),
});

export const verifyTicketSchema = z.object({
  code: z.string().trim().min(4, 'Enter a PNR or paste a QR payload.'),
});

export const updateSettingsSchema = z.object({
  acGstPercent: z.coerce.number().min(0).max(28),
  nonAcGstPercent: z.coerce.number().min(0).max(28),
  seatHoldMinutes: z.coerce.number().int().min(1).max(30),
  maxSeatsPerUser: z.coerce.number().int().min(1).max(10),
  refundRulesJson: z.array(
    z.object({
      minHoursBefore: z.coerce.number().min(0),
      percent: z.coerce.number().min(0).max(100),
    })
  ).min(1),
});

// ─── Analytics Dashboard ──────────────────────────────────

export async function getAdminDashboardHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [
      confirmedBookings,
      cancelledCount,
      conflictCount,
      totalBuses,
      totalRoutes,
      activeSchedules,
      totalRefundsAgg,
      recentBookings,
    ] = await Promise.all([
      prisma.booking.findMany({
        where: { status: BookingStatus.CONFIRMED },
        include: {
          schedule: {
            include: {
              bus: { select: { totalSeats: true, acType: true } },
              route: {
                include: {
                  sourceCity: { select: { name: true, code: true } },
                  destCity: { select: { name: true, code: true } },
                },
              },
            },
          },
        },
      }),
      prisma.booking.count({ where: { status: BookingStatus.CANCELLED } }),
      prisma.booking.count({ where: { status: BookingStatus.LATE_PAYMENT_CONFLICT } }),
      prisma.bus.count({ where: { isActive: true } }),
      prisma.route.count({ where: { isActive: true } }),
      prisma.schedule.count({ where: { status: ScheduleStatus.ACTIVE, departureAt: { gte: new Date() } } }),
      prisma.refund.aggregate({ _sum: { amountPaise: true } }),
      prisma.booking.findMany({
        where: { status: { in: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.LATE_PAYMENT_CONFLICT] } },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          user: { select: { fullName: true, email: true } },
          schedule: {
            include: {
              route: {
                include: {
                  sourceCity: { select: { name: true } },
                  destCity: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const totalRevenue = confirmedBookings.reduce((s, b) => s + Number(b.totalAmount), 0);
    const totalGstCollected = confirmedBookings.reduce((s, b) => s + Number(b.gstAmount), 0);
    const totalSeatsSold = confirmedBookings.reduce((s, b) => s + b.seatCount, 0);

    // Compute occupancy across schedules that have at least 1 seat booked
    const touchedScheduleIds = Array.from(new Set(confirmedBookings.map((b) => b.scheduleId)));
    let capacitySeats = 0;
    const seenCap = new Set<string>();
    for (const b of confirmedBookings) {
      if (!seenCap.has(b.scheduleId)) {
        seenCap.add(b.scheduleId);
        capacitySeats += b.schedule.bus.totalSeats;
      }
    }
    const occupancyRate =
      capacitySeats > 0 ? Math.round((totalSeatsSold / capacitySeats) * 1000) / 10 : 0;

    // Popular routes aggregation
    const routeStats = new Map<string, { route: string; bookings: number; seats: number; revenue: number }>();
    const dayStats = new Map<string, { date: string; revenue: number; bookings: number }>();

    for (const b of confirmedBookings) {
      const rKey = `${b.schedule.route.sourceCity.code} → ${b.schedule.route.destCity.code}`;
      const existingR = routeStats.get(rKey) ?? { route: rKey, bookings: 0, seats: 0, revenue: 0 };
      existingR.bookings += 1;
      existingR.seats += b.seatCount;
      existingR.revenue = Math.round((existingR.revenue + Number(b.totalAmount)) * 100) / 100;
      routeStats.set(rKey, existingR);

      const dKey = formatDateIST(b.createdAt);
      const existingD = dayStats.get(dKey) ?? { date: dKey, revenue: 0, bookings: 0 };
      existingD.revenue = Math.round((existingD.revenue + Number(b.totalAmount)) * 100) / 100;
      existingD.bookings += 1;
      dayStats.set(dKey, existingD);
    }

    const popularRoutes = Array.from(routeStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const revenueSeries = Array.from(dayStats.values()).slice(-10);

    res.json({
      success: true,
      data: {
        kpis: {
          totalRevenue: Math.round(totalRevenue * 100) / 100,
          totalGstCollected: Math.round(totalGstCollected * 100) / 100,
          confirmedBookings: confirmedBookings.length,
          totalSeatsSold,
          occupancyRate,
          activeBuses: totalBuses,
          activeRoutes: totalRoutes,
          activeSchedules,
          cancelledCount,
          conflictCount,
          touchedSchedulesCount: touchedScheduleIds.length,
          totalRefunded: (totalRefundsAgg._sum.amountPaise ?? 0) / 100,
        },
        popularRoutes,
        revenueSeries,
        recentBookings: recentBookings.map((b) => ({
          id: b.id,
          pnr: b.pnr,
          status: b.status,
          passenger: b.user.fullName,
          route: `${b.schedule.route.sourceCity.name} → ${b.schedule.route.destCity.name}`,
          seatCount: b.seatCount,
          totalAmount: Number(b.totalAmount),
          createdAtIST: `${formatDateIST(b.createdAt)} ${formatTimeIST(b.createdAt)}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── Fleet, Routes & Schedules CRUD ───────────────────────

export async function listAdminFleetHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const [buses, routes, cities, schedules] = await Promise.all([
      prisma.bus.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.route.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          sourceCity: { select: { name: true, code: true } },
          destCity: { select: { name: true, code: true } },
        },
      }),
      prisma.city.findMany({ orderBy: { name: 'asc' } }),
      prisma.schedule.findMany({
        where: { departureAt: { gte: new Date() } },
        orderBy: { departureAt: 'asc' },
        take: 40,
        include: {
          bus: { select: { operatorName: true, busNumber: true, acType: true } },
          route: {
            include: {
              sourceCity: { select: { name: true, code: true } },
              destCity: { select: { name: true, code: true } },
            },
          },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        buses: buses.map((b) => ({ ...b, ratingAvg: Number(b.ratingAvg) })),
        routes: routes.map((r) => ({ ...r, baseFare: Number(r.baseFare) })),
        cities,
        schedules: schedules.map((s) => ({
          id: s.id,
          status: s.status,
          baseFare: Number(s.baseFare),
          departureDateIST: formatDateIST(s.departureAt),
          departureTimeIST: formatTimeIST(s.departureAt),
          busLabel: `${s.bus.operatorName} (${s.bus.busNumber})`,
          acType: s.bus.acType,
          routeLabel: `${s.route.sourceCity.name} → ${s.route.destCity.name}`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createBusHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof createBusSchema>;
    const seats = generateSeatLayout(body.layoutCode);

    const bus = await prisma.bus.create({
      data: {
        operatorName: body.operatorName,
        busNumber: body.busNumber,
        busName: body.busName,
        acType: body.acType,
        category: body.category,
        layoutCode: body.layoutCode,
        totalSeats: seats.length,
        amenities: body.amenities,
        seats: { create: seats },
      },
    });

    res.status(201).json({
      success: true,
      message: `Bus ${bus.busNumber} added with ${seats.length} seats.`,
      data: { bus },
    });
  } catch (err) {
    next(err);
  }
}

export async function createRouteHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof createRouteSchema>;
    if (body.sourceCityId === body.destCityId) {
      throw new AppError('Source and destination cities must be different.', 400);
    }

    const [src, dst] = await Promise.all([
      prisma.city.findUnique({ where: { id: body.sourceCityId } }),
      prisma.city.findUnique({ where: { id: body.destCityId } }),
    ]);
    if (!src || !dst) throw new AppError('Invalid city ID.', 404);

    const route = await prisma.route.create({
      data: {
        sourceCityId: body.sourceCityId,
        destCityId: body.destCityId,
        distanceKm: body.distanceKm,
        durationMins: body.durationMins,
        baseFare: body.baseFare,
        points: {
          create: [
            { type: PointType.BOARDING, name: `${src.name} Central Bus Stand`, landmark: 'Main Terminal', offsetMins: 0, sortOrder: 0 },
            { type: PointType.BOARDING, name: `${src.name} Highway Bypass`, landmark: 'Bypass Pickup Bay', offsetMins: 25, sortOrder: 1 },
            { type: PointType.DROPPING, name: `${dst.name} Highway Bypass`, landmark: 'Entry Junction', offsetMins: 20, sortOrder: 0 },
            { type: PointType.DROPPING, name: `${dst.name} Central Bus Stand`, landmark: 'Main Terminal', offsetMins: 0, sortOrder: 1 },
          ],
        },
      },
    });

    res.status(201).json({
      success: true,
      message: `Route ${src.name} → ${dst.name} created!`,
      data: { route },
    });
  } catch (err) {
    next(err);
  }
}

export async function createScheduleHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof createScheduleSchema>;
    const route = await prisma.route.findUnique({ where: { id: body.routeId } });
    if (!route) throw new AppError('Route not found.', 404);

    const [y, m, d] = body.date.split('-').map(Number);
    const batch = [];
    for (let i = 0; i < body.repeatDays; i++) {
      const dt = new Date(Date.UTC(y, m - 1, d + i));
      const dStr = dt.toISOString().slice(0, 10);
      const departureAt = new Date(`${dStr}T${body.departureTime}:00+05:30`);
      const arrivalAt = new Date(departureAt.getTime() + route.durationMins * 60000);
      batch.push({
        busId: body.busId,
        routeId: body.routeId,
        departureAt,
        arrivalAt,
        baseFare: body.baseFare,
        serviceDate: new Date(`${dStr}T00:00:00.000Z`),
      });
    }

    await prisma.schedule.createMany({ data: batch });
    res.status(201).json({
      success: true,
      message: `Created ${batch.length} schedule(s)!`,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateScheduleHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof updateScheduleSchema>;
    const updated = await prisma.schedule.update({
      where: { id: req.params.scheduleId },
      data: {
        ...(body.baseFare !== undefined && { baseFare: body.baseFare }),
        ...(body.status !== undefined && { status: body.status }),
      },
    });
    res.json({
      success: true,
      message: 'Schedule updated.',
      data: { schedule: { ...updated, baseFare: Number(updated.baseFare) } },
    });
  } catch (err) {
    next(err);
  }
}

// ─── QR Ticket Verification ───────────────────────────────

export async function verifyQrTicketHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { code } = req.body as z.infer<typeof verifyTicketSchema>;
    let pnr: string | undefined;
    let signatureVerified = false;

    if (code.trim().startsWith('{')) {
      const check = verifyQrPayload(code.trim());
      if (!check.valid || !check.pnr) {
        res.status(400).json({
          success: false,
          valid: false,
          message: 'Invalid or tampered QR signature! Ticket rejected.',
        });
        return;
      }
      pnr = check.pnr;
      signatureVerified = true;
    } else {
      pnr = code.trim().toUpperCase();
    }

    const booking = await prisma.booking.findUnique({
      where: { pnr },
      include: {
        passengers: true,
        boardingPoint: true,
        schedule: {
          include: {
            bus: true,
            route: { include: { sourceCity: true, destCity: true } },
          },
        },
      },
    });

    if (!booking) {
      res.status(404).json({
        success: false,
        valid: false,
        message: `No ticket found for PNR "${pnr}".`,
      });
      return;
    }

    if (booking.status !== BookingStatus.CONFIRMED) {
      res.status(400).json({
        success: false,
        valid: false,
        status: booking.status,
        message: `Ticket ${booking.pnr} is ${booking.status.replace(/_/g, ' ')} — NOT valid for boarding.`,
      });
      return;
    }

    const alreadyCheckedIn = Boolean(booking.qrVerifiedAt);
    let verifiedAt = booking.qrVerifiedAt;

    if (!alreadyCheckedIn) {
      const upd = await prisma.booking.update({
        where: { id: booking.id },
        data: {
          qrVerifiedAt: new Date(),
          verifiedById: req.user!.userId,
        },
      });
      verifiedAt = upd.qrVerifiedAt;
    }

    res.json({
      success: true,
      valid: true,
      alreadyCheckedIn,
      signatureVerified,
      message: alreadyCheckedIn
        ? `Ticket ${booking.pnr} was ALREADY scanned on ${formatDateIST(verifiedAt!)} at ${formatTimeIST(verifiedAt!)} IST.`
        : `Ticket ${booking.pnr} verified! Passenger cleared to board.`,
      data: {
        pnr: booking.pnr,
        status: booking.status,
        verifiedAtIST: `${formatDateIST(verifiedAt!)} ${formatTimeIST(verifiedAt!)} IST`,
        route: `${booking.schedule.route.sourceCity.name} → ${booking.schedule.route.destCity.name}`,
        departureIST: `${formatDateIST(booking.schedule.departureAt)} ${formatTimeIST(booking.schedule.departureAt)} IST`,
        bus: `${booking.schedule.bus.operatorName} (${booking.schedule.bus.busNumber})`,
        boarding: booking.boardingPoint?.name ?? '—',
        passengers: booking.passengers.map((p) => ({
          seatNumber: p.seatNumber,
          name: p.name,
          age: p.age,
          gender: p.gender,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── System Settings (GST & Refund Tiers) ─────────────────

export async function getSettingsHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cfg = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    res.json({
      success: true,
      data: {
        settings: {
          acGstPercent: Number(cfg?.acGstPercent ?? 5),
          nonAcGstPercent: Number(cfg?.nonAcGstPercent ?? 0),
          seatHoldMinutes: cfg?.seatHoldMinutes ?? 5,
          maxSeatsPerUser: cfg?.maxSeatsPerUser ?? 6,
          refundRulesJson: cfg?.refundRulesJson ?? [],
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateSettingsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as z.infer<typeof updateSettingsSchema>;
    const updated = await prisma.systemConfig.upsert({
      where: { id: 1 },
      update: body,
      create: { id: 1, ...body },
    });
    res.json({
      success: true,
      message: 'System GST & refund rules updated!',
      data: {
        settings: {
          acGstPercent: Number(updated.acGstPercent),
          nonAcGstPercent: Number(updated.nonAcGstPercent),
          seatHoldMinutes: updated.seatHoldMinutes,
          maxSeatsPerUser: updated.maxSeatsPerUser,
          refundRulesJson: updated.refundRulesJson,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

function csvCell(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  // Neutralize Excel formula injection + RFC 4180 quoting
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function exportBookingsCsvHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const bookings = await prisma.booking.findMany({
      where: { status: { not: BookingStatus.EXPIRED } },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { fullName: true, email: true } },
        passengers: { select: { seatNumber: true } },
        refunds: { select: { amountPaise: true, status: true }, take: 1 },
        schedule: {
          include: {
            bus: { select: { operatorName: true, busNumber: true, acType: true } },
            route: {
              include: {
                sourceCity: { select: { name: true } },
                destCity: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    const header = [
      'PNR',
      'Status',
      'Passenger',
      'Email',
      'Route',
      'Bus',
      'AC Type',
      'Departure (IST)',
      'Seats',
      'Base Subtotal (INR)',
      'GST %',
      'GST (INR)',
      'Total (INR)',
      'Refund (INR)',
      'Created (IST)',
    ]
      .map(csvCell)
      .join(',');

    const rows = bookings.map((b) =>
      [
        b.pnr,
        b.status,
        b.user.fullName,
        b.user.email,
        `${b.schedule.route.sourceCity.name} -> ${b.schedule.route.destCity.name}`,
        `${b.schedule.bus.operatorName} (${b.schedule.bus.busNumber})`,
        b.schedule.bus.acType,
        `${formatDateIST(b.schedule.departureAt)} ${formatTimeIST(b.schedule.departureAt)}`,
        b.passengers.map((p) => p.seatNumber).join(' '),
        Number(b.baseSubtotal).toFixed(2),
        Number(b.gstPercent),
        Number(b.gstAmount).toFixed(2),
        Number(b.totalAmount).toFixed(2),
        b.refunds[0] ? (b.refunds[0].amountPaise / 100).toFixed(2) : '0.00',
        `${formatDateIST(b.createdAt)} ${formatTimeIST(b.createdAt)}`,
      ]
        .map(csvCell)
        .join(',')
    );

    const csv = [header, ...rows].join('\r\n');
    const stamp = formatDateIST(new Date()).replace(/\//g, '-');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="yatrabus-bookings-${stamp}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
