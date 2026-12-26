import React from 'react';
import { BarChart3, Bus, QrCode, Settings } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Navbar } from '../layout/Navbar';

export const AdminLayout: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => {
  const location = useLocation();
  const nav = [
    { to: '/admin', label: 'Analytics', icon: BarChart3 },
    { to: '/admin/fleet', label: 'Buses, Routes & Fares', icon: Bus },
    { to: '/admin/verify', label: 'Verify QR Ticket', icon: QrCode },
    { to: '/admin/settings', label: 'GST & Refund Rules', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <Navbar />

      <section className="bg-gradient-to-r from-slate-900 via-violet-900 to-pink-800 text-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
              Admin Console
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold">{title}</h1>
            <p className="text-sm text-white/80 mt-0.5">{subtitle}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {nav.map((item) => {
              const active = location.pathname === item.to;
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                    active
                      ? 'bg-white text-violet-900 shadow'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">{children}</main>
    </div>
  );
};
