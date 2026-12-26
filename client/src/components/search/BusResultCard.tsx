import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  MapPin,
  Snowflake,
  Star,
  Wind,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ScheduleResult } from '../../types/search';
import { formatDuration, formatINR } from '../../utils/format';

interface BusResultCardProps {
  schedule: ScheduleResult;
  index: number;
}

const CATEGORY_LABEL: Record<string, string> = {
  SLEEPER: 'Sleeper',
  SEATER: 'Seater',
  SEMI_SLEEPER: 'Semi-Sleeper',
};

export const BusResultCard: React.FC<BusResultCardProps> = ({ schedule, index }) => {
  const [showPoints, setShowPoints] = useState(false);
  const navigate = useNavigate();

  const isAc = schedule.bus.acType === 'AC';
  const lowSeats = schedule.availableSeats > 0 && schedule.availableSeats <= 8;
  const soldOut = schedule.availableSeats === 0;

  const handleSelectSeats = () => {
    navigate(`/book/${schedule.id}`);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.24) }}
      className="rounded-3xl bg-white shadow-sm hover:shadow-lg border border-slate-200/80 overflow-hidden transition-shadow"
    >
      <div className="p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Operator & Badges */}
          <div className="md:w-[32%] space-y-2">
            <div className="flex items-start justify-between md:justify-start gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                  {schedule.bus.operatorName}
                </h3>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  {schedule.bus.busName} • {schedule.bus.busNumber}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold shrink-0">
                <Star className="h-3 w-3 fill-white" />
                {schedule.bus.ratingAvg.toFixed(1)}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  isAc
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {isAc ? <Snowflake className="h-3 w-3" /> : <Wind className="h-3 w-3" />}
                {isAc ? 'AC' : 'Non-AC'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-pink-50 text-pink-800 border border-pink-200">
                {CATEGORY_LABEL[schedule.bus.category] ?? schedule.bus.category}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-violet-700">
                {schedule.bus.ratingCount} ratings
              </span>
            </div>
          </div>

          {/* Timing Timeline (IST) */}
          <div className="flex items-center justify-between md:justify-center gap-3 md:w-[40%]">
            <div className="text-left">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900">
                {schedule.departureTimeIST}
              </p>
              <p className="text-xs font-bold text-slate-500">{schedule.route.fromCode}</p>
              <p className="text-[11px] text-slate-400">{schedule.departureDateIST}</p>
            </div>

            <div className="flex-1 max-w-[140px] flex flex-col items-center px-1">
              <span className="text-[11px] font-bold text-slate-500">
                {formatDuration(schedule.route.durationMins)}
              </span>
              <div className="w-full h-0.5 bg-gradient-to-r from-violet-400 via-pink-400 to-teal-400 relative my-1.5 rounded-full">
                <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-violet-600" />
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-teal-500" />
              </div>
              <span className="text-[10px] font-semibold text-slate-400">
                {schedule.route.distanceKm} km
              </span>
            </div>

            <div className="text-right">
              <p className="text-lg sm:text-xl font-extrabold text-slate-900">
                {schedule.arrivalTimeIST}
                {schedule.nextDayArrival && (
                  <span className="ml-1 text-[10px] font-bold text-orange-600 align-super">
                    +1d
                  </span>
                )}
              </p>
              <p className="text-xs font-bold text-slate-500">{schedule.route.toCode}</p>
              <p className="text-[11px] text-slate-400">{schedule.arrivalDateIST}</p>
            </div>
          </div>

          {/* Fare & CTA */}
          <div className="flex md:flex-col items-center md:items-end justify-between gap-2 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 md:w-[28%]">
            <div className="md:text-right">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">Starts from</p>
              <p className="text-2xl font-extrabold text-slate-900 leading-tight">
                {formatINR(schedule.baseFare)}
              </p>
              <p className="text-[11px] font-semibold text-teal-700">
                {schedule.gstPercent > 0
                  ? `+${schedule.gstPercent}% GST (${formatINR(schedule.totalPerSeat, true)})`
                  : '0% GST • No extra tax'}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <button
                type="button"
                disabled={soldOut}
                onClick={handleSelectSeats}
                className="px-5 py-2.5 rounded-2xl text-sm font-extrabold text-white bg-gradient-to-r from-violet-600 via-pink-500 to-orange-500 hover:brightness-105 active:scale-[0.98] shadow-md shadow-pink-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                {soldOut ? 'Sold Out' : 'View Seats'}
              </button>
              <span
                className={`text-xs font-bold ${
                  soldOut
                    ? 'text-rose-600'
                    : lowSeats
                      ? 'text-orange-600'
                      : 'text-slate-500'
                }`}
              >
                {soldOut
                  ? 'No seats left'
                  : `${schedule.availableSeats} of ${schedule.totalSeats} seats left`}
              </span>
            </div>
          </div>
        </div>

        {/* Footer row: Amenities + Boarding/Dropping toggle */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {schedule.bus.amenities.slice(0, 4).map((a) => (
              <span
                key={a}
                className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full"
              >
                {a}
              </span>
            ))}
            {schedule.bus.amenities.length > 4 && (
              <span className="text-[11px] font-semibold text-slate-500 px-1">
                +{schedule.bus.amenities.length - 4} more
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowPoints((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-900"
          >
            <MapPin className="h-3.5 w-3.5" />
            Boarding &amp; Dropping Points
            {showPoints ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Expanded Boarding/Dropping Preview */}
        {showPoints && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 border border-slate-200/70">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-violet-700 mb-2">
                Boarding — {schedule.route.from}
              </p>
              <ul className="space-y-2">
                {schedule.boardingPoints.map((p) => (
                  <li key={p.id} className="flex items-start gap-2 text-xs">
                    <span className="font-extrabold text-slate-900 shrink-0 w-16">
                      {p.timeIST}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800">{p.name}</p>
                      <p className="text-slate-500">{p.landmark}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-teal-700 mb-2">
                Dropping — {schedule.route.to}
              </p>
              <ul className="space-y-2">
                {schedule.droppingPoints.map((p) => (
                  <li key={p.id} className="flex items-start gap-2 text-xs">
                    <span className="font-extrabold text-slate-900 shrink-0 w-16">
                      {p.timeIST}
                    </span>
                    <div>
                      <p className="font-bold text-slate-800">{p.name}</p>
                      <p className="text-slate-500">{p.landmark}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </motion.article>
  );
};
