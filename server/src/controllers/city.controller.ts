import { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/db';
import { formatDateIST } from '../utils/ist';

export async function listCities(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cities = await prisma.city.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, state: true, code: true },
    });
    res.json({ success: true, data: { cities } });
  } catch (err) {
    next(err);
  }
}

export async function listPopularRoutes(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const routes = await prisma.route.findMany({
      where: { isActive: true },
      take: 8,
      orderBy: { distanceKm: 'asc' },
      include: {
        sourceCity: { select: { id: true, name: true, code: true, state: true } },
        destCity: { select: { id: true, name: true, code: true, state: true } },
      },
    });

    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    // Fetch lowest schedule fare for each route from today onwards
    const routeIds = routes.map((r) => r.id);
    const minFares = await prisma.schedule.groupBy({
      by: ['routeId'],
      where: {
        routeId: { in: routeIds },
        status: 'ACTIVE',
        departureAt: { gte: new Date() },
      },
      _min: { baseFare: true },
      _count: { id: true },
    });
    const minFareMap = new Map(minFares.map((m) => [m.routeId, m]));

    const formatted = routes.map((r) => {
      const agg = minFareMap.get(r.id);
      return {
        id: r.id,
        from: r.sourceCity.name,
        fromCode: r.sourceCity.code,
        to: r.destCity.name,
        toCode: r.destCity.code,
        distanceKm: r.distanceKm,
        durationMins: r.durationMins,
        startingFare: Number(agg?._min.baseFare ?? r.baseFare),
        upcomingCount: agg?._count.id ?? 0,
        defaultDate: todayStr,
        defaultDateDisplay: formatDateIST(new Date(`${todayStr}T12:00:00+05:30`)),
      };
    });

    res.json({ success: true, data: { routes: formatted } });
  } catch (err) {
    next(err);
  }
}
