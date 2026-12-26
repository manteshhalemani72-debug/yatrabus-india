import { AllocationStatus, BookingStatus, Gender, PointType } from '@prisma/client';
import { prisma } from '../config/db';
import { AppError } from '../middleware/errorHandler';
import { emitSeatUpdate } from '../socket/seatSocket';
import { calculateFareBreakdown } from '../utils/fare';
import { formatDateIST, formatTimeIST } from '../utils/ist';
import { generatePnr } from '../utils/pnr';

export interface HoldSeatPassengerInput {
  busSeatId: string;
  name: string;
  age: number;
  gender: Gender;
}

export interface CreateHoldInput {
  userId: string;
  scheduleId: string;
  seatIds: string[];
  boardingPointId?: string;
  droppingPointId?: string;
  contactPhone: string;
  contactEmail: string;
  passengers?: HoldSeatPassengerInput[];
}

export async function getSystemConfig() {
  const cfg = await prisma.systemConfig.findUnique({ where: { id: 1 } });
  return {
    acGstPercent: Number(cfg?.acGstPercent ?? 5),
    nonAcGstPercent: Number(cfg?.nonAcGstPercent ?? 0),
    seatHoldMinutes: cfg?.seatHoldMinutes ?? 5,
    maxSeatsPerUser: cfg?.maxSeatsPerUser ?? 6,
  };
}

/** Returns complete schedule details + live Upper/Lower deck seat map */
export async function getScheduleSeatMap(scheduleId: string, currentUserId?: string) {
  const now = new Date();
  const config = await getSystemConfig();

  const schedule = await prisma.schedule.findUnique({
    where: { id: scheduleId },
    include: {
      bus: {
        include: {
          seats: {
            orderBy: [{ deck: 'asc' }, { rowIndex: 'asc' }, { colIndex: 'asc' }],
          },
        },
      },
      route: {
        include: {
          sourceCity: { select: { name: true, code: true, state: true } },
          destCity: { select: { name: true, code: true, state: true } },
          points: { orderBy: { sortOrder: 'asc' } },
        },
      },
      allocations: {
        where: {
          OR: [
            { status: AllocationStatus.BOOKED },
            { status: AllocationStatus.HELD, holdExpiresAt: { gt: now } },
          ],
        },
        select: {
          busSeatId: true,
          status: true,
          userId: true,
          bookingId: true,
          holdExpiresAt: true,
        },
      },
    },
  });

  if (!schedule) {
    throw new AppError('Bus schedule not found.', 404);
  }

  const allocMap = new Map(schedule.allocations.map((a) => [a.busSeatId, a]));
  const baseFare = Number(schedule.baseFare);
  const gstPercent =
    schedule.bus.acType === 'AC' ? config.acGstPercent : config.nonAcGstPercent;

  const userActiveSeatsCount = currentUserId
    ? schedule.allocations.filter((a) => a.userId === currentUserId).length
    : 0;

  // Check if user already has an active HOLD booking on this schedule
  const activeHold = currentUserId
    ? await prisma.booking.findFirst({
        where: {
          userId: currentUserId,
          scheduleId,
          status: BookingStatus.HOLD,
          holdExpiresAt: { gt: now },
        },
        orderBy: { createdAt: 'desc' },
        include: { passengers: true },
      })
    : null;

  const seats = schedule.bus.seats.map((seat) => {
    const alloc = allocMap.get(seat.id);
    let state: 'AVAILABLE' | 'BOOKED' | 'HELD_BY_OTHER' | 'HELD_BY_ME' = 'AVAILABLE';
    if (alloc) {
      if (alloc.status === AllocationStatus.BOOKED) {
        state = 'BOOKED';
      } else if (currentUserId && alloc.userId === currentUserId) {
        state = 'HELD_BY_ME';
      } else {
        state = 'HELD_BY_OTHER';
      }
    }

    return {
      id: seat.id,
      seatNumber: seat.seatNumber,
      deck: seat.deck,
      seatType: seat.seatType,
      rowIndex: seat.rowIndex,
      colIndex: seat.colIndex,
      isWindow: seat.isWindow,
      isLadiesOnly: seat.isLadiesOnly,
      fare: Math.round((baseFare + Number(seat.priceOffset)) * 100) / 100,
      state,
      holdExpiresAt: alloc?.holdExpiresAt?.toISOString() ?? null,
    };
  });

  const boardingPoints = schedule.route.points
    .filter((p) => p.type === PointType.BOARDING)
    .map((p) => ({
      id: p.id,
      name: p.name,
      landmark: p.landmark,
      timeIST: formatTimeIST(new Date(schedule.departureAt.getTime() + p.offsetMins * 60000)),
    }));

  const droppingPoints = schedule.route.points
    .filter((p) => p.type === PointType.DROPPING)
    .map((p) => ({
      id: p.id,
      name: p.name,
      landmark: p.landmark,
      timeIST: formatTimeIST(new Date(schedule.arrivalAt.getTime() - p.offsetMins * 60000)),
    }));

  return {
    schedule: {
      id: schedule.id,
      status: schedule.status,
      departureAt: schedule.departureAt.toISOString(),
      arrivalAt: schedule.arrivalAt.toISOString(),
      departureDateIST: formatDateIST(schedule.departureAt),
      arrivalDateIST: formatDateIST(schedule.arrivalAt),
      departureTimeIST: formatTimeIST(schedule.departureAt),
      arrivalTimeIST: formatTimeIST(schedule.arrivalAt),
      baseFare,
      gstPercent,
      route: {
        id: schedule.route.id,
        from: schedule.route.sourceCity.name,
        fromCode: schedule.route.sourceCity.code,
        to: schedule.route.destCity.name,
        toCode: schedule.route.destCity.code,
        distanceKm: schedule.route.distanceKm,
        durationMins: schedule.route.durationMins,
      },
      bus: {
        id: schedule.bus.id,
        operatorName: schedule.bus.operatorName,
        busNumber: schedule.bus.busNumber,
        busName: schedule.bus.busName,
        acType: schedule.bus.acType,
        category: schedule.bus.category,
        layoutCode: schedule.bus.layoutCode,
        totalSeats: schedule.bus.totalSeats,
        amenities: schedule.bus.amenities,
        ratingAvg: Number(schedule.bus.ratingAvg),
        ratingCount: schedule.bus.ratingCount,
      },
    },
    rules: {
      seatHoldMinutes: config.seatHoldMinutes,
      maxSeatsPerUser: config.maxSeatsPerUser,
      userActiveSeatsCount,
      acGstPercent: config.acGstPercent,
      nonAcGstPercent: config.nonAcGstPercent,
    },
    boardingPoints,
    droppingPoints,
    seats,
    activeHold: activeHold
      ? {
          id: activeHold.id,
          pnr: activeHold.pnr,
          holdExpiresAt: activeHold.holdExpiresAt?.toISOString() ?? null,
          seatIds: activeHold.passengers.map((p) => p.busSeatId),
          boardingPointId: activeHold.boardingPointId,
          droppingPointId: activeHold.droppingPointId,
          totalAmount: Number(activeHold.totalAmount),
          baseSubtotal: Number(activeHold.baseSubtotal),
          gstPercent: Number(activeHold.gstPercent),
          gstAmount: Number(activeHold.gstAmount),
          passengers: activeHold.passengers.map((p) => ({
            busSeatId: p.busSeatId,
            seatNumber: p.seatNumber,
            name: p.name,
            age: p.age,
            gender: p.gender,
            seatFare: Number(p.seatFare),
          })),
        }
      : null,
  };
}

