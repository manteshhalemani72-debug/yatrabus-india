import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Sparkles, Ticket, Timer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { Navbar } from '../components/layout/Navbar';
import { SearchHero } from '../components/search/SearchHero';
import { City, PopularRoute } from '../types/search';
import { formatDuration, formatINR } from '../utils/format';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const [cities, setCities] = useState<City[]>([]);
  const [popularRoutes, setPopularRoutes] = useState<PopularRoute[]>([]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ success: true; data: { cities: City[] } }>('/cities', { auth: false }),
      apiRequest<{ success: true; data: { routes: PopularRoute[] } }>(
        '/cities/popular-routes',
        { auth: false }
      ),
    ])
      .then(([cRes, rRes]) => {
        setCities(cRes.data.cities);
        setPopularRoutes(rRes.data.routes);
      })
      .catch(() => {});
  }, []);

  const handleSearch = (from: string, to: string, date: string) => {
    const params = new URLSearchParams({ from, to, date });
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      {/* Vibrant Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-violet-700 via-pink-600 to-orange-500 pb-24 pt-12 sm:pt-16">
        <div
          className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-teal-400/30 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-0 left-10 h-60 w-60 rounded-full bg-violet-400/30 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 text-center text-white">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold mb-4">
            <Sparkles className="h-3.5 w-3.5 text-amber-200" />
            12 Indian Cities • 24 Live Routes • Next 30 Days
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-3xl mx-auto drop-shadow-sm">
            Where are you travelling across{' '}
            <span className="text-amber-200">India</span> today?
          </h1>
          <p className="mt-3 text-sm sm:text-lg text-white/90 font-medium max-w-2xl mx-auto">
            Compare AC &amp; Non-AC sleepers and seaters, check live seat availability, and book
            with instant GST-transparent fares in ₹.
          </p>
        </div>
      </section>

      {/* Overlapping Search Card */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 -mt-16">
        {cities.length > 0 ? (
          <SearchHero cities={cities} onSearch={handleSearch} />
        ) : (
          <div className="rounded-3xl bg-white p-8 shadow-xl text-center text-sm font-semibold text-slate-500">
            Loading cities...
          </div>
        )}
      </section>

      {/* Popular Indian Routes */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <section>
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Popular Routes
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Tap any route to view today&apos;s buses and live fares.
              </p>
            </div>
            <span className="hidden sm:inline-block text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
              5% GST (AC) • 0% GST (Non-AC)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {popularRoutes.map((route, i) => {
              const gradients = [
                'from-violet-600 to-purple-700',
                'from-pink-500 to-rose-600',
                'from-orange-500 to-amber-600',
                'from-teal-500 to-emerald-600',
              ];
              return (
                <motion.button
                  key={route.id}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleSearch(route.from, route.to, route.defaultDate)}
                  className="text-left rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-lg overflow-hidden transition group"
                >
                  <div className={`h-2 w-full bg-gradient-to-r ${gradients[i % 4]}`} />
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-400">
                        {route.fromCode} → {route.toCode}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        {route.distanceKm} km
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 mt-1.5 flex items-center gap-1.5">
                      {route.from}
                      <ArrowRight className="h-3.5 w-3.5 text-pink-500 group-hover:translate-x-0.5 transition" />
                      {route.to}
                    </h3>
                    <div className="mt-4 flex items-end justify-between">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400">From</p>
                        <p className="text-lg font-extrabold text-violet-700">
                          {formatINR(route.startingFare)}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full">
                        {formatDuration(route.durationMins)}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Feature Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: Timer,
              title: '5-Minute Live Seat Hold',
              desc: 'Locks your chosen berths across all browsers via Socket.io so nobody grabs them mid-checkout.',
              color: 'bg-violet-50 text-violet-700 border-violet-200',
            },
            {
              icon: Ticket,
              title: 'Signed QR E-Tickets',
              desc: 'Download clean PDF tickets with GST invoice breakdown, boarding landmarks, and IST timings.',
              color: 'bg-pink-50 text-pink-700 border-pink-200',
            },
            {
              icon: ShieldCheck,
              title: 'Safe Indian Payments',
              desc: 'Razorpay test mode with UPI, cards & net banking, server signature verification & refund rules.',
              color: 'bg-teal-50 text-teal-700 border-teal-200',
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-3xl bg-white p-6 border border-slate-200/80 shadow-sm flex items-start gap-4"
            >
              <div className={`p-3 rounded-2xl border shrink-0 ${f.color}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900">{f.title}</h3>
                <p className="text-sm text-slate-600 mt-1">{f.desc}</p>
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
};
