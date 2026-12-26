import { AcType, BusCategory, PointType, Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { formatDateIST, formatTimeIST, IST_TIMEZONE } from '../utils/ist';

type TimeSlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const searchSchedulesQuerySchema = z.object({
  from: z.string().trim().min(1, 'Source city is required.'),
  to: z.string().trim().min(1, 'Destination city is required.'),
  date: z
    .string()
    .trim()
    .regex(DATE_REGEX, 'Use YYYY-MM-DD format for date.'),
  acType: z.enum(['AC', 'NON_AC', 'ALL']).optional().default('ALL'),
  categories: z.string().optional().default(''),
  timeSlots: z.string().optional().default(''),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sortBy: z
    .enum(['earliest', 'cheapest', 'rating', 'fastest'])
    .optional()
    .default('earliest'),
});

function getHourIST(date: Date): number {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).format(date);
  return Number(hourStr) % 24;
}

function getTimeSlot(date: Date): TimeSlot {
  const h = getHourIST(date);
  if (h >= 5 && h < 12) return 'MORNING';
  if (h >= 12 && h < 17) return 'AFTERNOON';
  if (h >= 17 && h < 21) return 'EVENING';
  return 'NIGHT';
}

function getTodayISTDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export async function searchSchedules(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = req.query as unknown as z.infer<typeof searchSchedulesQuerySchema>;
    const { from, to, date, acType, categories, timeSlots, minPrice, maxPrice, sortBy } =
      query;

    const now = new Date();
    const todayStr = getTodayISTDateString();

    // Fetch GST config (fallback to 5% AC / 0% Non-AC)
    const config = await prisma.systemConfig.findUnique({ where: { id: 1 } });
    const acGstPercent = Number(config?.acGstPercent ?? 5);
    const nonAcGstPercent = Number(config?.nonAcGstPercent ?? 0);

    // Resolve source & destination cities (accept name or UUID)
    const [sourceCity, destCity] = await Promise.all([
      prisma.city.findFirst({
        where: {
          OR: [{ id: from }, { name: { equals: from, mode: 'insensitive' } }],
        },
        select: { id: true, name: true, code: true, state: true },
      }),
      prisma.city.findFirst({
        where: {
          OR: [{ id: to }, { name: { equals: to, mode: 'insensitive' } }],
        },
        select: { id: true, name: true, code: true, state: true },
      }),
    ]);

    if (!sourceCity || !destCity || sourceCity.id === destCity.id) {
      res.json({
        success: true,
        data: {
          results: [],
          meta: {
            from,
            to,
            date,
            dateDisplay: formatDateIST(new Date(`${date}T12:00:00+05:30`)),
            totalBeforeFilters: 0,
            totalMatching: 0,
            priceRange: { min: 0, max: 0 },
            gstConfig: { acGstPercent, nonAcGstPercent },
            alternateDates: [],
            hasReverseRoute: false,
            reason:
              sourceCity && destCity && sourceCity.id === destCity.id
                ? 'SAME_CITY'
                : 'INVALID_CITY',
          },
        },
      });
      return;
    }

    const route = await prisma.route.findUnique({
      where: {
        sourceCityId_destCityId: {
          sourceCityId: sourceCity.id,
          destCityId: destCity.id,
        },
      },
      include: {
        points: { orderBy: { sortOrder: 'asc' } },
      },
    });

    if (!route || !route.isActive) {
      // Check if reverse route exists to show a helpful suggestion
      const reverseRoute = await prisma.route.findUnique({
        where: {
          sourceCityId_destCityId: {
            sourceCityId: destCity.id,
            destCityId: sourceCity.id,
          },
        },
        select: { id: true },
      });

      res.json({
        success: true,
        data: {
          results: [],
          meta: {
            from: sourceCity.name,
            to: destCity.name,
            date,
            dateDisplay: formatDateIST(new Date(`${date}T12:00:00+05:30`)),
            totalBeforeFilters: 0,
            totalMatching: 0,
            priceRange: { min: 0, max: 0 },
            gstConfig: { acGstPercent, nonAcGstPercent },
            alternateDates: [],
            hasReverseRoute: Boolean(reverseRoute),
            reason: 'NO_ROUTE',
          },
        },
      });
      return;
    }

    const serviceDate = new Date(`${date}T00:00:00.000Z`);

    // Query all active schedules on this route & IST date (future departures if today)
    const whereClause: Prisma.ScheduleWhereInput = {
      routeId: route.id,
      serviceDate,
      status: { in: ['ACTIVE', 'DELAYED'] },
      ...(date === todayStr ? { departureAt: { gt: now } } : {}),
      ...(date < todayStr ? { id: '__none__' } : {}),
    };

    const schedules = await prisma.schedule.findMany({
      where: whereClause,
      orderBy: { departureAt: 'asc' },
      include: {
        bus: {
          select: {
            id: true,
            operatorName: true,
            busNumber: true,
            busName: true,
            acType: true,
            category: true,
            layoutCode: true,
            totalSeats: true,
            amenities: true,
            ratingAvg: true,
            ratingCount: true,
          },
        },
        allocations: {
          where: {
            OR: [
              { status: 'BOOKED' },
              { status: 'HELD', holdExpiresAt: { gt: now } },
            ],
          },
          select: { id: true },
        },
      },
    });

    // Compute nearest alternate dates if none found for requested date
    let alternateDates: Array<{ date: string; dateDisplay: string; count: number }> = [];
    if (schedules.length === 0) {
      const upcoming = await prisma.schedule.groupBy({
        by: ['serviceDate'],
        where: {
          routeId: route.id,
          status: { in: ['ACTIVE', 'DELAYED'] },
          departureAt: { gt: now },
        },
        _count: { id: true },
        orderBy: { serviceDate: 'asc' },
        take: 4,
      });

      alternateDates = upcoming.map((u) => {
        const dStr = u.serviceDate.toISOString().slice(0, 10);
        return {
          date: dStr,
          dateDisplay: formatDateIST(new Date(`${dStr}T12:00:00+05:30`)),
          count: u._count.id,
        };
      });
    }

    const boardingPointsBase = route.points.filter((p) => p.type === PointType.BOARDING);
    const droppingPointsBase = route.points.filter((p) => p.type === PointType.DROPPING);

    // Enrich results
    const allResults = schedules.map((s) => {
      const fare = Number(s.baseFare);
      const gstPercent = s.bus.acType === AcType.AC ? acGstPercent : nonAcGstPercent;
      const gstAmount = Math.round(((fare * gstPercent) / 100) * 100) / 100;
      const occupiedCount = s.allocations.length;
      const availableSeats = Math.max(0, s.bus.totalSeats - occupiedCount);
      const depDateIST = formatDateIST(s.departureAt);
      const arrDateIST = formatDateIST(s.arrivalAt);

      return {
        id: s.id,
        status: s.status,
        route: {
          id: route.id,
          from: sourceCity.name,
          fromCode: sourceCity.code,
          to: destCity.name,
          toCode: destCity.code,
          distanceKm: route.distanceKm,
          durationMins: route.durationMins,
        },
        bus: {
          ...s.bus,
          ratingAvg: Number(s.bus.ratingAvg),
        },
        departureAt: s.departureAt.toISOString(),
        arrivalAt: s.arrivalAt.toISOString(),
        departureDateIST: depDateIST,
        arrivalDateIST: arrDateIST,
        departureTimeIST: formatTimeIST(s.departureAt),
        arrivalTimeIST: formatTimeIST(s.arrivalAt),
        nextDayArrival: depDateIST !== arrDateIST,
        timeSlot: getTimeSlot(s.departureAt),
        baseFare: fare,
        gstPercent,
        gstAmount,
        totalPerSeat: Math.round((fare + gstAmount) * 100) / 100,
        availableSeats,
        totalSeats: s.bus.totalSeats,
        boardingPoints: boardingPointsBase.map((p) => ({
          id: p.id,
          name: p.name,
          landmark: p.landmark,
          timeIST: formatTimeIST(new Date(s.departureAt.getTime() + p.offsetMins * 60000)),
        })),
        droppingPoints: droppingPointsBase.map((p) => ({
          id: p.id,
          name: p.name,
          landmark: p.landmark,
          timeIST: formatTimeIST(new Date(s.arrivalAt.getTime() - p.offsetMins * 60000)),
        })),
      };
    });

    // Price range across unfiltered day results
    const fares = allResults.map((r) => r.baseFare);
    const priceRange =
      fares.length > 0
        ? { min: Math.min(...fares), max: Math.max(...fares) }
        : { min: 0, max: 0 };

    // Apply filters
    const allowedCategories = categories
      ? categories
          .split(',')
          .map((c) => c.trim().toUpperCase())
          .filter((c): c is BusCategory =>
            ['SEATER', 'SLEEPER', 'SEMI_SLEEPER'].includes(c)
          )
      : [];

    const allowedSlots = timeSlots
      ? timeSlots
          .split(',')
          .map((t) => t.trim().toUpperCase())
          .filter((t): t is TimeSlot =>
            ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'].includes(t)
          )
      : [];

    let filtered = allResults.filter((item) => {
      if (acType !== 'ALL' && item.bus.acType !== acType) return false;
      if (allowedCategories.length > 0 && !allowedCategories.includes(item.bus.category)) {
        return false;
      }
      if (allowedSlots.length > 0 && !allowedSlots.includes(item.timeSlot)) {
        return false;
      }
      if (minPrice !== undefined && item.baseFare < minPrice) return false;
      if (maxPrice !== undefined && item.baseFare > maxPrice) return false;
      return true;
    });

    // Sort
    filtered = filtered.sort((a, b) => {
      if (sortBy === 'cheapest') return a.baseFare - b.baseFare;
      if (sortBy === 'rating') return b.bus.ratingAvg - a.bus.ratingAvg;
      if (sortBy === 'fastest') return a.route.durationMins - b.route.durationMins;
      return new Date(a.departureAt).getTime() - new Date(b.departureAt).getTime();
    });

    res.json({
      success: true,
      data: {
        results: filtered,
        meta: {
          from: sourceCity.name,
          to: destCity.name,
          date,
          dateDisplay: formatDateIST(new Date(`${date}T12:00:00+05:30`)),
          totalBeforeFilters: allResults.length,
          totalMatching: filtered.length,
          priceRange,
          gstConfig: { acGstPercent, nonAcGstPercent },
          alternateDates,
          hasReverseRoute: false,
          reason:
            date < todayStr
              ? 'PAST_DATE'
              : schedules.length === 0
                ? 'NO_SCHEDULES_ON_DATE'
                : filtered.length === 0
                  ? 'FILTERED_OUT'
                  : 'OK',
        },
      },
    });
  } catch (err) {
    next(err);
  }
}