/**
 * Atomically holds selected seats for 5 minutes using a PostgreSQL row lock
 * on the Schedule row + hard unique constraint on (scheduleId, busSeatId).
 */
export async function holdSeatsTransaction(input: CreateHoldInput) {
  const uniqueSeatIds = Array.from(new Set(input.seatIds));
  if (uniqueSeatIds.length === 0) {
    throw new AppError('Please select at least one seat.', 400);
  }

  const config = await getSystemConfig();

  if (uniqueSeatIds.length > config.maxSeatsPerUser) {
    throw new AppError(
      `You can book at most ${config.maxSeatsPerUser} seats per booking.`,
      400,
      'MAX_SEATS_EXCEEDED'
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    // 1. Serialize concurrent holds on this schedule to prevent races & deadlocks
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Schedule" WHERE id = ${input.scheduleId} FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new AppError('Bus schedule not found.', 404);
    }

    const now = new Date();

    // 2. Immediately clean up expired HELD allocations on this schedule
    const expiredAllocs = await tx.seatAllocation.findMany({
      where: {
        scheduleId: input.scheduleId,
        status: AllocationStatus.HELD,
        holdExpiresAt: { lte: now },
      },
      select: { id: true, bookingId: true, busSeatId: true },
    });

    const expiredSeatIds: string[] = [];
    if (expiredAllocs.length > 0) {
      expiredSeatIds.push(...expiredAllocs.map((e) => e.busSeatId));
      const expBookingIds = Array.from(new Set(expiredAllocs.map((e) => e.bookingId)));
      await tx.seatAllocation.deleteMany({
        where: { id: { in: expiredAllocs.map((e) => e.id) } },
      });
      await tx.booking.updateMany({
        where: { id: { in: expBookingIds }, status: BookingStatus.HOLD },
        data: { status: BookingStatus.EXPIRED },
      });
    }

    // 3. Load schedule, bus, route points
    const schedule = await tx.schedule.findUnique({
      where: { id: input.scheduleId },
      include: {
        bus: true,
        route: { include: { points: true } },
      },
    });
    if (!schedule || schedule.status === 'CANCELLED') {
      throw new AppError('This bus schedule is not available for booking.', 400);
    }
    if (schedule.departureAt <= now) {
      throw new AppError('This bus has already departed.', 400);
    }

    // 4. Validate boarding/dropping points belong to this route (if supplied)
    if (input.boardingPointId) {
      const ok = schedule.route.points.some(
        (p) => p.id === input.boardingPointId && p.type === PointType.BOARDING
      );
      if (!ok) throw new AppError('Invalid boarding point for this route.', 400);
    }
    if (input.droppingPointId) {
      const ok = schedule.route.points.some(
        (p) => p.id === input.droppingPointId && p.type === PointType.DROPPING
      );
      if (!ok) throw new AppError('Invalid dropping point for this route.', 400);
    }

    // 5. Release any previous active HOLD by THIS user on THIS schedule (replacing selection)
    const oldUserHolds = await tx.booking.findMany({
      where: {
        userId: input.userId,
        scheduleId: input.scheduleId,
        status: BookingStatus.HOLD,
      },
      include: { allocations: true },
    });

    const releasedOldSeatIds: string[] = [];
    if (oldUserHolds.length > 0) {
      releasedOldSeatIds.push(
        ...oldUserHolds.flatMap((b) => b.allocations.map((a) => a.busSeatId))
      );
      await tx.seatAllocation.deleteMany({
        where: {
          bookingId: { in: oldUserHolds.map((b) => b.id) },
          status: AllocationStatus.HELD,
        },
      });
      await tx.booking.updateMany({
        where: { id: { in: oldUserHolds.map((b) => b.id) } },
        data: { status: BookingStatus.EXPIRED },
      });
    }

    // 6. Enforce max 6 seats per user on this schedule (including already BOOKED seats!)
    const userBookedCount = await tx.seatAllocation.count({
      where: {
        scheduleId: input.scheduleId,
        userId: input.userId,
        status: AllocationStatus.BOOKED,
      },
    });
    if (userBookedCount + uniqueSeatIds.length > config.maxSeatsPerUser) {
      throw new AppError(
        `Maximum ${config.maxSeatsPerUser} seats allowed per user on this bus (you already booked ${userBookedCount}).`,
        400,
        'MAX_SEATS_EXCEEDED'
      );
    }

    // 7. Validate all requested seats belong to this bus
    const seats = await tx.busSeat.findMany({
      where: {
        busId: schedule.busId,
        id: { in: uniqueSeatIds },
      },
    });
    if (seats.length !== uniqueSeatIds.length) {
      throw new AppError('One or more selected seats do not belong to this bus.', 400);
    }

    // 8. Check none of the requested seats are currently held or booked
    const conflicting = await tx.seatAllocation.findMany({
      where: {
        scheduleId: input.scheduleId,
        busSeatId: { in: uniqueSeatIds },
      },
      include: { busSeat: { select: { seatNumber: true } } },
    });

    if (conflicting.length > 0) {
      const takenNumbers = conflicting.map((c) => c.busSeat.seatNumber).join(', ');
      throw new AppError(
        `Seat(s) ${takenNumbers} were just selected or booked by another passenger. Please choose different seat(s).`,
        409,
        'SEAT_CONFLICT'
      );
    }

    // 9. Server-side fare + GST calculation
    const baseFare = Number(schedule.baseFare);
    const seatFares = seats.map((s) => Math.round((baseFare + Number(s.priceOffset)) * 100) / 100);
    const breakdown = calculateFareBreakdown(
      seatFares,
      schedule.bus.acType,
      config.acGstPercent,
      config.nonAcGstPercent
    );

    const holdExpiresAt = new Date(now.getTime() + config.seatHoldMinutes * 60 * 1000);
    const pnr = generatePnr(now);

    const passengerMap = new Map(
      (input.passengers ?? []).map((p) => [p.busSeatId, p])
    );

    // 10. Create HOLD booking + passengers + hard-locked SeatAllocation rows
    const booking = await tx.booking.create({
      data: {
        pnr,
        userId: input.userId,
        scheduleId: input.scheduleId,
        boardingPointId: input.boardingPointId ?? null,
        droppingPointId: input.droppingPointId ?? null,
        status: BookingStatus.HOLD,
        seatCount: seats.length,
        baseSubtotal: breakdown.baseSubtotal,
        gstPercent: breakdown.gstPercent,
        gstAmount: breakdown.gstAmount,
        totalAmount: breakdown.totalAmount,
        holdExpiresAt,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
        passengers: {
          create: seats.map((seat) => {
            const p = passengerMap.get(seat.id);
            return {
              busSeatId: seat.id,
              seatNumber: seat.seatNumber,
              name: p?.name ?? `Passenger (${seat.seatNumber})`,
              age: p?.age ?? 25,
              gender: p?.gender ?? (seat.isLadiesOnly ? Gender.FEMALE : Gender.OTHER),
              seatFare: Math.round((baseFare + Number(seat.priceOffset)) * 100) / 100,
            };
          }),
        },
        allocations: {
          create: seats.map((seat) => ({
            scheduleId: input.scheduleId,
            busSeatId: seat.id,
            userId: input.userId,
            status: AllocationStatus.HELD,
            holdExpiresAt,
          })),
        },
      },
      include: {
        passengers: true,
        boardingPoint: true,
        droppingPoint: true,
      },
    });

    const newlyReleased = Array.from(
      new Set([...expiredSeatIds, ...releasedOldSeatIds])
    ).filter((id) => !uniqueSeatIds.includes(id));

    return { booking, newlyReleased, seatIds: uniqueSeatIds };
  });

  // 11. Broadcast live updates AFTER commit
  if (result.newlyReleased.length > 0) {
    emitSeatUpdate({
      scheduleId: input.scheduleId,
      seatIds: result.newlyReleased,
      action: 'RELEASED',
    });
  }
  emitSeatUpdate({
    scheduleId: input.scheduleId,
    seatIds: result.seatIds,
    action: 'HELD',
    userId: input.userId,
    holdExpiresAt: result.booking.holdExpiresAt?.toISOString() ?? null,
  });

  return result.booking;
}

