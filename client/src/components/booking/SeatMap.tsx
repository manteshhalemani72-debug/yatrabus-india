import React from 'react';
import { formatINR } from '../../utils/format';

export type SeatState = 'AVAILABLE' | 'BOOKED' | 'HELD_BY_OTHER' | 'HELD_BY_ME';

export interface SeatDTO {
  id: string;
  seatNumber: string;
  deck: 'LOWER' | 'UPPER';
  seatType: 'SEATER' | 'SLEEPER';
  rowIndex: number;
  colIndex: number;
  isWindow: boolean;
  isLadiesOnly: boolean;
  fare: number;
  state: SeatState;
  holdExpiresAt: string | null;
}

interface SeatMapProps {
  seats: SeatDTO[];
  selectedIds: string[];
  onToggleSeat: (seat: SeatDTO) => void;
  disabled?: boolean;
}

const DeckGrid: React.FC<{
  deck: 'LOWER' | 'UPPER';
  seats: SeatDTO[];
  selectedIds: string[];
  onToggleSeat: (seat: SeatDTO) => void;
  disabled?: boolean;
}> = ({ deck, seats, selectedIds, onToggleSeat, disabled }) => {
  if (seats.length === 0) return null;

  const maxRow = Math.max(...seats.map((s) => s.rowIndex));
  const maxCol = Math.max(...seats.map((s) => s.colIndex));
  const seatByPos = new Map(seats.map((s) => [`${s.rowIndex}-${s.colIndex}`, s]));

  return (
    <div className="rounded-3xl bg-white border-2 border-slate-200/80 p-4 sm:p-5 shadow-sm flex-1 min-w-[260px]">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-dashed border-slate-200">
        <div>
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
            {deck === 'LOWER' ? 'Lower Deck' : 'Upper Deck'}
          </h3>
          <p className="text-[11px] font-semibold text-slate-500">
            {seats.filter((s) => s.state === 'AVAILABLE').length} available
          </p>
        </div>
        {deck === 'LOWER' ? (
          <div className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
            Front • Driver
          </div>
        ) : (
          <div className="px-2.5 py-1 rounded-full bg-pink-50 text-[11px] font-bold text-pink-700">
            Sleeper Deck
          </div>
        )}
      </div>

      <div
        className="grid gap-2.5 justify-center"
        style={{
          gridTemplateColumns: `repeat(${maxCol + 1}, minmax(40px, 56px))`,
        }}
      >
        {Array.from({ length: maxRow + 1 }).map((_, r) =>
          Array.from({ length: maxCol + 1 }).map((__, c) => {
            const seat = seatByPos.get(`${r}-${c}`);
            if (!seat) {
              return <div key={`${r}-${c}`} className="w-full" aria-hidden="true" />;
            }

            const isSelected = selectedIds.includes(seat.id);
            const isSleeper = seat.seatType === 'SLEEPER';
            const isBlocked =
              seat.state === 'BOOKED' || seat.state === 'HELD_BY_OTHER';

            let classes =
              'bg-white border-2 border-teal-400 text-teal-900 hover:bg-teal-50 hover:scale-[1.03]';
            if (seat.state === 'BOOKED') {
              classes =
                'bg-slate-200 border-2 border-slate-300 text-slate-500 cursor-not-allowed';
            } else if (seat.state === 'HELD_BY_OTHER') {
              classes =
                'bg-pink-100 border-2 border-pink-300 text-pink-800 cursor-not-allowed animate-pulse';
            } else if (isSelected) {
              classes =
                'bg-gradient-to-br from-violet-600 to-pink-500 border-2 border-violet-700 text-white shadow-md scale-[1.03]';
            } else if (seat.state === 'HELD_BY_ME') {
              classes =
                'bg-orange-400 border-2 border-orange-500 text-white shadow-sm';
            } else if (seat.isLadiesOnly) {
              classes =
                'bg-pink-50/60 border-2 border-pink-400 text-pink-900 hover:bg-pink-100/70';
            }

            return (
              <button
                key={seat.id}
                type="button"
                disabled={isBlocked || disabled}
                onClick={() => onToggleSeat(seat)}
                title={`Seat ${seat.seatNumber} • ${formatINR(seat.fare)}${
                  seat.isLadiesOnly ? ' • Ladies reserved' : ''
                } • ${seat.state.replace(/_/g, ' ')}`}
                aria-label={`Seat ${seat.seatNumber}, ${seat.seatType}, ${formatINR(
                  seat.fare
                )}, ${isSelected ? 'Selected' : seat.state}`}
                className={`relative flex flex-col items-center justify-center rounded-xl transition font-bold ${
                  isSleeper ? 'h-16' : 'h-12'
                } ${classes}`}
              >
                {seat.isLadiesOnly && seat.state === 'AVAILABLE' && !isSelected && (
                  <span className="absolute -top-1.5 -right-1.5 h-3 w-3 rounded-full bg-pink-500 border border-white" />
                )}
                <span className="text-xs leading-none">{seat.seatNumber}</span>
                <span
                  className={`text-[9px] font-semibold mt-0.5 leading-none ${
                    isSelected || seat.state === 'HELD_BY_ME'
                      ? 'text-white/90'
                      : 'opacity-75'
                  }`}
                >
                  ₹{seat.fare}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export const SeatMap: React.FC<SeatMapProps> = ({
  seats,
  selectedIds,
  onToggleSeat,
  disabled,
}) => {
  const lower = seats.filter((s) => s.deck === 'LOWER');
  const upper = seats.filter((s) => s.deck === 'UPPER');

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600 bg-white rounded-2xl px-4 py-3 border border-slate-200/80 shadow-sm">
        {[
          { label: 'Available', cls: 'bg-white border-2 border-teal-400' },
          { label: 'Selected', cls: 'bg-gradient-to-br from-violet-600 to-pink-500' },
          { label: 'Held by you', cls: 'bg-orange-400 border border-orange-500' },
          { label: 'Held (live)', cls: 'bg-pink-100 border-2 border-pink-300' },
          { label: 'Booked', cls: 'bg-slate-200 border border-slate-300' },
          { label: 'Ladies only', cls: 'bg-pink-50 border-2 border-pink-400' },
        ].map((item) => (
          <div key={item.label} className="inline-flex items-center gap-1.5">
            <span className={`h-4 w-4 rounded-md ${item.cls}`} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {/* Decks */}
      <div className="flex flex-col md:flex-row gap-4 items-start">
        <DeckGrid
          deck="LOWER"
          seats={lower}
          selectedIds={selectedIds}
          onToggleSeat={onToggleSeat}
          disabled={disabled}
        />
        {upper.length > 0 && (
          <DeckGrid
            deck="UPPER"
            seats={upper}
            selectedIds={selectedIds}
            onToggleSeat={onToggleSeat}
            disabled={disabled}
          />
        )}
      </div>
    </div>
  );
};
