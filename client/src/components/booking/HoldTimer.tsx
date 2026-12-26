import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

interface HoldTimerProps {
  expiresAt: string;
  onExpire: () => void;
}

export const HoldTimer: React.FC<HoldTimerProps> = ({ expiresAt, onExpire }) => {
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSec(diff);
      if (diff === 0) {
        onExpire();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt, onExpire]);

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const urgent = remainingSec <= 60;

  return (
    <div
      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-extrabold border shadow-sm transition ${
        urgent
          ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
          : 'bg-orange-50 text-orange-800 border-orange-200'
      }`}
      role="status"
      aria-live="polite"
    >
      <Timer className="h-4 w-4" />
      <span>Hold expires in {formatted}</span>
    </div>
  );
};