/** Updates boarding/dropping points and passenger details on an active HOLD booking */
export async function updateHoldDetails(
  bookingId: string,
  userId: string,
  data: {
    boardingPointId: string;
    droppingPointId: string;
    contactPhone: string;
    contactEmail: string;
    passengers: HoldSeatPassengerInput[];
  }
) {
  const now = new Date();
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      schedule: { include: { route: { include: { points: true } } } },
      passengers: true,
    },
  });

  if (!booking || booking.userId !== userId) {
    throw new AppError('Booking hold not found.', 404);
  }
  if (booking.status !== BookingStatus.HOLD || !booking.holdExpiresAt || booking.holdExpiresAt <= now) {
    throw new AppError(
      'Your 5-minute seat hold has expired. Please select your seats again.',
      410,
      'HOLD_EXPIRED'
    );
  }

  const validBoarding = booking.schedule.route.points.some(
    (p) => p.id === data.boardingPointId && p.type === PointType.BOARDING
  );
  const validDropping = booking.schedule.route.points.some(
    (p) => p.id === data.droppingPointId && p.type === PointType.DROPPING
  );
  if (!validBoarding || !validDropping) {
    throw new AppError('Invalid boarding or dropping point for this route.', 400);
  }

  const passengerMap = new Map(data.passengers.map((p) => [p.busSeatId, p]));

  const updated = await prisma.$transaction(async (tx) => {
    for (const bp of booking.passengers) {
      const p = passengerMap.get(bp.busSeatId);
      if (p) {
        await tx.bookingPassenger.update({
          where: { id: bp.id },
          data: { name: p.name, age: p.age, gender: p.gender },
        });
      }
    }
    return tx.booking.update({
      where: { id: booking.id },
      data: {
        boardingPointId: data.boardingPointId,
        droppingPointId: data.droppingPointId,
        contactPhone: data.contactPhone,
        contactEmail: data.contactEmail,
      },
      include: {
        passengers: true,
        boardingPoint: true,
        droppingPoint: true,
      },
    });
  });

  return updated;
}

/** Releases an active HOLD immediately so seats become available in real time */
export async function releaseHold(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { allocations: true },
  });

  if (!booking || booking.userId !== userId) {
    throw new AppError('Booking hold not found.', 404);
  }
  if (booking.status !== BookingStatus.HOLD) {
    throw new AppError('Only active seat holds can be released.', 400);
  }

  const seatIds = booking.allocations.map((a) => a.busSeatId);

  await prisma.$transaction([
    prisma.seatAllocation.deleteMany({
      where: { bookingId: booking.id, status: AllocationStatus.HELD },
    }),
    prisma.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.EXPIRED },
    }),
  ]);

  if (seatIds.length > 0) {
    emitSeatUpdate({
      scheduleId: booking.scheduleId,
      seatIds,
      action: 'RELEASED',
    });
  }
}
