import React from 'react';
import { Bus, ShieldCheck, Ticket, Zap } from 'lucide-react';
import { BusRoadScene } from '../components/auth/BusRoadScene';
import { AuthCard } from '../components/auth/AuthCard';

export const AuthPage: React.FC = () => {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col">
      {/* Animated Sky + Highway + Moving Bus Background */}
      <BusRoadScene />

      {/* Foreground Content */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-10 py-5">
        <div className="inline-flex items-center gap-2.5 text-white drop-shadow">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md border border-white/30">
            <Bus className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="text-xl font-extrabold tracking-tight block leading-none">
              YatraBus
            </span>
            <span className="text-[11px] font-semibold text-white/85 tracking-wide">
              INDIA EXPRESS
            </span>
          </div>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/35 backdrop-blur-md text-white text-xs font-semibold border border-white/20">
          IST • ₹ INR • 12 Major Cities
        </span>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center lg:justify-between gap-10 px-5 sm:px-10 pb-16 sm:pb-20 pt-0 max-w-7xl w-full mx-auto">
        {/* Left Hero Messaging (desktop) */}
        <div className="hidden lg:block max-w-lg text-white -mt-20">
          <h2 className="text-5xl font-extrabold leading-tight tracking-tight drop-shadow-md">
            Across India,{' '}
            <span className="text-amber-200">every mile</span> in comfort.
          </h2>
          <p className="mt-4 text-lg text-white/90 font-medium leading-relaxed drop-shadow">
            Reserve sleeper &amp; seater coaches between Bengaluru, Mysuru, Mumbai, Pune, Goa,
            Hyderabad, Chennai, Delhi, Jaipur, and Agra — with live seat locks and instant QR tickets.
          </p>

          <div className="mt-7 grid grid-cols-3 gap-3">
            {[
              { icon: Zap, label: '5-Min Hold', sub: 'Live seat map' },
              { icon: Ticket, label: 'QR E-Tickets', sub: 'PDF & Email' },
              { icon: ShieldCheck, label: 'Zero Clashes', sub: 'ACID TX lock' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-slate-950/35 backdrop-blur-md border border-white/20 p-3.5"
              >
                <item.icon className="h-5 w-5 text-teal-300 mb-1.5" />
                <p className="text-sm font-bold text-white leading-tight">{item.label}</p>
                <p className="text-xs text-white/80 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Floating Login / Register Card */}
        <AuthCard />
      </main>
    </div>
  );
};
