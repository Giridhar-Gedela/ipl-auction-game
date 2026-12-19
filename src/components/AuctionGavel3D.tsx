import type { AuctionCallPhase } from '../../shared/types';

interface AuctionGavel3DProps {
  phase: AuctionCallPhase;
  reducedMotion?: boolean;
  sequenceKey?: number;
}

export function AuctionGavel3D({
  phase,
  reducedMotion = false,
  sequenceKey = 0,
}: AuctionGavel3DProps) {
  const isGoingOnce = phase === 'going_once';
  const isGoingTwice = phase === 'going_twice';
  const isSold = phase === 'sold';

  if (!isGoingOnce && !isGoingTwice && !isSold) return null;

  const armAnimClass = reducedMotion
    ? 'rotate-[-10deg]'
    : isSold
      ? 'animate-gavel-strike'
      : isGoingTwice
        ? 'animate-gavel-tap-fast'
        : 'animate-gavel-tap';

  const rippleAnimClass = reducedMotion
    ? 'opacity-0'
    : isSold
      ? 'animate-gavel-ripple-once'
      : isGoingTwice
        ? 'animate-gavel-ripple-fast'
        : 'animate-gavel-ripple';

  const ringColor = isSold ? '#34D399' : '#D4AF37';

  return (
    <div
      key={`gavel-${phase}-${sequenceKey}`}
      aria-label={
        isSold
          ? 'Auction hammer struck sold'
          : isGoingTwice
            ? 'Auction hammer tapping going twice'
            : 'Auction hammer tapping going once'
      }
      className="gavel-stage-3d relative w-[92px] h-[68px] flex items-end justify-center select-none pointer-events-none shrink-0"
    >
      {/* Sounding Block Impact Ripple */}
      <span
        aria-hidden="true"
        style={{
          borderColor: ringColor,
          boxShadow: `0 0 14px ${ringColor}66`,
        }}
        className={`absolute bottom-[8px] left-[22px] w-11 h-3.5 rounded-[50%] border-2 ${rippleAnimClass}`}
      />

      {/* 3D Sounding Block (Pedestal Base) */}
      <svg
        viewBox="0 0 64 24"
        aria-hidden="true"
        className="w-[58px] h-[22px] -translate-x-2 drop-shadow-[0_6px_10px_rgba(0,0,0,0.85)]"
      >
        <defs>
          <linearGradient id="blockTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6D4428" />
            <stop offset="50%" stopColor="#4A2C17" />
            <stop offset="100%" stopColor="#2B170A" />
          </linearGradient>
          <linearGradient id="blockSide" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2A160B" />
            <stop offset="42%" stopColor="#5C3820" />
            <stop offset="100%" stopColor="#1D0F07" />
          </linearGradient>
          <linearGradient id="brassRim" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8C6D1F" />
            <stop offset="50%" stopColor="#F5DE8C" />
            <stop offset="100%" stopColor="#8C6D1F" />
          </linearGradient>
        </defs>
        <path
          d="M6 9 L6 16 C6 20 17.6 22.5 32 22.5 C46.4 22.5 58 20 58 16 L58 9 Z"
          fill="url(#blockSide)"
        />
        <ellipse cx="32" cy="14" rx="26" ry="5.6" fill="none" stroke="url(#brassRim)" strokeWidth="1.2" opacity="0.7" />
        <ellipse cx="32" cy="9" rx="26" ry="6.2" fill="url(#blockTop)" stroke="url(#brassRim)" strokeWidth="1.1" />
        <ellipse cx="32" cy="8.5" rx="19" ry="3.8" fill="#321C0F" opacity="0.65" />
      </svg>

      {/* 3D Pivoting Wooden & Brass Auction Gavel */}
      <div className={`gavel-arm-3d absolute inset-0 flex items-center justify-center ${armAnimClass}`}>
        <svg
          viewBox="0 0 96 64"
          aria-hidden="true"
          className="w-[88px] h-[58px] -translate-y-1 drop-shadow-[0_10px_14px_rgba(0,0,0,0.75)]"
        >
          <defs>
            <linearGradient id="gavelHandle" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#A66D42" />
              <stop offset="45%" stopColor="#5D361B" />
              <stop offset="100%" stopColor="#261308" />
            </linearGradient>
            <linearGradient id="gavelHead" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2B1609" />
              <stop offset="28%" stopColor="#8A552F" />
              <stop offset="52%" stopColor="#B87A4B" />
              <stop offset="78%" stopColor="#5D351B" />
              <stop offset="100%" stopColor="#211007" />
            </linearGradient>
            <linearGradient id="gavelBrass" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7A5B15" />
              <stop offset="45%" stopColor="#F8E496" />
              <stop offset="75%" stopColor="#D4AF37" />
              <stop offset="100%" stopColor="#6D4F12" />
            </linearGradient>
            <radialGradient id="gavelCap" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFF0B2" />
              <stop offset="60%" stopColor="#D4AF37" />
              <stop offset="100%" stopColor="#6F5113" />
            </radialGradient>
          </defs>

          {/* Handle */}
          <path
            d="M36 28 L80 49 C82.5 50.2 84.5 48.2 83.2 46 L82.8 45.2 C82.1 44 80.5 43.2 79 42.6 L38 23.2 Z"
            fill="url(#gavelHandle)"
            stroke="#1A0C04"
            strokeWidth="0.6"
          />
          {/* Brass Handle Collar */}
          <polygon points="36,22.2 42.5,25.2 40.3,30.2 33.8,27.2" fill="url(#gavelBrass)" />
          {/* Handle End Knob */}
          <circle cx="81.6" cy="47.2" r="3.2" fill="url(#gavelCap)" stroke="#4A340B" strokeWidth="0.5" />

          {/* Gavel Mallet Head (3D cylinder rotated to strike flat on block) */}
          <g transform="translate(26, 26) rotate(24)">
            {/* Back bevel */}
            <rect x="-11" y="-19" width="22" height="38" rx="4" fill="url(#gavelHead)" stroke="#1E0E06" strokeWidth="0.7" />
            {/* Center raised highlight band */}
            <rect x="-11.5" y="-5" width="23" height="10" rx="1.5" fill="url(#gavelBrass)" opacity="0.92" />
            {/* Top cap & bottom cap brass rings */}
            <rect x="-11.5" y="-17.2" width="23" height="4.2" rx="1" fill="url(#gavelBrass)" />
            <rect x="-11.5" y="13" width="23" height="4.2" rx="1" fill="url(#gavelBrass)" />
            {/* Striking face (bottom ellipse) */}
            <ellipse cx="0" cy="18.6" rx="11.2" ry="3.2" fill={isSold ? '#34D399' : '#B8942E'} stroke="#1A0C04" strokeWidth="0.6" opacity="0.95" />
            {/* Upper face (top ellipse) */}
            <ellipse cx="0" cy="-18.6" rx="11.2" ry="3" fill="#4A2A14" stroke="#D4AF37" strokeWidth="0.8" />
          </g>
        </svg>
      </div>
    </div>
  );
}
