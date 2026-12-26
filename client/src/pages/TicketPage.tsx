import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError, apiRequest, getStoredToken } from '../api/client';
import { Navbar } from '../components/layout/Navbar';
import { formatDuration, formatINR } from '../utils/format';

interface TicketDTO {
  id: string;
  pnr: string;
  status: string;
  baseSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  contactPhone: string;
  contactEmail: string;
  qrDataUrl: string | null;
  qrVerifiedAt: string | null;
  emailSentAt: string | null;
  route: { from: string; fromCode: string; to: string; toCode: string; durationMins: number };
  bus: { operatorName: string; busName: string; busNumber: string; acType: 'AC' | 'NON_AC'; category: string };
  departureDateIST: string;
  departureTimeIST: string;
  arrivalDateIST: string;
  arrivalTimeIST: string;
  boardingPoint?: { name: string; landmark: string } | null;
  droppingPoint?: { name: string; landmark: string } | null;
  passengers: Array<{ id: string; seatNumber: string; name: string; age: number; gender: string; seatFare: number }>;
  refunds: Array<{ id: string; razorpayRefundId: string | null; reason: string; amountRupees: number; status: string }>;
}

export const TicketPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const location = useLocation();
  const emailPreviewUrl = (location.state as { emailPreviewUrl?: string | null } | null)?.emailPreviewUrl ?? null;

  const [ticket, setTicket] = useState<TicketDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!bookingId) return;
    apiRequest<{ success: true; data: { ticket: TicketDTO } }>(`/bookings/${bookingId}/ticket`)
      .then((res) => setTicket(res.data.ticket))
      .catch((err) => toast.error(err instanceof ApiError ? err.message : 'Unable to load ticket.'))
      .finally(() => setLoading(false));
  }, [bookingId]);

  const handleDownloadPdf = async () => {
    if (!ticket) return;
    setDownloading(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token = getStoredToken();
      const res = await fetch(`${apiBase}/bookings/${ticket.id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('PDF download failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `YatraBus-${ticket.pnr}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded YatraBus-${ticket.pnr}.pdf`);
    } catch {
      toast.error('Unable to download PDF ticket.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading || !ticket) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-28 gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
          <p className="font-bold text-sm">Loading your e-ticket...</p>
        </div>
      </div>
    );
  }

  const isConfirmed = ticket.status === 'CONFIRMED';
  const isConflict = ticket.status === 'LATE_PAYMENT_CONFLICT';

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-pink-50/40 to-teal-50 pb-16">
      <Navbar />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Status Banner */}
        {isConfirmed && (
          <div className="rounded-3xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white p-5 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-9 w-9 text-teal-100 shrink-0" />
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold">Booking Confirmed!</h1>
                <p className="text-sm text-teal-50">
                  PNR <strong>{ticket.pnr}</strong> • Show this QR code while boarding.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-teal-800 font-extrabold text-sm hover:bg-teal-50 shadow disabled:opacity-60"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Download PDF Ticket
            </button>
          </div>
        )}

        {isConflict && (
          <div className="rounded-3xl bg-orange-50 border-2 border-orange-300 p-6 text-orange-950 space-y-2">
            <div className="flex items-center gap-2 font-extrabold text-lg">
              <AlertTriangle className="h-6 w-6 text-orange-600" />
              Late Payment Conflict — Auto Refund Initiated
            </div>
            <p className="text-sm">
              Your payment arrived after the 5-minute hold expired and the seat(s) were already
              taken by another passenger. To guarantee zero double-booking, we initiated a{' '}
              <strong>100% refund</strong>.
            </p>
            {ticket.refunds[0] && (
              <p className="text-xs font-bold bg-white/80 inline-block px-3 py-1.5 rounded-lg border border-orange-200">
                Refund Ref: {ticket.refunds[0].razorpayRefundId ?? ticket.refunds[0].id} •{' '}
                {formatINR(ticket.refunds[0].amountRupees, true)} ({ticket.refunds[0].status})
              </p>
            )}
          </div>
        )}

        {emailPreviewUrl && (
          <div className="rounded-2xl bg-violet-50 border border-violet-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-violet-900">
            <span className="inline-flex items-center gap-2 font-semibold">
              <Mail className="h-4 w-4 text-violet-600" />
              Confirmation email (with PDF attached) sent to <strong>{ticket.contactEmail}</strong>
            </span>
            <a
              href={emailPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-violet-700 hover:underline"
            >
              Preview Email <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* E-Ticket Card */}
        <article className="rounded-3xl bg-white shadow-xl border border-slate-200/80 overflow-hidden">
          <div
            className="h-2.5 w-full"
            style={{
              background:
                'linear-gradient(90deg, #7c3aed 0%, #ec4899 35%, #f97316 70%, #14b8a6 100%)',
            }}
          />

          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-[1fr_210px] gap-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    PNR Number
                  </span>
                  <p className="text-2xl font-extrabold text-violet-700 tracking-wide">
                    {ticket.pnr}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                    isConfirmed
                      ? 'bg-emerald-100 text-emerald-800'
                      : isConflict
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {ticket.status.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3 border-y border-dashed border-slate-200">
                <div>
                  <p className="text-xl font-extrabold text-slate-900">{ticket.route.from}</p>
                  <p className="text-sm font-bold text-violet-700">{ticket.departureTimeIST} IST</p>
                  <p className="text-xs text-slate-500">{ticket.departureDateIST}</p>
                </div>
                <div className="text-center text-xs font-bold text-slate-500">
                  {formatDuration(ticket.route.durationMins)}
                  <div className="h-0.5 w-20 sm:w-28 bg-gradient-to-r from-violet-400 to-teal-400 my-1 rounded-full" />
                  {ticket.bus.acType === 'AC' ? 'AC' : 'Non-AC'}
                </div>
                <div className="text-right">
                  <p className="text-xl font-extrabold text-slate-900">{ticket.route.to}</p>
                  <p className="text-sm font-bold text-teal-700">{ticket.arrivalTimeIST} IST</p>
                  <p className="text-xs text-slate-500">{ticket.arrivalDateIST}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-slate-50 p-3 border border-slate-200/70">
                  <p className="font-extrabold text-violet-700 uppercase flex items-center gap-1 mb-1">
                    <MapPin className="h-3.5 w-3.5" /> Boarding
                  </p>
                  <p className="font-bold text-slate-900">{ticket.boardingPoint?.name ?? '—'}</p>
                  <p className="text-slate-500">{ticket.boardingPoint?.landmark ?? ''}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3 border border-slate-200/70">
                  <p className="font-extrabold text-teal-700 uppercase flex items-center gap-1 mb-1">
                    <MapPin className="h-3.5 w-3.5" /> Dropping
                  </p>
                  <p className="font-bold text-slate-900">{ticket.droppingPoint?.name ?? '—'}</p>
                  <p className="text-slate-500">{ticket.droppingPoint?.landmark ?? ''}</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                  Passengers ({ticket.passengers.length})
                </p>
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 overflow-hidden">
                  {ticket.passengers.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <span className="font-extrabold text-slate-900">{p.name}</span>
                        <span className="text-xs text-slate-500 ml-2">
                          {p.age} yrs • {p.gender}
                        </span>
                      </div>
                      <span className="font-extrabold text-violet-700 bg-violet-50 px-2.5 py-0.5 rounded-lg text-xs">
                        Seat {p.seatNumber}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Signed QR Code Column */}
            <div className="flex flex-col items-center justify-between gap-4 border-t md:border-t-0 md:border-l border-dashed border-slate-200 pt-5 md:pt-0 md:pl-6">
              {ticket.qrDataUrl ? (
                <div className="text-center">
                  <div className="p-3 rounded-2xl bg-white border-2 border-slate-200 shadow-sm inline-block">
                    <img
                      src={ticket.qrDataUrl}
                      alt={`Boarding QR for PNR ${ticket.pnr}`}
                      className="h-40 w-40 object-contain"
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 mt-2">
                    HMAC-Signed QR Ticket
                  </p>
                </div>
              ) : (
                <div className="h-40 w-40 rounded-2xl bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-400 text-center p-4">
                  QR unavailable for this status
                </div>
              )}

              <div className="w-full rounded-2xl bg-violet-50 p-3.5 text-xs space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Base Fare</span>
                  <span className="font-bold">{formatINR(ticket.baseSubtotal, true)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST ({ticket.gstPercent}%)</span>
                  <span className="font-bold text-teal-700">{formatINR(ticket.gstAmount, true)}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-violet-900 pt-1.5 border-t border-violet-200">
                  <span>Total</span>
                  <span>{formatINR(ticket.totalAmount, true)}</span>
                </div>
              </div>
            </div>
          </div>
        </article>

        <div className="flex justify-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-200 shadow-sm hover:bg-slate-50"
          >
            <Search className="h-4 w-4 text-violet-600" />
            Book Another Journey
          </Link>
        </div>
      </main>
    </div>
  );
};
