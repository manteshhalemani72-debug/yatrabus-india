import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  Tag,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api/client';
import { HoldTimer } from '../components/booking/HoldTimer';
import { Navbar } from '../components/layout/Navbar';
import { formatINR } from '../utils/format';

type PayMethod = 'upi' | 'card' | 'netbanking';

interface TicketPreview {
  id: string;
  pnr: string;
  status: string;
  baseSubtotal: number;
  gstPercent: number;
  gstAmount: number;
  totalAmount: number;
  contactEmail: string;
  contactPhone: string;
  route: { from: string; to: string };
  bus: { operatorName: string; acType: 'AC' | 'NON_AC' };
  departureDateIST: string;
  departureTimeIST: string;
  boardingPoint?: { name: string; landmark: string } | null;
  droppingPoint?: { name: string; landmark: string } | null;
  passengers: Array<{ id: string; seatNumber: string; name: string; age: number; gender: string }>;
}

interface OrderResponse {
  mode: 'razorpay_test' | 'simulator_test';
  keyId: string | null;
  orderId: string;
  amountPaise: number;
  currency: string;
  pnr: string;
  holdExpiresAt: string;
  routeLabel: string;
  contact: { email: string; phone: string };
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const CheckoutPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState<TicketPreview | null>(null);
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [method, setMethod] = useState<PayMethod>('upi');
  const [failedMsg, setFailedMsg] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountRupees: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!bookingId) return;
    setLoading(true);
    try {
      const tRes = await apiRequest<{ success: true; data: { ticket: TicketPreview } }>(
        `/bookings/${bookingId}/ticket`
      );
      setTicket(tRes.data.ticket);

      if (tRes.data.ticket.status === 'CONFIRMED') {
        navigate(`/ticket/${bookingId}`, { replace: true });
        return;
      }

      const oRes = await apiRequest<{ success: true; data: OrderResponse }>(
        '/payments/create-order',
        {
          method: 'POST',
          body: JSON.stringify({ bookingId }),
        }
      );
      setOrder(oRes.data);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to start checkout.');
    } finally {
      setLoading(false);
    }
  }, [bookingId, navigate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApplyCoupon = async (raw?: string) => {
    const code = (raw ?? couponInput).trim().toUpperCase();
    if (!bookingId || !code) return;
    setApplyingCoupon(true);
    try {
      const res = await apiRequest<{
        success: true;
        message: string;
        data: {
          couponCode: string;
          discountRupees: number;
          baseSubtotal: number;
          gstPercent: number;
          gstAmount: number;
          totalAmount: number;
        };
      }>('/payments/apply-coupon', {
        method: 'POST',
        body: JSON.stringify({ bookingId, couponCode: code }),
      });

      setAppliedCoupon({
        code: res.data.couponCode,
        discountRupees: res.data.discountRupees,
      });
      setCouponInput(res.data.couponCode);
      setTicket((prev) =>
        prev
          ? {
              ...prev,
              baseSubtotal: res.data.baseSubtotal,
              gstAmount: res.data.gstAmount,
              totalAmount: res.data.totalAmount,
            }
          : prev
      );

      // Refresh payment order so order.amountPaise matches the discounted total
      const oRes = await apiRequest<{ success: true; data: OrderResponse }>(
        '/payments/create-order',
        { method: 'POST', body: JSON.stringify({ bookingId }) }
      );
      setOrder(oRes.data);
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid promo code.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRealRazorpay = async () => {
    if (!order || !order.keyId) return;
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      toast.error('Could not load Razorpay Checkout SDK.');
      return;
    }

    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'YatraBus India',
      description: `${order.routeLabel} • PNR ${order.pnr}`,
      order_id: order.orderId,
      prefill: {
        email: order.contact.email,
        contact: order.contact.phone,
      },
      theme: { color: '#7c3aed' },
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        setProcessing(true);
        try {
          const vRes = await apiRequest<{
            success: true;
            data: { status: string; emailPreviewUrl?: string | null };
          }>('/payments/verify', {
            method: 'POST',
            body: JSON.stringify({ ...resp, method }),
          });
          toast.success(
            vRes.data.status === 'CONFIRMED'
              ? 'Payment verified! Ticket confirmed.'
              : 'Payment received after hold expiry — automatic refund initiated.'
          );
          navigate(`/ticket/${bookingId}`, {
            replace: true,
            state: { emailPreviewUrl: vRes.data.emailPreviewUrl ?? null },
          });
        } catch (err) {
          toast.error(err instanceof ApiError ? err.message : 'Verification failed.');
        } finally {
          setProcessing(false);
        }
      },
    });
    rzp.open();
  };

  const handleSimulate = async (outcome: 'success' | 'fail') => {
    if (!order) return;
    setProcessing(true);
    setFailedMsg(null);
    try {
      const res = await apiRequest<{
        success: true;
        data: { status: string; emailPreviewUrl?: string | null; conflictedSeats?: string[] };
      }>('/payments/simulate', {
        method: 'POST',
        body: JSON.stringify({ orderId: order.orderId, outcome, method }),
      });

      if (res.data.status === 'LATE_PAYMENT_CONFLICT') {
        toast.error(
          `Hold expired & seat(s) ${res.data.conflictedSeats?.join(', ')} taken. Auto-refund initiated!`
        );
      } else {
        toast.success('Payment verified! QR e-ticket ready.');
      }

      navigate(`/ticket/${bookingId}`, {
        replace: true,
        state: { emailPreviewUrl: res.data.emailPreviewUrl ?? null },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAYMENT_FAILED') {
        setFailedMsg(err.message);
        toast.error('Payment failed — you can retry while your hold is active.');
      } else {
        toast.error(err instanceof ApiError ? err.message : 'Payment error.');
      }
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-28 gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
          <p className="font-bold text-sm">Preparing secure checkout...</p>
        </div>
      </div>
    );
  }

  if (!ticket || !order) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
          <AlertTriangle className="h-12 w-12 text-orange-500 mx-auto" />
          <h1 className="text-xl font-extrabold text-slate-900">Hold Expired or Unavailable</h1>
          <p className="text-sm text-slate-600">
            Your 5-minute seat hold is no longer active. Please search again to pick new seats.
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 to-pink-500"
          >
            Back to Search
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Navbar />

      <section className="bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 text-white py-5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
              Razorpay Test Mode • Secured Checkout
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold">
              {ticket.route.from} → {ticket.route.to} ({ticket.pnr})
            </h1>
          </div>
          <HoldTimer
            expiresAt={order.holdExpiresAt}
            onExpire={() => {
              toast.error('Hold expired before payment completed.');
              navigate('/');
            }}
          />
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Payment Methods */}
        <section className="rounded-3xl bg-white p-6 shadow-sm border border-slate-200/80 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">Choose Payment Method</h2>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <Lock className="h-3.5 w-3.5" />
              {order.mode === 'razorpay_test' ? 'Razorpay Test Keys Active' : 'Test Mode Simulator'}
            </span>
          </div>

          {order.mode === 'simulator_test' && (
            <div className="rounded-2xl bg-violet-50 border border-violet-200 p-3.5 text-xs text-violet-900">
              <strong>Demo Mode:</strong> No <code>rzp_test_</code> keys are set in{' '}
              <code>server/.env</code> yet. Payments still execute real HMAC-SHA256 signature
              verification, DB transactions, QR signing, PDF generation &amp; Ethereal emails!
            </div>
          )}

          {failedMsg && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-sm text-rose-800">
              <XCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Payment Attempt Failed</p>
                <p className="text-xs mt-0.5">{failedMsg}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'upi' as PayMethod, label: 'UPI', sub: 'GPay / PhonePe / Paytm', icon: Smartphone },
              { id: 'card' as PayMethod, label: 'Card', sub: 'Visa / RuPay / Mastercard', icon: CreditCard },
              { id: 'netbanking' as PayMethod, label: 'Net Banking', sub: 'SBI / HDFC / ICICI', icon: Building2 },
            ].map((m) => {
              const active = method === m.id;
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  className={`p-4 rounded-2xl border-2 text-left transition ${
                    active
                      ? 'border-violet-600 bg-violet-50 shadow-sm'
                      : 'border-slate-200 bg-slate-50 hover:bg-white'
                  }`}
                >
                  <Icon className={`h-5 w-5 mb-2 ${active ? 'text-violet-700' : 'text-slate-500'}`} />
                  <p className="font-extrabold text-sm text-slate-900">{m.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{m.sub}</p>
                </button>
              );
            })}
          </div>

          <div className="pt-2 space-y-3">
            {order.mode === 'razorpay_test' ? (
              <button
                type="button"
                disabled={processing}
                onClick={handleRealRazorpay}
                className="w-full py-4 rounded-2xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 shadow-lg inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {processing && <Loader2 className="h-4 w-4 animate-spin" />}
                Pay {formatINR(ticket.totalAmount, true)} with Razorpay (Test)
              </button>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleSimulate('success')}
                  className="py-3.5 px-5 rounded-2xl font-extrabold text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-105 shadow-lg inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {processing && <Loader2 className="h-4 w-4 animate-spin" />}
                  Pay {formatINR(ticket.totalAmount, true)} (Test Success)
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleSimulate('fail')}
                  className="py-3.5 px-5 rounded-2xl font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <XCircle className="h-4 w-4" />
                  Simulate Failed Payment
                </button>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              Server verifies every payment signature with HMAC-SHA256. Payments arriving after a
              5-minute hold expires are automatically refunded if seats were already taken.
            </span>
          </div>
        </section>

        {/* Booking Summary */}
        <aside className="rounded-3xl bg-white p-6 shadow-md border border-slate-200/80 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900">Journey Summary</h3>
          <div className="text-sm space-y-1">
            <p className="font-bold text-slate-900">{ticket.bus.operatorName}</p>
            <p className="text-xs text-slate-500">
              {ticket.departureDateIST} • {ticket.departureTimeIST} IST
            </p>
            {ticket.boardingPoint && (
              <p className="text-xs text-slate-600 pt-1">
                <strong>Boarding:</strong> {ticket.boardingPoint.name}
              </p>
            )}
            {ticket.droppingPoint && (
              <p className="text-xs text-slate-600">
                <strong>Dropping:</strong> {ticket.droppingPoint.name}
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
            <p className="font-bold text-slate-500 uppercase">Passengers</p>
            {ticket.passengers.map((p) => (
              <div key={p.id} className="flex justify-between font-semibold text-slate-700">
                <span>{p.name} ({p.age})</span>
                <span className="text-violet-700 font-bold">Seat {p.seatNumber}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Tag className="h-3.5 w-3.5 text-pink-500" /> Promo Code
            </label>
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="YATRA100"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold uppercase focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={applyingCoupon || !couponInput.trim()}
                onClick={() => handleApplyCoupon()}
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50"
              >
                {applyingCoupon ? '...' : 'Apply'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['YATRA100', 'FIRST10', 'FESTIVE15'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleApplyCoupon(c)}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-pink-50 text-pink-700 border border-pink-200 hover:bg-pink-100"
                >
                  {c}
                </button>
              ))}
            </div>
            {appliedCoupon && (
              <p className="text-[11px] font-bold text-emerald-700">
                ✓ {appliedCoupon.code} saved {formatINR(appliedCoupon.discountRupees, true)}
              </p>
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Base Subtotal</span>
              <span className="font-bold">{formatINR(ticket.baseSubtotal, true)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>GST ({ticket.gstPercent}% {ticket.bus.acType === 'AC' ? 'AC' : 'Non-AC'})</span>
              <span className="font-bold text-teal-700">{formatINR(ticket.gstAmount, true)}</span>
            </div>
            <div className="flex justify-between text-base pt-2 border-t border-slate-100">
              <span className="font-extrabold text-slate-900">Total Payable</span>
              <span className="font-extrabold text-violet-700 text-xl">
                {formatINR(ticket.totalAmount, true)}
              </span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
