import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  Loader2,
  MapPin,
  QrCode,
  Star,
  Ticket,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { ApiError, apiRequest } from '../api/client';
import { Navbar } from '../components/layout/Navbar';
import { formatINR } from '../utils/format';

interface MyBookingItem {
  id: string;
  pnr: string;
  status: string;
  tab: 'UPCOMING' | 'COMPLETED' | 'CANCELLED';
  canCancel: boolean;
  canReview: boolean;
  seatCount: number;
  baseSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  qrVerifiedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  departureDateIST: string;
  departureTimeIST: string;
  arrivalDateIST: string;
  arrivalTimeIST: string;
  route: { from: string; fromCode: string; to: string; toCode: string };
  bus: { operatorName: string; busName: string; busNumber: string; acType: string; category: string };
  boardingPoint: { name: string } | null;
  droppingPoint: { name: string } | null;
  seats: string[];
  refund: {
    id: string;
    razorpayRefundId: string | null;
    refundPercent: number;
    amountRupees: number;
    status: string;
  } | null;
  review: { rating: number; comment: string | null } | null;
}

interface RefundPreview {
  pnr: string;
  totalPaid: number;
  hoursBeforeDeparture: number;
  refundPercent: number;
  refundAmountRupees: number;
  cancellationFeeRupees: number;
  rules: Array<{ minHoursBefore: number; percent: number }>;
}

type TabKey = 'UPCOMING' | 'COMPLETED' | 'CANCELLED';

