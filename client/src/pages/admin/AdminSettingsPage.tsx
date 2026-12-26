import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Mail, Save, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError, apiRequest } from '../../api/client';
import { AdminLayout } from '../../components/admin/AdminLayout';

interface RefundRule {
  minHoursBefore: number;
  percent: number;
}

interface SettingsData {
  acGstPercent: number;
  nonAcGstPercent: number;
  seatHoldMinutes: number;
  maxSeatsPerUser: number;
  refundRulesJson: RefundRule[];
}

export const AdminSettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [integrations, setIntegrations] = useState<{
    razorpayMode: 'razorpay_test' | 'simulator_test';
    smtpConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    apiRequest<{ success: true; data: { settings: SettingsData } }>('/admin/settings')
      .then((res) => setSettings(res.data.settings))
      .catch(() => toast.error('Failed to load settings.'));
    apiRequest<{
      success: true;
      data: { razorpayMode: 'razorpay_test' | 'simulator_test'; smtpConfigured: boolean };
    }>('/payments/config', { auth: false })
      .then((res) => setIntegrations(res.data))
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ success: true; message: string }>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="GST & Refund Rules Configuration"
      subtitle="Configure GST rates (default: 5% AC, 0% Non-AC), seat hold timer, seat limit, and cancellation refund tiers."
    >
      {!settings ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
          <form
            onSubmit={handleSave}
            className="rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-6"
          >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                AC Bus GST (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={28}
                value={settings.acGstPercent}
                onChange={(e) =>
                  setSettings({ ...settings, acGstPercent: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Non-AC Bus GST (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={28}
                value={settings.nonAcGstPercent}
                onChange={(e) =>
                  setSettings({ ...settings, nonAcGstPercent: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Seat Hold Duration (minutes)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={settings.seatHoldMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, seatHoldMinutes: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Max Seats per User
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={settings.maxSeatsPerUser}
                onChange={(e) =>
                  setSettings({ ...settings, maxSeatsPerUser: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
              />
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
              Cancellation Refund Tiers
            </h2>
            {settings.refundRulesJson.map((rule, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-3 items-center">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 shrink-0">≥ Hours before:</span>
                  <input
                    type="number"
                    min={0}
                    value={rule.minHoursBefore}
                    onChange={(e) => {
                      const next = [...settings.refundRulesJson];
                      next[idx] = { ...rule, minHoursBefore: Number(e.target.value) };
                      setSettings({ ...settings, refundRulesJson: next });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500 shrink-0">Refund %:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rule.percent}
                    onChange={(e) => {
                      const next = [...settings.refundRulesJson];
                      next[idx] = { ...rule, percent: Number(e.target.value) };
                      setSettings({ ...settings, refundRulesJson: next });
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 shadow disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Configuration
          </button>
          </form>

          {/* Live Integration Status (Razorpay Test Keys & SMTP) */}
          <aside className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
              Payment &amp; Email Status
            </h2>

            <div className="rounded-2xl p-4 border bg-slate-50 border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
                <ShieldCheck className="h-4 w-4 text-violet-600" />
                Razorpay Mode
              </div>
              <p className="text-xs font-bold text-teal-700">
                {integrations?.razorpayMode === 'razorpay_test'
                  ? '✓ Live Test Keys Active (rzp_test_...)'
                  : '• Built-in Test Simulator Active'}
              </p>
              <p className="text-[11px] text-slate-500">
                Set <code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>, and{' '}
                <code>RAZORPAY_WEBHOOK_SECRET</code> in <code>server/.env</code> to enable the
                official Razorpay test popup.
              </p>
            </div>

            <div className="rounded-2xl p-4 border bg-slate-50 border-slate-200 space-y-1.5">
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
                <Mail className="h-4 w-4 text-pink-600" />
                Email Transport
              </div>
              <p className="text-xs font-bold text-teal-700 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {integrations?.smtpConfigured
                  ? 'Custom SMTP Configured'
                  : 'Ethereal Dev Preview Fallback'}
              </p>
              <p className="text-[11px] text-slate-500">
                Set <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, and{' '}
                <code>SMTP_PASS</code> in <code>server/.env</code> to deliver real emails.
              </p>
            </div>
          </aside>
        </div>
      )}
    </AdminLayout>
  );
};
