import React from 'react';
import {
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import {
  AcType,
  BusCategory,
  SearchFiltersState,
  TimeSlot,
} from '../../types/search';
import { formatINR } from '../../utils/format';

interface FilterSidebarProps {
  filters: SearchFiltersState;
  priceBounds: { min: number; max: number };
  onChange: (next: SearchFiltersState) => void;
  onReset: () => void;
}

const TIME_SLOTS: Array<{
  id: TimeSlot;
  label: string;
  range: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'MORNING', label: 'Morning', range: '05:00 – 12:00', icon: Sunrise },
  { id: 'AFTERNOON', label: 'Afternoon', range: '12:00 – 17:00', icon: Sun },
  { id: 'EVENING', label: 'Evening', range: '17:00 – 21:00', icon: Sunset },
  { id: 'NIGHT', label: 'Night', range: '21:00 – 05:00', icon: Moon },
];

const CATEGORIES: Array<{ id: BusCategory; label: string }> = [
  { id: 'SLEEPER', label: 'Sleeper' },
  { id: 'SEATER', label: 'Seater' },
  { id: 'SEMI_SLEEPER', label: 'Semi-Sleeper' },
];

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  priceBounds,
  onChange,
  onReset,
}) => {
  const toggleCategory = (cat: BusCategory) => {
    const exists = filters.categories.includes(cat);
    onChange({
      ...filters,
      categories: exists
        ? filters.categories.filter((c) => c !== cat)
        : [...filters.categories, cat],
    });
  };

  const toggleTimeSlot = (slot: TimeSlot) => {
    const exists = filters.timeSlots.includes(slot);
    onChange({
      ...filters,
      timeSlots: exists
        ? filters.timeSlots.filter((t) => t !== slot)
        : [...filters.timeSlots, slot],
    });
  };

  const activeCount =
    (filters.acType !== 'ALL' ? 1 : 0) +
    filters.categories.length +
    filters.timeSlots.length +
    (filters.maxPrice !== null ? 1 : 0);

  const sliderMin = Math.min(200, priceBounds.min || 200);
  const sliderMax = Math.max(priceBounds.max || 2500, sliderMin + 100);
  const currentMax = filters.maxPrice ?? sliderMax;

  return (
    <aside className="rounded-3xl bg-white p-5 shadow-sm border border-slate-200/80 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-violet-600" />
          <h2 className="font-extrabold text-slate-900 text-sm uppercase tracking-wider">
            Filters
          </h2>
          {activeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-600 text-white">
              {activeCount}
            </span>
          )}
        </div>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-bold text-pink-600 hover:text-pink-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear all
          </button>
        )}
      </div>

      {/* AC / Non-AC */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Air Conditioning
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {(['ALL', 'AC', 'NON_AC'] as Array<'ALL' | AcType>).map((opt) => {
            const active = filters.acType === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChange({ ...filters, acType: opt })}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1 whitespace-nowrap transition ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-teal-500 text-white border-transparent shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt === 'AC' && <Snowflake className="h-3 w-3" />}
                {opt === 'NON_AC' && <Wind className="h-3 w-3" />}
                {opt === 'ALL' ? 'All' : opt === 'AC' ? 'AC' : 'Non-AC'}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500">
          GST: <strong className="text-teal-700">5% on AC</strong> •{' '}
          <strong>0% on Non-AC</strong>
        </p>
      </div>

      {/* Bus Type (Sleeper / Seater) */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Bus Type
        </p>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = filters.categories.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-pink-50 hover:text-pink-700'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Price Range */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Max Fare
          </p>
          <span className="text-xs font-extrabold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-full border border-orange-200">
            Up to {formatINR(currentMax)}
          </span>
        </div>
        <input
          type="range"
          min={sliderMin}
          max={sliderMax}
          step={10}
          value={currentMax}
          onChange={(e) => onChange({ ...filters, maxPrice: Number(e.target.value) })}
          aria-label="Maximum fare filter"
          className="w-full accent-orange-500 cursor-pointer"
        />
        <div className="flex justify-between text-[11px] font-semibold text-slate-500">
          <span>{formatINR(sliderMin)}</span>
          <span>{formatINR(sliderMax)}</span>
        </div>
      </div>

      {/* Departure Time */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Departure Time (IST)
        </p>
        <div className="grid grid-cols-2 gap-2">
          {TIME_SLOTS.map((slot) => {
            const active = filters.timeSlots.includes(slot.id);
            const Icon = slot.icon;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => toggleTimeSlot(slot.id)}
                className={`p-2.5 rounded-xl border text-left transition ${
                  active
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-teal-50'
                }`}
              >
                <Icon className={`h-4 w-4 mb-1 ${active ? 'text-white' : 'text-teal-600'}`} />
                <p className="text-xs font-bold leading-tight">{slot.label}</p>
                <p className={`text-[10px] mt-0.5 ${active ? 'text-teal-100' : 'text-slate-500'}`}>
                  {slot.range}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