export const MyBookingsPage: React.FC = () => {
  const [bookings, setBookings] = useState<MyBookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>('UPCOMING');

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<MyBookingItem | null>(null);
  const [refundPreview, setRefundPreview] = useState<RefundPreview | null>(null);
  const [cancelReason, setCancelReason] = useState('Change of travel plans');
  const [cancelling, setCancelling] = useState(false);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<MyBookingItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: true; data: { bookings: MyBookingItem[] } }>(
        '/bookings/my'
      );
      setBookings(res.data.bookings);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const openCancelModal = async (booking: MyBookingItem) => {
    setCancelTarget(booking);
    setRefundPreview(null);
    setCancelReason('Change of travel plans');
    try {
      const res = await apiRequest<{ success: true; data: RefundPreview }>(
        `/bookings/${booking.id}/refund-preview`
      );
      setRefundPreview(res.data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not fetch refund rules.');
      setCancelTarget(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await apiRequest<{ success: true; message: string }>(
        `/bookings/${cancelTarget.id}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      toast.success(res.message);
      setCancelTarget(null);
      await loadBookings();
      setTab('CANCELLED');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cancellation failed.');
    } finally {
      setCancelling(false);
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      await apiRequest(`/bookings/${reviewTarget.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      toast.success('Thanks for rating your journey!');
      setReviewTarget(null);
      setComment('');
      setRating(5);
      await loadBookings();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not submit rating.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const filtered = bookings.filter((b) => b.tab === tab);
  const counts = {
    UPCOMING: bookings.filter((b) => b.tab === 'UPCOMING').length,
    COMPLETED: bookings.filter((b) => b.tab === 'COMPLETED').length,
    CANCELLED: bookings.filter((b) => b.tab === 'CANCELLED').length,
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Navbar />

      <section className="bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 text-white py-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
              <Ticket className="h-7 w-7 text-amber-200" />
              My Bookings
            </h1>
            <p className="text-sm text-white/90 mt-1">
              View QR e-tickets, download PDFs, cancel with instant refund preview, or rate completed trips.
            </p>
          </div>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl bg-white text-violet-700 font-extrabold text-sm shadow hover:bg-amber-50"
          >
            + Book New Trip
          </Link>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Tabs */}
        <div className="inline-flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          {(['UPCOMING', 'COMPLETED', 'CANCELLED'] as TabKey[]).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-pink-500 text-white shadow'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.charAt(0) + t.slice(1).toLowerCase()} ({counts[t]})
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
            <p className="text-sm font-bold">Loading your journeys...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl bg-white p-12 text-center border border-slate-200/80 shadow-sm space-y-3">
            <Bus className="h-10 w-10 text-violet-400 mx-auto" />
            <h2 className="text-lg font-extrabold text-slate-900">
              No {tab.toLowerCase()} bookings yet
            </h2>
            <p className="text-sm text-slate-500">
              Explore buses across 12 Indian cities and book your next ride.
            </p>
            <Link
              to="/"
              className="inline-flex px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-violet-600 to-teal-500 shadow"
            >
              Search Buses
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((b) => (
              <article
                key={b.id}
                className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800">
                        PNR: {b.pnr}
                      </span>
                      <span
                        className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                          b.status === 'CONFIRMED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'HOLD'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {b.status.replace(/_/g, ' ')}
                      </span>
                      {b.qrVerifiedAt && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800">
                          Boarded ✓
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-extrabold text-slate-900">
                      {b.route.from} → {b.route.to}
                    </h3>
                    <p className="text-xs sm:text-sm font-semibold text-slate-600">
                      {b.bus.operatorName} ({b.bus.acType === 'AC' ? 'AC' : 'Non-AC'}) •{' '}
                      {b.departureDateIST} at {b.departureTimeIST} IST
                    </p>
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-teal-600" />
                      Seats: <strong className="text-slate-800">{b.seats.join(', ')}</strong>
                      {b.boardingPoint && <span>• Boarding: {b.boardingPoint.name}</span>}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-semibold text-slate-400">Total Paid</p>
                    <p className="text-2xl font-extrabold text-violet-700">
                      {formatINR(b.totalAmount, true)}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      incl. {b.gstPercent}% GST ({formatINR(b.gstAmount, true)})
                    </p>
                  </div>
                </div>

                {b.refund && (
                  <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-2.5 text-xs font-semibold text-orange-900">
                    Refund {b.refund.status}: <strong>{formatINR(b.refund.amountRupees, true)}</strong> (
                    {b.refund.refundPercent}%)
                    {b.refund.razorpayRefundId && ` • Ref: ${b.refund.razorpayRefundId}`}
                  </div>
                )}

                {b.review && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                    <strong>Your Rating: {b.review.rating}/5</strong>
                    {b.review.comment && <span>— “{b.review.comment}”</span>}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2.5">
                  {b.status === 'HOLD' && (
                    <Link
                      to={`/checkout/${b.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-orange-500 to-pink-500 shadow"
                    >
                      Complete Payment
                    </Link>
                  )}
                  {b.status === 'CONFIRMED' && (
                    <Link
                      to={`/ticket/${b.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-violet-600 to-teal-500 shadow"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      View QR &amp; PDF
                    </Link>
                  )}
                  {b.canCancel && (
                    <button
                      type="button"
                      onClick={() => openCancelModal(b)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Ticket
                    </button>
                  )}
                  {b.canReview && (
                    <button
                      type="button"
                      onClick={() => setReviewTarget(b)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100"
                    >
                      <Star className="h-3.5 w-3.5" />
                      Rate Journey
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2 text-rose-700 font-extrabold text-lg">
                <AlertTriangle className="h-5 w-5" />
                Cancel Booking {cancelTarget.pnr}
              </div>
              <button onClick={() => setCancelTarget(null)} aria-label="Close modal">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {!refundPreview ? (
              <div className="py-6 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
              </div>
            ) : (
              <>
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Time before departure</span>
                    <span className="font-bold">{refundPreview.hoursBeforeDeparture} hrs</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Paid</span>
                    <span className="font-bold">{formatINR(refundPreview.totalPaid, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cancellation Fee</span>
                    <span className="font-bold text-rose-600">
                      -{formatINR(refundPreview.cancellationFeeRupees, true)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-base">
                    <span className="font-extrabold">Refund ({refundPreview.refundPercent}%)</span>
                    <span className="font-extrabold text-teal-700">
                      {formatINR(refundPreview.refundAmountRupees, true)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Reason (optional)
                  </label>
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCancelTarget(null)}
                    className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
                  >
                    Keep Ticket
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={confirmCancel}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60"
                  >
                    {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
                    Confirm Cancellation
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <form
            onSubmit={submitReview}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="font-extrabold text-lg text-slate-900">
                Rate {reviewTarget.bus.operatorName}
              </h3>
              <button type="button" onClick={() => setReviewTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                  className="p-1"
                >
                  <Star
                    className={`h-8 w-8 transition ${
                      n <= rating ? 'fill-amber-400 text-amber-500 scale-110' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Comments (optional)
              </label>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Cleanliness, punctuality, comfort..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-violet-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReview}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-extrabold text-white bg-gradient-to-r from-violet-600 to-pink-500 disabled:opacity-60"
              >
                {submittingReview && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Rating
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
