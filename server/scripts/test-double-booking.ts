/**
 * YatraBus India — Automated Concurrency & Late-Payment Conflict Test
 *
 * Verifies:
 *   1. Two users (Aarav & Priya) simultaneously attempt to hold the exact same seat.
 *      Exactly ONE succeeds (201) and ONE fails (409 SEAT_CONFLICT).
 *   2. Max-6-seat-per-user rule is strictly enforced on hold requests.
 *   3. Late payment arriving AFTER a hold expires when another user has ALREADY taken
 *      the seat does NOT double-book; it marks the booking LATE_PAYMENT_CONFLICT
 *      and automatically initiates a 100% refund.
 *   4. Test data created by this script is cleaned up afterwards.
 *
 * Run: npm --prefix server run test:concurrency
 */
import 'dotenv/config';
import { AllocationStatus, BookingStatus, PaymentStatus, PrismaClient } from '@prisma/client';

const API_BASE = process.env.TEST_API_URL || 'http://localhost:5000/api';
const prisma = new PrismaClient();

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function api<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<{ status: number; body: T }> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function login(email: string, password: string): Promise<{ token: string; userId: string }> {
  const res = await api<{ data: { token: string; user: { id: string } } }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  assert(res.status === 200, `Login failed for ${email}: status ${res.status}`);
  return { token: res.body.data.token, userId: res.body.data.user.id };
}

