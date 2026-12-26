import React, { useEffect, useState } from 'react';
import {
  Bus,
  Clock,
  LogOut,
  Menu,
  Search,
  Shield,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { formatDateIST, formatTimeIST } from '../../utils/format';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-sm">
      <div
        className="h-1 w-full"
        style={{
          background:
            'linear-gradient(90deg, #7c3aed 0%, #ec4899 35%, #f97316 70%, #14b8a6 100%)',
        }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-pink-500 to-orange-500 text-white shadow">
            <Bus className="h-5 w-5" />
          </div>
          <div>
            <span className="font-extrabold text-slate-900 text-lg leading-none block">
              YatraBus
            </span>
            <span className="text-[10px] font-bold tracking-wider text-teal-700 uppercase">
              India Express
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1.5">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
              isActive('/') || isActive('/search')
                ? 'bg-violet-100 text-violet-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Search className="h-4 w-4" />
            Search Buses
          </Link>
          <Link
            to="/bookings"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
              isActive('/bookings')
                ? 'bg-teal-100 text-teal-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Ticket className="h-4 w-4" />
            My Bookings
          </Link>
          <Link
            to="/profile"
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
              isActive('/profile')
                ? 'bg-pink-100 text-pink-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <UserIcon className="h-4 w-4" />
            Profile
          </Link>
          {user?.role === 'ADMIN' && (
            <Link
              to="/admin"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
                isActive('/admin')
                  ? 'bg-orange-100 text-orange-800'
                  : 'text-orange-700 bg-orange-50/70 hover:bg-orange-100'
              }`}
            >
              <Shield className="h-4 w-4" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right Side */}
        <div className="hidden md:flex items-center gap-3">
          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-full">
            <Clock className="h-3.5 w-3.5 text-violet-600" />
            {formatDateIST(now)} • {formatTimeIST(now)} IST
          </span>
          {user && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                {user.role === 'ADMIN' ? 'Admin' : user.fullName.split(' ')[0]}
              </span>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 transition"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 hover:bg-violet-50"
          >
            <Search className="h-4 w-4 text-violet-600" />
            Search Buses
          </Link>
          <Link
            to="/bookings"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 hover:bg-teal-50"
          >
            <Ticket className="h-4 w-4 text-teal-600" />
            My Bookings
          </Link>
          <Link
            to="/profile"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 hover:bg-pink-50"
          >
            <UserIcon className="h-4 w-4 text-pink-600" />
            Profile
          </Link>
          {user?.role === 'ADMIN' && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold text-orange-800 bg-orange-50"
            >
              <Shield className="h-4 w-4 text-orange-600" />
              Admin Console
            </Link>
          )}
          <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-500">
              {formatDateIST(now)} • {formatTimeIST(now)} IST
            </span>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
