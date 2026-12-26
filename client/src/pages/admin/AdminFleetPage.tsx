import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError, apiRequest } from '../../api/client';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { formatINR, getTodayIST } from '../../utils/format';

interface FleetData {
  buses: Array<{ id: string; operatorName: string; busNumber: string; busName: string; acType: string; category: string; totalSeats: number }>;
  routes: Array<{ id: string; distanceKm: number; durationMins: number; baseFare: number; sourceCity: { name: string }; destCity: { name: string } }>;
  cities: Array<{ id: string; name: string; code: string }>;
  schedules: Array<{ id: string; status: string; baseFare: number; departureDateIST: string; departureTimeIST: string; busLabel: string; acType: string; routeLabel: string }>;
}

export const AdminFleetPage: React.FC = () => {
  const [data, setData] = useState<FleetData | null>(null);
  const [loading, setLoading] = useState(true);

  // Add Bus form
  const [operatorName, setOperatorName] = useState('');
  const [busNumber, setBusNumber] = useState('');
  const [busName, setBusName] = useState('');
  const [acType, setAcType] = useState<'AC' | 'NON_AC'>('AC');
  const [category, setCategory] = useState<'SLEEPER' | 'SEATER' | 'SEMI_SLEEPER'>('SLEEPER');
  const [layoutCode, setLayoutCode] = useState<'2+1_SLEEPER' | '2+2_SEATER' | '2+1_HYBRID'>('2+1_SLEEPER');

  // Add Route form
  const [routeFromId, setRouteFromId] = useState('');
  const [routeToId, setRouteToId] = useState('');
  const [routeKm, setRouteKm] = useState('320');
  const [routeMins, setRouteMins] = useState('360');
  const [routeFare, setRouteFare] = useState('750');

  // Add Schedule form
  const [schedBusId, setSchedBusId] = useState('');
  const [schedRouteId, setSchedRouteId] = useState('');
  const [schedDate, setSchedDate] = useState(getTodayIST());
  const [schedTime, setSchedTime] = useState('21:30');
  const [schedFare, setSchedFare] = useState('950');
  const [repeatDays, setRepeatDays] = useState('1');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: true; data: FleetData }>('/admin/fleet');
      setData(res.data);
      setSchedBusId((p) => p || res.data.buses[0]?.id || '');
      setSchedRouteId((p) => p || res.data.routes[0]?.id || '');
      setRouteFromId((p) => p || res.data.cities[0]?.id || '');
      setRouteToId((p) => p || res.data.cities[1]?.id || '');
    } catch {
      toast.error('Failed to load fleet data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddBus = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ success: true; message: string }>('/admin/buses', {
        method: 'POST',
        body: JSON.stringify({ operatorName, busNumber, busName, acType, category, layoutCode }),
      });
      toast.success(res.message);
      setOperatorName('');
      setBusNumber('');
      setBusName('');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to add bus.');
    }
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (routeFromId === routeToId) {
      toast.error('Source and destination cities must be different.');
      return;
    }
    try {
      const res = await apiRequest<{ success: true; message: string }>('/admin/routes', {
        method: 'POST',
        body: JSON.stringify({
          sourceCityId: routeFromId,
          destCityId: routeToId,
          distanceKm: Number(routeKm),
          durationMins: Number(routeMins),
          baseFare: Number(routeFare),
        }),
      });
      toast.success(res.message);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create route.');
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ success: true; message: string }>('/admin/schedules', {
        method: 'POST',
        body: JSON.stringify({
          busId: schedBusId,
          routeId: schedRouteId,
          date: schedDate,
          departureTime: schedTime,
          baseFare: Number(schedFare),
          repeatDays: Number(repeatDays),
        }),
      });
      toast.success(res.message);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create schedule.');
    }
  };

  const handleUpdateFare = async (scheduleId: string, currentFare: number) => {
    const raw = window.prompt('Enter new base fare in ₹:', String(currentFare));
    if (!raw) return;
    const fare = Number(raw);
    if (!Number.isFinite(fare) || fare < 50) {
      toast.error('Enter a valid fare (≥ ₹50).');
      return;
    }
    try {
      await apiRequest(`/admin/schedules/${scheduleId}`, {
        method: 'PATCH',
        body: JSON.stringify({ baseFare: fare }),
      });
      toast.success(`Fare updated to ₹${fare}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update fare.');
    }
  };

  return (
    <AdminLayout
      title="Buses, Routes & Schedules"
      subtitle="Add fleet coaches (auto-generates seat maps), schedule departures in IST, and adjust fares."
    >
      {loading || !data ? (
        <div className="py-24 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Add Bus Form */}
            <form
              onSubmit={handleAddBus}
              className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4"
            >
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-violet-600" /> Add New Bus
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Operator (e.g. SRS Travels)"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  required
                  placeholder="Bus No. (e.g. KA-01-XY-9999)"
                  value={busNumber}
                  onChange={(e) => setBusNumber(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
                />
                <input
                  required
                  placeholder="Model (e.g. Volvo Multi-Axle)"
                  value={busName}
                  onChange={(e) => setBusName(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                />
                <select
                  value={acType}
                  onChange={(e) => setAcType(e.target.value as 'AC' | 'NON_AC')}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                >
                  <option value="AC">AC (5% GST)</option>
                  <option value="NON_AC">Non-AC (0% GST)</option>
                </select>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as 'SLEEPER' | 'SEATER' | 'SEMI_SLEEPER')}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                >
                  <option value="SLEEPER">Sleeper</option>
                  <option value="SEATER">Seater</option>
                  <option value="SEMI_SLEEPER">Semi-Sleeper</option>
                </select>
                <select
                  value={layoutCode}
                  onChange={(e) => setLayoutCode(e.target.value as '2+1_SLEEPER' | '2+2_SEATER' | '2+1_HYBRID')}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                >
                  <option value="2+1_SLEEPER">2+1 Sleeper (30 berths, Lower+Upper)</option>
                  <option value="2+2_SEATER">2+2 Seater (40 seats, Lower)</option>
                  <option value="2+1_HYBRID">2+1 Hybrid (36 seats/berths)</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-violet-600 to-pink-500 shadow"
              >
                Add Bus &amp; Generate Seats
              </button>
            </form>

            {/* Add Route Form */}
            <form
              onSubmit={handleAddRoute}
              className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4"
            >
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-pink-600" /> Create New Route
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={routeFromId}
                  onChange={(e) => setRouteFromId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                >
                  {data.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      From: {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <select
                  value={routeToId}
                  onChange={(e) => setRouteToId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                >
                  {data.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      To: {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={10}
                  required
                  placeholder="Distance (km)"
                  value={routeKm}
                  onChange={(e) => setRouteKm(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  min={30}
                  required
                  placeholder="Duration (mins)"
                  value={routeMins}
                  onChange={(e) => setRouteMins(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  min={50}
                  required
                  placeholder="Base Fare (₹)"
                  value={routeFare}
                  onChange={(e) => setRouteFare(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-pink-500 to-orange-500 shadow"
              >
                Create Route + Stops
              </button>
            </form>

            {/* Add Schedule Form */}
            <form
              onSubmit={handleAddSchedule}
              className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4"
            >
              <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-teal-600" /> Schedule Bus Departure (IST)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={schedBusId}
                  onChange={(e) => setSchedBusId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                >
                  {data.buses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.operatorName} ({b.busNumber}) — {b.acType} {b.totalSeats} seats
                    </option>
                  ))}
                </select>
                <select
                  value={schedRouteId}
                  onChange={(e) => setSchedRouteId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm sm:col-span-2"
                >
                  {data.routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.sourceCity.name} → {r.destCity.name} ({r.distanceKm} km)
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={schedDate}
                  onChange={(e) => setSchedDate(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="time"
                  required
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  min={50}
                  required
                  placeholder="Base Fare ₹"
                  value={schedFare}
                  onChange={(e) => setSchedFare(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  placeholder="Repeat Days"
                  value={repeatDays}
                  onChange={(e) => setRepeatDays(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-teal-600 to-emerald-600 shadow"
              >
                Create Schedule(s)
              </button>
            </form>
          </div>

          {/* Upcoming Schedules Fare Table */}
          <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-extrabold text-slate-900">
                Upcoming Schedules (Click fare to edit)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Date (IST)</th>
                    <th className="px-5 py-3">Time</th>
                    <th className="px-5 py-3">Route</th>
                    <th className="px-5 py-3">Bus</th>
                    <th className="px-5 py-3">Fare</th>
                    <th className="px-5 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.schedules.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold">{s.departureDateIST}</td>
                      <td className="px-5 py-3">{s.departureTimeIST}</td>
                      <td className="px-5 py-3 font-bold text-slate-900">{s.routeLabel}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{s.busLabel}</td>
                      <td className="px-5 py-3 font-extrabold text-violet-700">
                        {formatINR(s.baseFare)}
                      </td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => handleUpdateFare(s.id, s.baseFare)}
                          className="text-xs font-bold px-3 py-1 rounded-lg bg-violet-50 text-violet-700 hover:bg-violet-100"
                        >
                          Edit Fare
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
};
