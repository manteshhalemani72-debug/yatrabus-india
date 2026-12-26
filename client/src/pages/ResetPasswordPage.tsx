import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, apiRequest } from '../api/client';
import { BusRoadScene } from '../components/auth/BusRoadScene';

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const email = params.get('email') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      toast.error('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ success: true; message: string }>('/auth/reset-password', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ token, newPassword }),
      });
      toast.success(res.message);
      setDone(true);
      setTimeout(() => navigate('/auth'), 1800);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <BusRoadScene />
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-xl shadow-card border border-white/60 overflow-hidden">
        <div
          className="h-2 w-full"
          style={{
            background:
              'linear-gradient(90deg, #7c3aed 0%, #ec4899 35%, #f97316 70%, #14b8a6 100%)',
          }}
        />
        <div className="p-6 sm:p-8 space-y-5">
          {done ? (
            <div className="text-center space-y-3 py-4">
              <CheckCircle2 className="h-12 w-12 text-teal-600 mx-auto" />
              <h1 className="text-2xl font-extrabold text-slate-900">Password Updated!</h1>
              <p className="text-sm text-slate-600">Redirecting you to login...</p>
            </div>
          ) : !token ? (
            <div className="text-center space-y-3 py-4">
              <h1 className="text-xl font-extrabold text-rose-700">Missing Reset Token</h1>
              <p className="text-sm text-slate-600">
                Please open the full reset link from your email.
              </p>
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 hover:underline"
              >
                <ArrowLeft className="h-4 w-4" /> Back to Login
              </Link>
            </div>
          ) : (
            <>
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900">Set New Password</h1>
                {email && (
                  <p className="text-xs font-semibold text-slate-500 mt-1">Account: {email}</p>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="8+ chars, uppercase & number"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 shadow inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Reset Password
                </button>
              </form>

              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-violet-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Login
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
