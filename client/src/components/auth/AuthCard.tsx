import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ApiError, apiRequest } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { INDIAN_CITIES } from '../../utils/format';

type Mode = 'login' | 'register';

export const AuthCard: React.FC = () => {
  const { login, register } = useAuth();
  const prefersReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<Mode>('login');
  const [shakeCount, setShakeCount] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotPreview, setForgotPreview] = useState<string | null>(null);

  // Form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Bengaluru');

  const triggerShake = () => {
    setShakeCount((c) => c + 1);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrorMsg(null);
    setFieldErrors({});
  };

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    switchMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const user = await login(email.trim(), password);
        toast.success(`Welcome back, ${user.fullName}!`);
      } else {
        const normalizedPhone = phone.startsWith('+91') ? phone : `+91${phone.replace(/\D/g, '')}`;
        const user = await register({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: normalizedPhone,
          password,
          city,
        });
        toast.success(`Account created! Welcome, ${user.fullName}!`);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMsg('Cannot reach the server. Make sure the backend is running.');
      }
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      key={shakeCount}
      initial={prefersReducedMotion ? { opacity: 1 } : { y: 12, opacity: 0.96 }}
      animate={
        shakeCount > 0 && !prefersReducedMotion
          ? { x: [0, -12, 12, -9, 9, -5, 5, 0], y: 0, opacity: 1 }
          : { x: 0, y: 0, opacity: 1 }
      }
      transition={{ duration: shakeCount > 0 ? 0.45 : 0.4, ease: 'easeOut' }}
      className="w-full max-w-[440px]"
    >
      {/* Floating Card Wrapper */}
      <motion.div
        animate={
          prefersReducedMotion ? undefined : { y: [0, -6, 0] }
        }
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
        className="rounded-3xl bg-white/95 backdrop-blur-xl shadow-card border border-white/60 overflow-hidden"
      >
        {/* Top Gradient Accent Ribbon */}
        <div
          className="h-2 w-full"
          style={{
            background:
              'linear-gradient(90deg, #7c3aed 0%, #ec4899 35%, #f97316 70%, #14b8a6 100%)',
          }}
        />

        <div className="p-6 sm:p-8">
          {/* Brand Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-100 text-violet-700 text-xs font-bold mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                India&apos;s Modern Coach Network
              </div>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {mode === 'login'
                  ? 'Sign in to book seats across 12 Indian cities.'
                  : 'Fast bookings, live seat maps & instant QR tickets.'}
              </p>
            </div>
          </div>

          {/* Sliding Tab Switcher */}
          <div
            className="relative grid grid-cols-2 p-1 rounded-2xl bg-slate-100 mb-5"
            role="tablist"
            aria-label="Authentication mode"
          >
            {(['login', 'register'] as Mode[]).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchMode(tab)}
                  className={`relative z-10 py-2.5 text-sm font-bold rounded-xl transition-colors ${
                    active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-active-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 shadow-md"
                    />
                  )}
                  {tab === 'login' ? 'Log In' : 'Register'}
                </button>
              );
            })}
          </div>

          {/* Error Banner */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                role="alert"
                className="mb-4 overflow-hidden"
              >
                <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-800">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-medium">{errorMsg}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Animated Form Body */}
          <AnimatePresence mode="wait">
            <motion.form
              key={mode}
              onSubmit={handleSubmit}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: mode === 'login' ? -18 : 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: mode === 'login' ? 18 : -18 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="space-y-4"
            >
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="fullName">
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        id="fullName"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rohan Kulkarni"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white transition"
                      />
                    </div>
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.fullName}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="phone">
                        Mobile (+91)
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <span className="absolute left-8 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                          +91
                        </span>
                        <input
                          id="phone"
                          type="tel"
                          required
                          inputMode="numeric"
                          maxLength={14}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="9876543210"
                          className="w-full pl-16 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition text-sm"
                        />
                      </div>
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="city">
                        Home City
                      </label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                        <select
                          id="city"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition text-sm"
                        >
                          {INDIAN_CITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="email">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.in"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white transition"
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700" htmlFor="password">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email);
                        setForgotPreview(null);
                        setForgotOpen(true);
                      }}
                      className="text-xs font-bold text-violet-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter your password' : '8+ chars, uppercase & number'}
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.password}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl font-bold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 active:scale-[0.99] shadow-lg shadow-pink-500/25 disabled:opacity-60 transition"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign In & Explore Buses' : 'Create Account'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </motion.form>
          </AnimatePresence>

          {/* One-click Demo Login Chips */}
          <div className="mt-5 pt-4 border-t border-slate-200/80">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Quick Demo Fill
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillDemo('aarav@example.in', 'Travel@1234')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 transition"
              >
                Passenger (Aarav)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('priya@example.in', 'Travel@1234')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-pink-50 text-pink-800 border border-pink-200 hover:bg-pink-100 transition"
              >
                Passenger (Priya)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@yatrabus.in', 'Admin@1234')}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-50 text-violet-800 border border-violet-200 hover:bg-violet-100 transition"
              >
                Admin (Vikram)
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Forgot Password Inline Modal */}
      <AnimatePresence>
        {forgotOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4"
            >
              <h2 className="text-lg font-extrabold text-slate-900">Reset your password</h2>
              <p className="text-xs text-slate-600">
                Enter your registered email to receive a single-use 15-minute reset link.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setForgotSending(true);
                  setForgotPreview(null);
                  try {
                    const res = await apiRequest<{
                      success: true;
                      message: string;
                      previewUrl?: string | null;
                    }>('/auth/forgot-password', {
                      method: 'POST',
                      auth: false,
                      body: JSON.stringify({ email: forgotEmail.trim() }),
                    });
                    toast.success(res.message);
                    if (res.previewUrl) setForgotPreview(res.previewUrl);
                    else setForgotOpen(false);
                  } catch (err) {
                    toast.error(err instanceof ApiError ? err.message : 'Unable to send reset link.');
                  } finally {
                    setForgotSending(false);
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.in"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
                />
                {forgotPreview && (
                  <a
                    href={forgotPreview}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs font-bold text-teal-800 hover:underline"
                  >
                    Open Ethereal Reset Email Preview ↗
                  </a>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={forgotSending}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-violet-600 to-pink-500 disabled:opacity-60"
                  >
                    {forgotSending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Send Reset Link
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
