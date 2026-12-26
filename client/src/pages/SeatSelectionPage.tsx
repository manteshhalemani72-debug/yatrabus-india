import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Snowflake,
  Trash2,
  Users,
  Wind,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api/client';
import { getSocket } from '../api/socket';
import { HoldTimer } from '../components/booking/HoldTimer';
import { SeatDTO, SeatMap } from '../components/booking/SeatMap';
import { Navbar } from '../components/layout/Navbar';
import { Gender, useAuth } from '../context/AuthContext';
import { RouteStop } from '../types/search';
import { formatDuration, formatINR } from '../utils/format';

interface SeatMapResponse {
  schedule: {
    id: string;
    departureDateIST: string;
    arrivalDateIST: string;
    departureTimeIST: string;
    arrivalTimeIST: string;
    baseFare: number;
    gstPercent: number;
    route: {
      from: string;
      fromCode: string;
      to: string;
      toCode: string;
      distanceKm: number;
      durationMins: number;
    };
    bus: {
      operatorName: string;
      busName: string;
      busNumber: string;
      acType: 'AC' | 'NON_AC';
      category: string;
      totalSeats: number;
      ratingAvg: number;
    };
  };
  rules: {
    seatHoldMinutes: number;
    maxSeatsPerUser: number;
    userActiveSeatsCount: number;
    acGstPercent: number;
    nonAcGstPercent: number;
  };
  boardingPoints: RouteStop[];
  droppingPoints: RouteStop[];
  seats: SeatDTO[];
  activeHold: {
    id: string;
    pnr: string;
    holdExpiresAt: string;
    seatIds: string[];
    boardingPointId: string | null;
    droppingPointId: string | null;
    totalAmount: number;
    baseSubtotal: number;
    gstPercent: number;
    gstAmount: number;
    passengers: Array<{
      busSeatId: string;
      seatNumber: string;
      name: string;
      age: number;
      gender: Gender;
      seatFare: number;
    }>;
  } | null;
}

interface PassengerFormRow {
  busSeatId: string;
  seatNumber: string;
  name: string;
  age: number;
  gender: Gender;
}

