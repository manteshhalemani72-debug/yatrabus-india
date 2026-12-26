import React, { useEffect, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  MapPin,
  Phone,
  Search,
  Shield,
  Ticket,
  UserCog,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError, apiRequest } from '../api/client';
import { Gender, useAuth } from '../context/AuthContext';
import {
  INDIAN_CITIES,
  formatDateIST,
  formatINR,
  formatIndianPhoneDisplay,
  formatTimeIST,
} from '../utils/format';

interface HealthData {
  istDate: string;
  istTime: string;
  database: string;
  seededCounts: {
    cities: number;
    routes: number;
    buses: number;
    schedules: number;
  };
}

export const DashboardPlaceholder: React.FC = () => {
  const { user, logout, updateProfile } = useAuth();
  const [health, setHealth] = useState<HealthData | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [city, setCity] = useState(user?.city ?? 'Bengaluru');
  const [gender, setGender] = useState<Gender | ''>(user?.gender ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    apiRequest<{ success: true } & HealthData>('/health', { auth: false })
      .then((res) => setHealth(res))
      .catch(() => setHealth(null));
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        city: city || null,
        gender: gender === '' ? null : gender,
      });
      toast.success('Profile updated!');
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  const roadmap = [
    { num: 1, title: 'Setup, Seed & Animated Auth', status: 'Ready to test', active: true, icon: CheckCircle2 },
    { num: 2, title: 'Bus Search & Smart Filters', status: 'Up next', active: false, icon: Search },
    { num: 3, title: 'Live Seat Map & 5-Min Hold', status: 'Planned', active: false, icon: Bus },
    { num: 4, title: 'Razorpay, QR, PDF & Email', status: 'Planned', active: false, icon: CreditCard },
    { num: 5, title: 'My Bookings & Admin Console', status: 'Planned', active: false, icon: Ticket },
    { num: 6, title: 'Double-Booking & Security QA', status: 'Planned', active: false, icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-pink-50/60 to-teal-50">
      {/* Top Navbar */}
      <nav className="sticky top-0 z-20 bg-white/85 backdrop-blur-lg border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-pink-500 to-orange-500 text-white shadow">
              <Bus className="h-5 w-5" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 text-lg leading-none block">
                YatraBus
              </span>
              <span className="text-[10px] font-bold tracking-wider text-teal-700 uppercase">
                Module 1 Preview
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full">
              <Clock className="h-3.5 w-3.5 text-violet-600" />
              {formatDateIST(now)} • {formatTimeIST(now)} IST
            </span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 transition"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Welcome Banner */}
        <section className="rounded-3xl p-6 sm:p-8 text-white bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 shadow-xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold mb-3">
                {user.role === 'ADMIN' ? '🛡️ Admin Account' : '🧳 Passenger Account'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Namaste, {user.fullName}!
              </h1>
              <p className="text-white/90 mt-1 text-sm sm:text-base">
                Module 1 authentication, PostgreSQL schema, and 30-day Indian seed data are live.
              </p>
            </div>
            <button
              onClick={() => {
                setFullName(user.fullName);
                setPhone(user.phone);
                setCity(user.city ?? 'Bengaluru');
                setGender(user.gender ?? '');
                setEditing((v) => !v);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-violet-700 font-bold text-sm hover:bg-amber-50 transition shadow shrink-0"
            >
              <UserCog className="h-4 w-4" />
              {editing ? 'Close Editor' : 'Edit Profile'}
            </button>
          </div>
        </section>

        {/* Edit Profile Panel */}
        {editing && (
          <section className="rounded-2xl bg-white p-6 shadow-md border border-violet-100">
            <h2 className="text-lg font-extrabold text-slate-900 mb-4">Edit Profile</h2>
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Mobile (+91)
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-violet-500 focus:outline-none"
                >
                  {INDIAN_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender | '')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-pink-500 focus:outline-none"
                >
                  <option value="">Prefer not to say</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-violet-600 to-teal-500 hover:brightness-105 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Quick Stats & Account Info */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Profile Summary */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200/70 space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
              Account Details
            </h2>
            <p className="text-lg font-extrabold text-slate-900">{user.fullName}</p>
            <p className="text-sm text-slate-600">{user.email}</p>
            <p className="text-sm text-slate-700 flex items-center gap-2 font-medium">
              <Phone className="h-4 w-4 text-teal-600" />
              {formatIndianPhoneDisplay(user.phone)}
            </p>
            <p className="text-sm text-slate-700 flex items-center gap-2 font-medium">
              <MapPin className="h-4 w-4 text-pink-600" />
              {user.city ?? 'Not specified'}
            </p>
            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Sample INR formatting: <strong className="text-slate-800">{formatINR(125450, true)}</strong> •
              GST: <strong className="text-teal-700">5% AC</strong> / <strong className="text-slate-700">0% Non-AC</strong>
            </p>
          </div>

          {/* Seeded DB Stats */}
          <div className="lg:col-span-2 rounded-2xl bg-white p-6 shadow-sm border border-slate-200/70">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 mb-4">
              Seeded Database Health
            </h2>
            {health ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Cities', value: health.seededCounts.cities, color: 'from-violet-500 to-violet-600' },
                  { label: 'Routes', value: health.seededCounts.routes, color: 'from-pink-500 to-pink-600' },
                  { label: 'Buses', value: health.seededCounts.buses, color: 'from-orange-500 to-orange-600' },
                  { label: 'Schedules (30d)', value: health.seededCounts.schedules.toLocaleString('en-IN'), color: 'from-teal-500 to-teal-600' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`rounded-2xl p-4 text-white bg-gradient-to-br ${stat.color} shadow-sm`}
                  >
                    <p className="text-2xl font-extrabold">{stat.value}</p>
                    <p className="text-xs font-semibold text-white/90 mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-4">
                Waiting for API health check response — verify PostgreSQL and the backend server are running.
              </p>
            )}
          </div>
        </div>

        {/* Module Roadmap */}
        <section className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200/70">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 mb-4">
            Build Progress
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {roadmap.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.num}
                  className={`rounded-xl p-4 border flex items-start gap-3 ${
                    m.active
                      ? 'bg-teal-50 border-teal-300'
                      : 'bg-slate-50 border-slate-200/80 opacity-85'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-bold text-sm ${
                      m.active
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {m.num}. {m.title}
                    </p>
                    <p
                      className={`text-xs font-semibold mt-0.5 ${
                        m.active ? 'text-teal-700' : 'text-slate-500'
                      }`}
                    >
                      {m.status}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
