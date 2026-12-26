import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bus, Download, IndianRupee, Loader2, Percent, Ticket, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiRequest, getStoredToken } from '../../api/client';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { formatINR } from '../../utils/format';

interface DashboardData {
  kpis: {
    totalRevenue: number;
    totalGstCollected: number;
    confirmedBookings: number;
    totalSeatsSold: number;
    occupancyRate: number;
    activeBuses: number;
    activeRoutes: number;
    activeSchedules: number;
    cancelledCount: number;
    conflictCount: number;
    totalRefunded: number;
  };
  popularRoutes: Array<{ route: string; bookings: number; seats: number; revenue: number }>;
  revenueSeries: Array<{ date: string; revenue: number; bookings: number }>;
  recentBookings: Array<{
    id: string;
    pnr: string;
    status: string;
    passenger: string;
    route: string;
    seatCount: number;
    totalAmount: number;
    createdAtIST: string;
  }>;
}

const COLORS = ['#7c3aed', '#ec4899', '#f97316', '#14b8a6', '#8b5cf6', '#f43f5e'];

export const AdminDashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token = getStoredToken();
      const res = await fetch(`${apiBase}/admin/export-bookings`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yatrabus-bookings.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported bookings CSV!');
    } catch {
      toast.error('Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    apiRequest<{ success: true; data: DashboardData }>('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch(() => toast.error('Failed to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminLayout
      title="Revenue & Occupancy Dashboard"
      subtitle="Live metrics across revenue (₹), GST collected, seat occupancy, and popular Indian routes."
    >
      {loading || !data ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Gross Revenue',
                value: formatINR(data.kpis.totalRevenue, true),
                sub: `GST collected: ${formatINR(data.kpis.totalGstCollected, true)}`,
                icon: IndianRupee,
                bg: 'from-violet-600 to-purple-700',
              },
              {
                label: 'Occupancy Rate',
                value: `${data.kpis.occupancyRate}%`,
                sub: `${data.kpis.totalSeatsSold} seats sold`,
                icon: Percent,
                bg: 'from-teal-500 to-emerald-600',
              },
              {
                label: 'Confirmed Bookings',
                value: data.kpis.confirmedBookings.toLocaleString('en-IN'),
                sub: `${data.kpis.cancelledCount} cancelled • ${data.kpis.conflictCount} conflicts`,
                icon: Ticket,
                bg: 'from-pink-500 to-rose-600',
              },
              {
                label: 'Active Fleet',
                value: `${data.kpis.activeBuses} Buses`,
                sub: `${data.kpis.activeRoutes} routes • ${data.kpis.activeSchedules.toLocaleString('en-IN')} schedules`,
                icon: Bus,
                bg: 'from-orange-500 to-amber-600',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className={`rounded-3xl p-5 text-white bg-gradient-to-br ${kpi.bg} shadow-md`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-white/85">
                      {kpi.label}
                    </span>
                    <Icon className="h-5 w-5 text-white/80" />
                  </div>
                  <p className="text-2xl font-extrabold">{kpi.value}</p>
                  <p className="text-xs text-white/85 mt-1">{kpi.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm">
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2 mb-4">
                <TrendingUp className="h-5 w-5 text-violet-600" />
                Popular Routes by Revenue (₹)
              </h2>
              {data.popularRoutes.length === 0 ? (
                <p className="text-sm text-slate-500 py-14 text-center">
                  Confirm a booking to see route revenue analytics.
                </p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.popularRoutes}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="route" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val: number) => formatINR(val, true)} />
                      <Bar dataKey="revenue" radius={[8, 8, 0, 0]}>
                        {data.popularRoutes.map((_, idx) => (
                          <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm">
              <h2 className="font-extrabold text-slate-900 mb-4">Daily Revenue Trend (IST)</h2>
              {data.revenueSeries.length === 0 ? (
                <p className="text-sm text-slate-500 py-14 text-center">
                  Daily revenue chart will populate as bookings arrive.
                </p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.revenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(val: number) => formatINR(val, true)} />
                      <Bar dataKey="revenue" fill="#14b8a6" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Recent Bookings Table */}
          <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-extrabold text-slate-900">Recent Bookings</h2>
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500">
                  Total refunded: {formatINR(data.kpis.totalRefunded, true)}
                </span>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-violet-600 to-teal-500 shadow disabled:opacity-60"
                >
                  {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  Export CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">PNR</th>
                    <th className="px-5 py-3">Passenger</th>
                    <th className="px-5 py-3">Route</th>
                    <th className="px-5 py-3">Seats</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Created (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentBookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                        No bookings recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.recentBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-extrabold text-violet-700">{b.pnr}</td>
                        <td className="px-5 py-3 font-semibold text-slate-800">{b.passenger}</td>
                        <td className="px-5 py-3 text-slate-600">{b.route}</td>
                        <td className="px-5 py-3">{b.seatCount}</td>
                        <td className="px-5 py-3 font-bold">{formatINR(b.totalAmount, true)}</td>
                        <td className="px-5 py-3">
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              b.status === 'CONFIRMED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {b.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500">{b.createdAtIST}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
};
