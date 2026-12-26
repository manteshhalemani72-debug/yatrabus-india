import React, { useState } from 'react';
import { Loader2, MapPin, Phone, ShieldCheck, UserCog } from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError } from '../api/client';
import { Gender, useAuth } from '../context/AuthContext';
import { INDIAN_CITIES, formatINR, formatIndianPhoneDisplay } from '../utils/format';
import { Navbar } from '../components/layout/Navbar';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [city, setCity] = useState(user?.city ?? 'Bengaluru');
  const [gender, setGender] = useState<Gender | ''>(user?.gender ?? '');
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        city: city || null,
        gender: gender === '' ? null : gender,
      });
      toast.success('Profile saved!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 via-pink-50/50 to-teal-50">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="rounded-3xl p-6 text-white bg-gradient-to-r from-violet-700 via-pink-600 to-orange-500 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/20 px-3 py-1 rounded-full mb-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              {user.role} Account
            </span>
            <h1 className="text-2xl font-extrabold">{user.fullName}</h1>
            <p className="text-sm text-white/90">{user.email}</p>
          </div>
          <div className="text-sm font-semibold space-y-1 bg-white/15 px-4 py-3 rounded-2xl">
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4" />
              {formatIndianPhoneDisplay(user.phone)}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              {user.city ?? 'City not set'}
            </p>
          </div>
        </div>

        <section className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200/80">
          <div className="flex items-center gap-2 mb-5">
            <UserCog className="h-5 w-5 text-violet-600" />
            <h2 className="text-lg font-extrabold text-slate-900">Edit Profile Details</h2>
          </div>
          <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Mobile (+91)
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Home City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
              >
                {INDIAN_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender | '')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-pink-500 focus:outline-none"
              >
                <option value="">Prefer not to say</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between pt-3 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                GST policy: <strong className="text-teal-700">5% AC</strong> •{' '}
                <strong>0% Non-AC</strong> • Currency sample:{' '}
                <strong>{formatINR(1250)}</strong>
              </p>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 disabled:opacity-60 shadow"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
};
