import { BookingStatus, AllocationStatus } from '@prisma/client';
import { prisma } from '../config/db';
import { emitSeatUpdate } from '../socket/seatSocket';

let sweeperTimer: NodeJS.Timeout | null = null;

/**
 * Releases expired HELD seat allocations across all schedules,
 * marks their HOLD bookings as EXPIRED, and notifies live Socket.io viewers.
 */
export async function sweepExpiredHolds(): Promise<number> {
  const now = new Date();

  const expired = await prisma.seatAllocation.findMany({
    where: {
      status: AllocationStatus.HELD,
      holdExpiresAt: { lte: now },
    },
    select: { id: true, scheduleId: true, busSeatId: true, bookingId: true },
  });

  if (expired.length === 0) return 0;

  const allocIds = expired.map((e) => e.id);
  const bookingIds = Array.from(new Set(expired.map((e) => e.bookingId)));

  await prisma.$transaction([
    prisma.seatAllocation.deleteMany({
      where: {
        id: { in: allocIds },
        status: AllocationStatus.HELD,
        holdExpiresAt: { lte: now },
      },
    }),
    prisma.booking.updateMany({
      where: {
        id: { in: bookingIds },
        status: BookingStatus.HOLD,
        holdExpiresAt: { lte: now },
      },
      data: { status: BookingStatus.EXPIRED },
    }),
  ]);

  // Group released seats by scheduleId for efficient Socket.io broadcasts
  const bySchedule = new Map<string, string[]>();
  for (const row of expired) {
    const list = bySchedule.get(row.scheduleId) ?? [];
    list.push(row.busSeatId);
    bySchedule.set(row.scheduleId, list);
  }

  for (const [scheduleId, seatIds] of bySchedule.entries()) {
    emitSeatUpdate({
      scheduleId,
      seatIds,
      action: 'RELEASED',
    });
  }

  return expired.length;
}

export function startHoldSweeper(intervalMs = 20000): void {
  if (sweeperTimer) return;
  sweeperTimer = setInterval(() => {
    sweepExpiredHolds().catch((err) => {
      console.error('❌ Hold sweeper error:', err);
    });
  }, intervalMs);
  console.log(`⏱️ Seat hold sweeper running every ${intervalMs / 1000}s`);
}

export function stopHoldSweeper(): void {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
  }
}
