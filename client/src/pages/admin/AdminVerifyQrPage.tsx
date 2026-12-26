import React, { useEffect, useRef, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Camera, CheckCircle2, Loader2, QrCode, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError, apiRequest } from '../../api/client';
import { AdminLayout } from '../../components/admin/AdminLayout';

interface VerifyResult {
  valid: boolean;
  alreadyCheckedIn?: boolean;
  signatureVerified?: boolean;
  message: string;
  data?: {
    pnr: string;
    status: string;
    verifiedAtIST: string;
    route: string;
    departureIST: string;
    bus: string;
    boarding: string;
    passengers: Array<{ seatNumber: string; name: string; age: number; gender: string }>;
  };
}

export const AdminVerifyQrPage: React.FC = () => {
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  const verifyCode = async (raw: string) => {
    if (!raw.trim()) return;
    setChecking(true);
    setResult(null);
    try {
      const res = await apiRequest<VerifyResult & { success: boolean }>(
        '/admin/verify-ticket',
        {
          method: 'POST',
          body: JSON.stringify({ code: raw.trim() }),
        }
      );
      setResult(res);
      toast.success(res.alreadyCheckedIn ? 'Already checked in!' : 'Ticket verified!');
    } catch (err) {
      if (err instanceof ApiError) {
        setResult({ valid: false, message: err.message });
        toast.error(err.message);
      } else {
        setResult({ valid: false, message: 'Verification request failed.' });
      }
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (!scannerOpen) return;
    const scanner = new Html5QrcodeScanner(
      'qr-reader-box',
      { fps: 10, qrbox: 220 },
      false
    );
    scanner.render(
      (decodedText) => {
        setCode(decodedText);
        scanner.clear().catch(() => {});
        setScannerOpen(false);
        verifyCode(decodedText);
      },
      () => {}
    );
    scannerRef.current = scanner;

    return () => {
      scanner.clear().catch(() => {});
    };
  }, [scannerOpen]);

  return (
    <AdminLayout
      title="Verify QR E-Tickets"
      subtitle="Scan a boarding QR code with camera or enter a PNR / paste signed QR JSON."
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <QrCode className="h-5 w-5 text-violet-600" /> Scanner &amp; Manual Lookup
            </h2>
            <button
              type="button"
              onClick={() => setScannerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100"
            >
              <Camera className="h-4 w-4" />
              {scannerOpen ? 'Stop Camera' : 'Open Camera Scanner'}
            </button>
          </div>

          {scannerOpen && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 p-2 bg-slate-50">
              <div id="qr-reader-box" />
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifyCode(code);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-bold text-slate-600">
              PNR Number or Signed QR Payload
            </label>
            <textarea
              rows={3}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder='e.g. YB2612268FYE or {"pnr":"...","sig":"..."}'
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={checking || !code.trim()}
              className="w-full py-3 rounded-xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 shadow inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {checking && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify Ticket &amp; Check In
            </button>
          </form>
        </div>

        {/* Result Card */}
        <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm min-h-[240px] flex flex-col justify-center">
          {!result ? (
            <p className="text-center text-sm text-slate-400 font-semibold">
              Scan a ticket QR or enter a PNR to see verification status.
            </p>
          ) : result.valid && result.data ? (
            <div className="space-y-4">
              <div
                className={`rounded-2xl p-4 flex items-start gap-3 ${
                  result.alreadyCheckedIn
                    ? 'bg-amber-50 border border-amber-300 text-amber-900'
                    : 'bg-emerald-50 border border-emerald-300 text-emerald-900'
                }`}
              >
                <CheckCircle2 className="h-6 w-6 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    {result.alreadyCheckedIn ? 'Already Scanned Earlier' : 'Valid Ticket — Cleared to Board!'}
                  </p>
                  <p className="text-xs mt-0.5">{result.message}</p>
                </div>
              </div>

              <div className="text-sm space-y-1.5">
                <p><strong>PNR:</strong> {result.data.pnr}</p>
                <p><strong>Route:</strong> {result.data.route}</p>
                <p><strong>Departure:</strong> {result.data.departureIST}</p>
                <p><strong>Bus:</strong> {result.data.bus}</p>
                <p><strong>Boarding:</strong> {result.data.boarding}</p>
                <p><strong>Verified At:</strong> {result.data.verifiedAtIST}</p>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-1 text-xs">
                <p className="font-extrabold uppercase text-slate-500">Passengers</p>
                {result.data.passengers.map((p) => (
                  <div key={p.seatNumber} className="flex justify-between font-semibold">
                    <span>{p.name} ({p.age}, {p.gender})</span>
                    <span className="text-violet-700 font-bold">Seat {p.seatNumber}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-rose-50 border border-rose-300 p-5 flex items-start gap-3 text-rose-900">
              <XCircle className="h-7 w-7 text-rose-600 shrink-0" />
              <div>
                <p className="font-extrabold text-base">Verification Failed</p>
                <p className="text-sm mt-1">{result.message}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
};