async function run() {
  console.log('🧪 Running YatraBus India concurrency & reliability tests...\n');

  const aarav = await login('aarav@example.in', 'Travel@1234');
  const priya = await login('priya@example.in', 'Travel@1234');
  console.log('  ✓ Logged in both demo passengers (Aarav & Priya)');

  // Pick a future schedule 10 days from now so it never collides with real test bookings
  const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(future);

  const search = await api<{ data: { results: Array<{ id: string }> } }>(
    `/schedules/search?from=Bengaluru&to=Mysuru&date=${dateStr}`
  );
  assert(search.status === 200 && search.body.data.results.length > 0, 'No schedule found for test date');
  const scheduleId = search.body.data.results[0].id;

  const seatMap = await api<{
    data: { seats: Array<{ id: string; seatNumber: string; state: string }> };
  }>(`/schedules/${scheduleId}/seats`, {}, aarav.token);
  const freeSeats = seatMap.body.data.seats.filter((s) => s.state === 'AVAILABLE');
  assert(freeSeats.length >= 7, 'Need at least 7 free seats on test schedule');

  const targetSeat = freeSeats[0];
  console.log(`  ✓ Selected schedule ${scheduleId} on ${dateStr}, target seat ${targetSeat.seatNumber}`);

  const createdBookingIds: string[] = [];

  try {
    // ── TEST 1: Simultaneous Two-User Double-Booking Race ─────────────────
    console.log('\n[Test 1] Simultaneous hold race for the same seat...');
    const payload = JSON.stringify({ scheduleId, seatIds: [targetSeat.id] });

    const [r1, r2] = await Promise.all([
      api<{ data?: { booking?: { id: string } }; code?: string }>('/bookings/hold', { method: 'POST', body: payload }, aarav.token),
      api<{ data?: { booking?: { id: string } }; code?: string }>('/bookings/hold', { method: 'POST', body: payload }, priya.token),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert(
      statuses[0] === 201 && statuses[1] === 409,
      `Expected [201, 409], got [${statuses.join(', ')}]`
    );

    const winner = r1.status === 201 ? { user: aarav, res: r1, name: 'Aarav' } : { user: priya, res: r2, name: 'Priya' };
    const loser = r1.status === 201 ? { user: priya, res: r2, name: 'Priya' } : { user: aarav, res: r1, name: 'Aarav' };
    const winnerBookingId = winner.res.body.data!.booking!.id;
    createdBookingIds.push(winnerBookingId);

    assert(
      loser.res.body.code === 'SEAT_CONFLICT',
      `Expected loser code SEAT_CONFLICT, got ${loser.res.body.code}`
    );

    // Double-check DB row count for target seat
    const allocCount = await prisma.seatAllocation.count({
      where: { scheduleId, busSeatId: targetSeat.id },
    });
    assert(allocCount === 1, `Expected exactly 1 SeatAllocation row, got ${allocCount}`);
    console.log(`  ✓ PASS: ${winner.name} won (201), ${loser.name} rejected (409 SEAT_CONFLICT), DB rows = 1`);

    // ── TEST 2: Max 6 Seats Per User Enforcement ──────────────────────────
    console.log('\n[Test 2] Enforcing maximum 6 seats per user...');
    const sevenSeatIds = freeSeats.slice(1, 8).map((s) => s.id);
    const overLimit = await api(
      '/bookings/hold',
      { method: 'POST', body: JSON.stringify({ scheduleId, seatIds: sevenSeatIds }) },
      loser.user.token
    );
    assert(overLimit.status === 400, `Expected 400 for 7 seats, got ${overLimit.status}`);
    console.log('  ✓ PASS: 7-seat hold rejected with 400 Bad Request');

    // ── TEST 3: Late Payment After Hold Expiry + Auto Refund ──────────────
    console.log('\n[Test 3] Late payment after hold expires when seat is already taken...');
    // Create payment order for winner's HOLD booking
    const orderRes = await api<{ data: { orderId: string } }>(
      '/payments/create-order',
      { method: 'POST', body: JSON.stringify({ bookingId: winnerBookingId }) },
      winner.user.token
    );
    assert(orderRes.status === 201, `Create order failed: ${orderRes.status}`);
    const winnerOrderId = orderRes.body.data.orderId;

    // Force-expire winner's hold in PostgreSQL (simulating 5 minutes passing)
    const past = new Date(Date.now() - 60 * 1000);
    await prisma.$transaction([
      prisma.booking.update({
        where: { id: winnerBookingId },
        data: { holdExpiresAt: past },
      }),
      prisma.seatAllocation.updateMany({
        where: { bookingId: winnerBookingId },
        data: { holdExpiresAt: past },
      }),
    ]);

    // Loser now legitimately holds AND pays for the exact same seat
    const secondHold = await api<{ data: { booking: { id: string } } }>(
      '/bookings/hold',
      { method: 'POST', body: payload },
      loser.user.token
    );
    assert(secondHold.status === 201, `Expected loser to grab expired seat (201), got ${secondHold.status}`);
    const loserBookingId = secondHold.body.data.booking.id;
    createdBookingIds.push(loserBookingId);

    const loserOrder = await api<{ data: { orderId: string } }>(
      '/payments/create-order',
      { method: 'POST', body: JSON.stringify({ bookingId: loserBookingId }) },
      loser.user.token
    );
    const loserPay = await api<{ data: { status: string } }>(
      '/payments/simulate',
      { method: 'POST', body: JSON.stringify({ orderId: loserOrder.body.data.orderId, outcome: 'success', method: 'upi' }) },
      loser.user.token
    );
    assert(loserPay.body.data.status === BookingStatus.CONFIRMED, 'Second user payment should CONFIRM seat');

    // Now the FIRST user's late payment arrives AFTER hold expiry & seat capture
    const latePay = await api<{
      data: { status: string; refund: { razorpayRefundId: string; status: string; amountRupees: number } | null };
    }>(
      '/payments/simulate',
      { method: 'POST', body: JSON.stringify({ orderId: winnerOrderId, outcome: 'success', method: 'card' }) },
      winner.user.token
    );
    assert(latePay.status === 200, `Expected 200 handling late payment, got ${latePay.status}`);
    assert(
      latePay.body.data.status === BookingStatus.LATE_PAYMENT_CONFLICT,
      `Expected LATE_PAYMENT_CONFLICT, got ${latePay.body.data.status}`
    );
    assert(Boolean(latePay.body.data.refund?.razorpayRefundId), 'Expected automatic refund reference');

    // Verify DB integrity: EXACTLY ONE booked allocation for target seat, owned by loser
    const finalAllocs = await prisma.seatAllocation.findMany({
      where: { scheduleId, busSeatId: targetSeat.id },
    });
    assert(finalAllocs.length === 1, `Expected 1 final SeatAllocation, got ${finalAllocs.length}`);
    assert(finalAllocs[0].bookingId === loserBookingId, 'Seat must stay owned by the second user');
    assert(finalAllocs[0].status === AllocationStatus.BOOKED, 'Seat allocation must be BOOKED');

    const refundedPayment = await prisma.payment.findUnique({ where: { razorpayOrderId: winnerOrderId } });
    assert(refundedPayment?.status === PaymentStatus.REFUNDED, `Expected REFUNDED payment, got ${refundedPayment?.status}`);

    console.log(
      `  ✓ PASS: Late payment marked LATE_PAYMENT_CONFLICT, auto-refunded (${latePay.body.data.refund!.razorpayRefundId}), seat stayed exclusively with ${loser.name}!`
    );

    console.log('\n🎉 ALL CONCURRENCY & RELIABILITY TESTS PASSED!');
  } finally {
    // Cleanup test bookings, refunds, payments & seat allocations
    if (createdBookingIds.length > 0) {
      await prisma.seatAllocation.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
      console.log(`  🧹 Cleaned up ${createdBookingIds.length} test booking(s).`);
    }
    await prisma.$disconnect();
  }
}

run().catch(async (err) => {
  console.error('\n❌ TEST FAILED:', err);
  await prisma.$disconnect();
  process.exit(1);
});
