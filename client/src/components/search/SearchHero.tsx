import React, { useState } from 'react';
import { ArrowLeftRight, Calendar, MapPin, Search } from 'lucide-react';
import { City } from '../../types/search';
import { addDaysIST, getTodayIST, isoToDDMMYYYY } from '../../utils/format';

interface SearchHeroProps {
  cities: City[];
  initialFrom?: string;
  initialTo?: string;
  initialDate?: string;
  compact?: boolean;
  onSearch: (from: string, to: string, date: string) => void;
}

export const SearchHero: React.FC<SearchHeroProps> = ({
  cities,
  initialFrom = 'Bengaluru',
  initialTo = 'Mysuru',
  initialDate,
  compact = false,
  onSearch,
}) => {
  const today = getTodayIST();
  const tomorrow = addDaysIST(today, 1);
  const maxDate = addDaysIST(today, 29);

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [date, setDate] = useState(initialDate || today);
  const [error, setError] = useState<string | null>(null);

  const handleSwap = () => {
    setFrom(to);
    setTo(from);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from || !to) {
      setError('Please select both source and destination cities.');
      return;
    }
    if (from === to) {
      setError('Source and destination must be different cities.');
      return;
    }
    setError(null);
    onSearch(from, to, date);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-3xl bg-white shadow-xl border border-slate-200/70 ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
      }`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_1fr_auto] gap-3 items-end">
        {/* Source */}
        <div>
          <label className="block text-[11px] font-extrabold uppercase tracking-wider text-violet-700 mb-1.5">
            From
          </label>
          <div className="relative">
            <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-600 pointer-events-none" />
            <select
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setError(null);
              }}
              aria-label="Source city"
              className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white transition"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Swap Button */}
        <div className="flex justify-center lg:pb-1">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap cities"
            aria-label="Swap source and destination"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-100 to-pink-100 text-violet-700 border border-violet-200 hover:scale-105 active:scale-95 transition"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>

        {/* Destination */}
        <div>
          <label className="block text-[11px] font-extrabold uppercase tracking-wider text-pink-700 mb-1.5">
            To
          </label>
          <div className="relative">
            <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-pink-600 pointer-events-none" />
            <select
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setError(null);
              }}
              aria-label="Destination city"
              className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-pink-500 focus:bg-white transition"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Travel Date (IST + DD/MM/YYYY label) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
              Journey Date
            </label>
            <span className="text-[11px] font-bold text-slate-500">
              {isoToDDMMYYYY(date)}
            </span>
          </div>
          <div className="relative">
            <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-600 pointer-events-none" />
            <input
              type="date"
              value={date}
              min={today}
              max={maxDate}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Journey date"
              className="w-full pl-10 pr-3 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 font-bold text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition"
            />
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl font-extrabold text-sm text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 active:scale-[0.98] shadow-lg shadow-pink-500/25 transition w-full lg:w-auto"
        >
          <Search className="h-4 w-4" />
          Search Buses
        </button>
      </div>

      {/* Quick Date Pills & Error */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: 'Today', value: today },
            { label: 'Tomorrow', value: tomorrow },
            { label: `+2 Days (${isoToDDMMYYYY(addDaysIST(today, 2)).slice(0, 5)})`, value: addDaysIST(today, 2) },
          ].map((pill) => {
            const active = date === pill.value;
            return (
              <button
                key={pill.label}
                type="button"
                onClick={() => setDate(pill.value)}
                className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                  active
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-teal-50 hover:text-teal-700'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-bold text-rose-600" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  );
};
