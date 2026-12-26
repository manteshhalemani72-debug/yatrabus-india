import React from 'react';

/**
 * Full-bleed animated Indian highway background:
 * - Shifting violet -> pink -> orange -> teal gradient sky
 * - Soft drifting clouds & glowing sun
 * - Parallax hills & passing roadside trees/poles
 * - Moving asphalt road with dashed markings
 * - Detailed SVG luxury coach with rotating wheels & headlight beam
 *
 * Automatically respects prefers-reduced-motion via index.css.
 */
export const BusRoadScene: React.FC = () => {
  return (
    <div
      className="fixed inset-0 overflow-hidden animated-sky select-none pointer-events-none"
      aria-hidden="true"
    >
      {/* Subtle glowing sun */}
      <div
        className="absolute top-[12%] right-[14%] h-28 w-28 sm:h-40 sm:w-40 rounded-full opacity-90 blur-[1px]"
        style={{
          background:
            'radial-gradient(circle, rgba(255,247,237,0.95) 0%, rgba(253,186,116,0.75) 45%, rgba(249,115,22,0) 75%)',
        }}
      />

      {/* Drifting clouds layer */}
      <div className="absolute top-[10%] left-0 flex w-[200%] animate-cloud-drift opacity-35">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex w-1/2 justify-around items-center">
            <div className="h-8 w-32 rounded-full bg-white/80 blur-[2px]" />
            <div className="h-10 w-44 rounded-full bg-white/70 blur-[2px] mt-8" />
            <div className="h-7 w-28 rounded-full bg-white/75 blur-[2px] -mt-4" />
          </div>
        ))}
      </div>

      {/* Far parallax hills (Western Ghats silhouette) */}
      <div className="absolute bottom-[132px] left-0 flex w-[200%] animate-scenery-slow">
        {[0, 1].map((copy) => (
          <svg
            key={copy}
            viewBox="0 0 1200 220"
            preserveAspectRatio="none"
            className="h-36 sm:h-48 w-1/2 text-violet-950/35 fill-current"
          >
            <path d="M0,220 L0,130 C110,60 220,145 340,95 C470,40 590,150 720,88 C860,22 980,140 1100,90 C1150,70 1180,95 1200,115 L1200,220 Z" />
          </svg>
        ))}
      </div>

      {/* Mid hills + teal ridge */}
      <div className="absolute bottom-[110px] left-0 flex w-[200%] animate-scenery-fast opacity-90">
        {[0, 1].map((copy) => (
          <svg
            key={copy}
            viewBox="0 0 1200 180"
            preserveAspectRatio="none"
            className="h-24 sm:h-32 w-1/2"
          >
            <path
              d="M0,180 L0,120 C140,80 260,150 400,105 C560,55 680,145 840,98 C980,55 1100,125 1200,100 L1200,180 Z"
              fill="rgba(15, 23, 42, 0.42)"
            />
            {/* Stylized trees & highway poles */}
            {[90, 260, 470, 690, 910, 1110].map((x) => (
              <g key={x} transform={`translate(${x}, 0)`}>
                <rect x="-3" y="128" width="6" height="52" fill="#0f172a" opacity="0.65" />
                <circle cx="0" cy="116" r="22" fill="#0d9488" opacity="0.82" />
                <circle cx="-10" cy="126" r="14" fill="#14b8a6" opacity="0.7" />
              </g>
            ))}
            {[175, 580, 1005].map((x) => (
              <g key={`pole-${x}`} transform={`translate(${x}, 0)`}>
                <rect x="-2" y="70" width="4" height="110" fill="#1e293b" opacity="0.75" />
                <path d="M-2,72 L18,64" stroke="#1e293b" strokeWidth="3" opacity="0.75" />
                <circle cx="18" cy="65" r="5" fill="#fde68a" opacity="0.9" />
              </g>
            ))}
          </svg>
        ))}
      </div>

      {/* Grass/shoulder strip */}
      <div className="absolute bottom-[100px] inset-x-0 h-3 bg-gradient-to-r from-teal-700 via-teal-600 to-teal-700" />

      {/* Highway asphalt */}
      <div className="absolute bottom-0 inset-x-0 h-[100px] bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border-t-2 border-slate-600/60">
        {/* Moving dashed center line */}
        <div className="absolute top-[46%] left-0 h-2 w-[calc(100%+240px)] road-dashes opacity-90" />
        {/* Warm curb reflector glow */}
        <div className="absolute bottom-2 inset-x-0 h-1 bg-gradient-to-r from-orange-500/40 via-pink-500/40 to-teal-400/40" />
      </div>

      {/* Animated Indian Luxury Bus */}
      <div className="absolute bottom-[52px] left-[6%] sm:left-[10%] lg:left-[11%] w-[270px] sm:w-[340px] lg:w-[390px] bus-bob">
        {/* Ground shadow */}
        <div className="absolute -bottom-3 left-6 right-4 h-4 rounded-full bg-slate-950/60 blur-sm" />

        <svg viewBox="0 0 420 165" className="w-full h-auto drop-shadow-2xl">
          <defs>
            <linearGradient id="busBodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6d28d9" />
              <stop offset="55%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#f97316" />
            </linearGradient>
            <linearGradient id="windowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(254, 240, 138, 0.72)" />
              <stop offset="100%" stopColor="rgba(254, 240, 138, 0)" />
            </linearGradient>
          </defs>

          {/* Headlight beam */}
          <polygon points="386,112 420,96 420,148 386,128" fill="url(#beamGrad)" />

          {/* Roof AC pod */}
          <rect x="95" y="18" width="120" height="14" rx="7" fill="#f8fafc" />
          <rect x="115" y="22" width="30" height="5" rx="2.5" fill="#14b8a6" />

          {/* Main bus chassis */}
          <path
            d="M28,32 Q28,26 36,26 L360,26 Q380,26 385,48 L392,98 Q393,128 382,130 L28,130 Q18,130 18,118 L18,46 Q18,32 28,32 Z"
            fill="url(#busBodyGrad)"
          />

          {/* White upper window band */}
          <rect x="24" y="42" width="356" height="44" rx="8" fill="#0f172a" opacity="0.92" />

          {/* Passenger windows */}
          {[32, 92, 152, 212, 272].map((x) => (
            <rect
              key={x}
              x={x}
              y="47"
              width="52"
              height="34"
              rx="6"
              fill="url(#windowGrad)"
              opacity="0.92"
            />
          ))}
          {/* Subtle reflection streaks */}
          {[38, 98, 158, 218, 278].map((x) => (
            <path
              key={`ref-${x}`}
              d={`M${x},81 L${x + 14},47 L${x + 22},47 L${x + 8},81 Z`}
              fill="white"
              opacity="0.35"
            />
          ))}

          {/* Front windshield */}
          <path
            d="M332,47 L374,47 Q380,47 382,58 L385,81 L332,81 Z"
            fill="url(#windowGrad)"
          />

          {/* Crisp white & teal livery stripe */}
          <path d="M18,95 L390,95 L390,104 L18,104 Z" fill="#ffffff" opacity="0.95" />
          <path d="M18,104 L390,104 L390,111 L18,111 Z" fill="#14b8a6" />

          {/* Bus label */}
          <text
            x="40"
            y="124"
            fill="#ffffff"
            fontSize="11"
            fontWeight="800"
            letterSpacing="1.8"
          >
            YATRABUS EXPRESS • AC SLEEPER
          </text>

          {/* Taillight */}
          <rect x="17" y="102" width="6" height="16" rx="2" fill="#ef4444" />
          {/* Headlight */}
          <rect x="383" y="112" width="9" height="12" rx="3" fill="#fef08a" />

          {/* Wheel wells */}
          <circle cx="96" cy="132" r="24" fill="#0f172a" />
          <circle cx="312" cy="132" r="24" fill="#0f172a" />

          {/* Rear wheel */}
          <g className="wheel-spin">
            <circle cx="96" cy="132" r="19" fill="#1e293b" stroke="#475569" strokeWidth="3" />
            <circle cx="96" cy="132" r="9" fill="#e2e8f0" />
            <line x1="96" y1="117" x2="96" y2="147" stroke="#64748b" strokeWidth="2.5" />
            <line x1="81" y1="132" x2="111" y2="132" stroke="#64748b" strokeWidth="2.5" />
            <circle cx="96" cy="132" r="3.5" fill="#7c3aed" />
          </g>

          {/* Front wheel */}
          <g className="wheel-spin">
            <circle cx="312" cy="132" r="19" fill="#1e293b" stroke="#475569" strokeWidth="3" />
            <circle cx="312" cy="132" r="9" fill="#e2e8f0" />
            <line x1="312" y1="117" x2="312" y2="147" stroke="#64748b" strokeWidth="2.5" />
            <line x1="297" y1="132" x2="327" y2="132" stroke="#64748b" strokeWidth="2.5" />
            <circle cx="312" cy="132" r="3.5" fill="#ec4899" />
          </g>
        </svg>
      </div>
    </div>
  );
};