export const SeatSelectionPage: React.FC = () => {
  const { scheduleId } = useParams<{ scheduleId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<SeatMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [holding, setHolding] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [readyForPayment, setReadyForPayment] = useState(false);

  // Boarding / Dropping / Passenger state
  const [boardingPointId, setBoardingPointId] = useState('');
  const [droppingPointId, setDroppingPointId] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [passengers, setPassengers] = useState<PassengerFormRow[]>([]);

  const loadSeatMap = useCallback(async () => {
    if (!scheduleId) return;
    try {
      const res = await apiRequest<{ success: true; data: SeatMapResponse }>(
        `/schedules/${scheduleId}/seats`
      );
      setData(res.data);

      if (res.data.activeHold) {
        setSelectedIds(res.data.activeHold.seatIds);
        setBoardingPointId(
          res.data.activeHold.boardingPointId ?? res.data.boardingPoints[0]?.id ?? ''
        );
        setDroppingPointId(
          res.data.activeHold.droppingPointId ?? res.data.droppingPoints[0]?.id ?? ''
        );
        setPassengers(
          res.data.activeHold.passengers.map((p) => ({
            busSeatId: p.busSeatId,
            seatNumber: p.seatNumber,
            name: p.name,
            age: p.age,
            gender: p.gender,
          }))
        );
      } else {
        setBoardingPointId((prev) => prev || res.data.boardingPoints[0]?.id || '');
        setDroppingPointId((prev) => prev || res.data.droppingPoints[0]?.id || '');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load seat map.');
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    loadSeatMap();
  }, [loadSeatMap]);

  // Real-time Socket.io subscription per schedule room
  useEffect(() => {
    if (!scheduleId) return;
    const socket = getSocket();
    socket.emit('schedule:join', scheduleId);

    const onSeatUpdate = (evt: {
      scheduleId: string;
      seatIds: string[];
      action: 'HELD' | 'RELEASED' | 'BOOKED';
      userId?: string;
      holdExpiresAt?: string | null;
    }) => {
      if (evt.scheduleId !== scheduleId) return;

      setData((prev) => {
        if (!prev) return prev;
        const affected = new Set(evt.seatIds);
        return {
          ...prev,
          seats: prev.seats.map((seat) => {
            if (!affected.has(seat.id)) return seat;
            if (evt.action === 'RELEASED') {
              return { ...seat, state: 'AVAILABLE', holdExpiresAt: null };
            }
            if (evt.action === 'BOOKED') {
              return { ...seat, state: 'BOOKED', holdExpiresAt: null };
            }
            const isMe = user && evt.userId === user.id;
            return {
              ...seat,
              state: isMe ? 'HELD_BY_ME' : 'HELD_BY_OTHER',
              holdExpiresAt: evt.holdExpiresAt ?? null,
            };
          }),
        };
      });

      // Remove newly taken seats from local selection if someone else grabbed them
      if (evt.action !== 'RELEASED' && (!user || evt.userId !== user.id)) {
        setSelectedIds((prev) => {
          const next = prev.filter((id) => !evt.seatIds.includes(id));
          if (next.length !== prev.length) {
            toast('One of your selected seats was just taken by another passenger.', {
              icon: '⚠️',
            });
          }
          return next;
        });
      }
    };

    socket.on('seats:updated', onSeatUpdate);
    return () => {
      socket.emit('schedule:leave', scheduleId);
      socket.off('seats:updated', onSeatUpdate);
    };
  }, [scheduleId, user]);

  const maxSeats = data?.rules.maxSeatsPerUser ?? 6;
  const activeHold = data?.activeHold ?? null;

  const selectedSeats = useMemo(() => {
    if (!data) return [];
    return data.seats.filter((s) => selectedIds.includes(s.id));
  }, [data, selectedIds]);

  const fareSummary = useMemo(() => {
    const subtotal = selectedSeats.reduce((sum, s) => sum + s.fare, 0);
    const gstPercent = data?.schedule.gstPercent ?? 0;
    const gstAmount = Math.round(((subtotal * gstPercent) / 100) * 100) / 100;
    return {
      subtotal,
      gstPercent,
      gstAmount,
      total: Math.round((subtotal + gstAmount) * 100) / 100,
    };
  }, [selectedSeats, data]);

  const handleToggleSeat = (seat: SeatDTO) => {
    if (activeHold) {
      toast('Release your current 5-minute hold first to change seats.', { icon: '⏱️' });
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(seat.id)) return prev.filter((id) => id !== seat.id);
      if (prev.length >= maxSeats) {
        toast.error(`Maximum ${maxSeats} seats allowed per booking.`);
        return prev;
      }
      return [...prev, seat.id];
    });
  };

  const handleHoldSeats = async () => {
    if (!scheduleId || selectedIds.length === 0) return;
    setHolding(true);
    try {
      const res = await apiRequest<{
        success: true;
        message: string;
      }>('/bookings/hold', {
        method: 'POST',
        body: JSON.stringify({
          scheduleId,
          seatIds: selectedIds,
          boardingPointId: boardingPointId || undefined,
          droppingPointId: droppingPointId || undefined,
          contactPhone,
          contactEmail,
        }),
      });
      toast.success(res.message);
      setReadyForPayment(false);
      await loadSeatMap();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to hold seats.');
      await loadSeatMap();
    } finally {
      setHolding(false);
    }
  };

  const handleReleaseHold = async () => {
    if (!activeHold) return;
    setReleasing(true);
    try {
      await apiRequest(`/bookings/${activeHold.id}/hold`, { method: 'DELETE' });
      toast.success('Seats released.');
      setSelectedIds([]);
      setPassengers([]);
      setReadyForPayment(false);
      await loadSeatMap();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to release hold.');
    } finally {
      setReleasing(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHold) return;
    setSavingDetails(true);
    try {
      await apiRequest(`/bookings/${activeHold.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({
          boardingPointId,
          droppingPointId,
          contactPhone,
          contactEmail,
          passengers,
        }),
      });
      setReadyForPayment(true);
      toast.success('Details saved! Redirecting to secure payment...');
      navigate(`/checkout/${activeHold.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save details.');
    } finally {
      setSavingDetails(false);
    }
  };

  const handleHoldExpired = useCallback(() => {
    toast.error('Your 5-minute seat hold expired. Seats have been released.');
    setSelectedIds([]);
    setPassengers([]);
    setReadyForPayment(false);
    loadSeatMap();
  }, [loadSeatMap]);

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-28 gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
          <p className="font-bold text-sm">Loading live seat map...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Navbar />

      {/* Header Strip */}
      <section className="bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 text-white py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              to={`/search?from=${encodeURIComponent(data.schedule.route.from)}&to=${encodeURIComponent(data.schedule.route.to)}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to search results
            </Link>
            <h1 className="text-xl sm:text-2xl font-extrabold flex flex-wrap items-center gap-2">
              {data.schedule.route.from} → {data.schedule.route.to}
              <span className="text-sm font-bold px-2.5 py-0.5 rounded-full bg-white/20">
                {data.schedule.departureTimeIST} IST • {data.schedule.departureDateIST}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-white/90 flex flex-wrap items-center gap-2">
              <strong>{data.schedule.bus.operatorName}</strong>
              <span>• {data.schedule.bus.busName}</span>
              <span className="inline-flex items-center gap-1">
                {data.schedule.bus.acType === 'AC' ? (
                  <Snowflake className="h-3.5 w-3.5" />
                ) : (
                  <Wind className="h-3.5 w-3.5" />
                )}
                {data.schedule.bus.acType === 'AC' ? 'AC (5% GST)' : 'Non-AC (0% GST)'}
              </span>
              <span>• {formatDuration(data.schedule.route.durationMins)}</span>
            </p>
          </div>

          {activeHold && activeHold.holdExpiresAt && (
            <HoldTimer expiresAt={activeHold.holdExpiresAt} onExpire={handleHoldExpired} />
          )}
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 grid grid-cols-1 lg:grid-cols-[1fr_330px] gap-6 items-start">
        {/* Left: Live Seat Map + Passenger Details when held */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">
              {activeHold ? 'Your seats are locked (5-min hold)' : 'Select up to 6 seats'}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
              <span className="h-2 w-2 rounded-full bg-teal-500 animate-ping" />
              Live updates active (Socket.io)
            </span>
          </div>

          <SeatMap
            seats={data.seats}
            selectedIds={selectedIds}
            onToggleSeat={handleToggleSeat}
            disabled={Boolean(activeHold)}
          />

          {/* Step 2: Boarding/Dropping + Passenger Form (visible while seats are held) */}
          {activeHold && (
            <form
              onSubmit={handleSaveDetails}
              className="rounded-3xl bg-white p-6 shadow-sm border border-violet-200 space-y-6"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                    <Users className="h-5 w-5 text-violet-600" />
                    Passenger &amp; Boarding Details
                  </h3>
                  <p className="text-xs text-slate-500">
                    PNR reserved: <strong className="text-violet-700">{activeHold.pnr}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={releasing}
                  onClick={handleReleaseHold}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Release Hold
                </button>
              </div>

              {/* Boarding & Dropping */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-violet-700 mb-1.5">
                    <MapPin className="inline h-3.5 w-3.5 mr-1" />
                    Boarding Point
                  </label>
                  <select
                    required
                    value={boardingPointId}
                    onChange={(e) => setBoardingPointId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
                  >
                    {data.boardingPoints.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.timeIST} — {p.name} ({p.landmark})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-teal-700 mb-1.5">
                    <MapPin className="inline h-3.5 w-3.5 mr-1" />
                    Dropping Point
                  </label>
                  <select
                    required
                    value={droppingPointId}
                    onChange={(e) => setDroppingPointId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  >
                    {data.droppingPoints.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.timeIST} — {p.name} ({p.landmark})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Contact Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Contact Mobile (+91)
                  </label>
                  <input
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Ticket Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-pink-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Per-Seat Passenger Inputs */}
              <div className="space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Passengers
                </p>
                {passengers.map((p, idx) => (
                  <div
                    key={p.busSeatId}
                    className="grid grid-cols-1 sm:grid-cols-[70px_1fr_90px_130px] gap-2.5 items-center rounded-2xl bg-slate-50 p-3 border border-slate-200/80"
                  >
                    <span className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-xl bg-violet-100 text-violet-800 text-xs font-extrabold">
                      Seat {p.seatNumber}
                    </span>
                    <input
                      required
                      placeholder="Full Name"
                      value={p.name}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row
                          )
                        )
                      }
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:ring-2 focus:ring-violet-500 focus:outline-none"
                    />
                    <input
                      type="number"
                      min={1}
                      max={110}
                      required
                      value={p.age}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, age: Number(e.target.value) } : row
                          )
                        )
                      }
                      placeholder="Age"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:ring-2 focus:ring-teal-500 focus:outline-none"
                    />
                    <select
                      value={p.gender}
                      onChange={(e) =>
                        setPassengers((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, gender: e.target.value as Gender }
                              : row
                          )
                        )
                      }
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:ring-2 focus:ring-pink-500 focus:outline-none"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                ))}
              </div>

              {readyForPayment ? (
                <div className="rounded-2xl bg-teal-50 border border-teal-300 p-4 flex items-center gap-3 text-teal-900">
                  <CheckCircle2 className="h-6 w-6 text-teal-600 shrink-0" />
                  <div className="text-sm">
                    <p className="font-extrabold">Ready for Payment (PNR {activeHold.pnr})</p>
                    <p className="text-xs text-teal-800 mt-0.5">
                      Boarding, dropping, and passenger details are saved! Razorpay test-mode
                      UPI/Card/Net Banking checkout &amp; QR/PDF e-tickets unlock in{' '}
                      <strong>Module 4</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={savingDetails}
                  className="w-full py-3.5 rounded-2xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 shadow-lg shadow-pink-500/20 inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {savingDetails && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Details &amp; Continue to Payment
                </button>
              )}
            </form>
          )}
        </div>

        {/* Right: Sticky Fare Summary */}
        <aside className="lg:sticky lg:top-24 rounded-3xl bg-white p-6 shadow-md border border-slate-200/80 space-y-5">
          <h3 className="text-base font-extrabold text-slate-900">Fare Summary</h3>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Selected seats</span>
              <span className="font-extrabold text-slate-900">
                {selectedSeats.length > 0
                  ? selectedSeats.map((s) => s.seatNumber).join(', ')
                  : 'None yet'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">
                Base fare ({selectedSeats.length} seat{selectedSeats.length === 1 ? '' : 's'})
              </span>
              <span className="font-bold text-slate-800">
                {formatINR(fareSummary.subtotal, true)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">
                GST ({fareSummary.gstPercent}%{' '}
                {data.schedule.bus.acType === 'AC' ? 'AC' : 'Non-AC'})
              </span>
              <span className="font-bold text-teal-700">
                {formatINR(fareSummary.gstAmount, true)}
              </span>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between text-base">
              <span className="font-extrabold text-slate-900">Total Payable</span>
              <span className="font-extrabold text-violet-700 text-xl">
                {formatINR(fareSummary.total, true)}
              </span>
            </div>
          </div>

          {!activeHold ? (
            <button
              type="button"
              disabled={selectedIds.length === 0 || holding}
              onClick={handleHoldSeats}
              className="w-full py-3.5 rounded-2xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 shadow-lg shadow-pink-500/20 disabled:bg-slate-200 disabled:bg-none disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition"
            >
              {holding && <Loader2 className="h-4 w-4 animate-spin" />}
              {selectedIds.length > 0
                ? `Hold ${selectedIds.length} Seat${selectedIds.length === 1 ? '' : 's'} (5 Min)`
                : 'Select Seats to Hold'}
            </button>
          ) : (
            <div className="rounded-2xl bg-orange-50 border border-orange-200 p-3.5 text-xs font-semibold text-orange-900">
              Seats are locked exclusively for you in PostgreSQL. Complete details on the left
              before the timer hits 00:00.
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              Protected by PostgreSQL row-level locks &amp; unique constraints so no seat can ever
              be double-booked. Max <strong>{maxSeats} seats</strong> per user per bus.
            </span>
          </div>
        </aside>
      </main>
    </div>
  );
};
