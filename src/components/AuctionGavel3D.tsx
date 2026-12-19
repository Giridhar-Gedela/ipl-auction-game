import type { AuctionCallPhase } from '../../shared/types';

interface AuctionGavel3DProps {
  phase: AuctionCallPhase;
  reducedMotion?: boolean;
  sequenceKey?: number;
  compact?: boolean;
}

export function AuctionGavel3D({
  phase,
  reducedMotion = false,
  sequenceKey = 0,
  compact = false,
}: AuctionGavel3DProps) {
  const isGoingOnce = phase === 'going_once';
  const isGoingTwice = phase === 'going_twice';
  const isSold = phase === 'sold';

  if (!isGoingOnce && !isGoingTwice && !isSold) return null;

  const armAnimClass = reducedMotion
    ? 'rotate-[-12deg]'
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

  const sparkAnimClass = reducedMotion
    ? 'opacity-0'
    : isSold
      ? 'animate-gavel-spark-sold'
      : 'animate-gavel-spark';

  const burstColor = isSold ? '#34D399' : '#FFB82B';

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
      className={`gavel-stage-flat relative flex items-end justify-start select-none pointer-events-none shrink-0 ${
        compact ? 'w-[50px] h-[38px] sm:w-[68px] sm:h-[52px]' : 'w-[86px] h-[64px]'
      }`}
    >
      {/* Impact Burst Ring */}
      <span
        aria-hidden="true"
        style={{
          borderColor: burstColor,
          boxShadow: `0 0 12px ${burstColor}55`,
        }}
        className={`absolute ${
          compact
            ? 'bottom-[8px] left-[4px] w-[26px] h-[8px] sm:bottom-[11px] sm:left-[6px] sm:w-[34px] sm:h-[10px]'
            : 'bottom-[14px] left-[6px] w-[44px] h-[12px]'
        } rounded-[50%] border-2 ${rippleAnimClass}`}
      />

      {/* Crisp Impact Spark Lines */}
      <svg
        viewBox="0 0 56 26"
        aria-hidden="true"
        className={`absolute ${
          compact ? 'bottom-[14px] left-[0px] w-[46px] h-[20px]' : 'bottom-[18px] left-[0px] w-[56px] h-[24px]'
        } ${sparkAnimClass}`}
      >
        <path d="M12 19 L5 10" stroke={burstColor} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M27 12 L27 3" stroke={burstColor} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M42 19 L49 10" stroke={burstColor} strokeWidth="2.4" strokeLinecap="round" />
      </svg>

      {/* Bold Flat-Vector Sounding Block (navy outline + amber/copper tiers) */}
      <svg
        viewBox="0 0 60 24"
        aria-hidden="true"
        className={`relative z-10 ${compact ? 'w-[46px] h-[18px] ml-0.5' : 'w-[56px] h-[22px] ml-0.5'}`}
      >
        {/* Lower copper plinth */}
        <rect
          x="3"
          y="12"
          width="54"
          height="9"
          rx="2.2"
          fill="#C85A3F"
          stroke="#0D2554"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <rect x="4.5" y="13.5" width="17" height="6" rx="1" fill="#A4422C" />
        {/* Upper gold sounding slab */}
        <rect
          x="10"
          y="5"
          width="40"
          height="7"
          rx="1.8"
          fill="#FFB82B"
          stroke="#0D2554"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <rect x="11.5" y="6.5" width="13" height="4" rx="1" fill="#E89215" />
      </svg>

      {/* Flat-Vector Pivoting Gavel Mallet */}
      <div className={`gavel-arm-flat absolute inset-0 z-20 ${armAnimClass}`}>
        <svg
          viewBox="0 0 92 72"
          aria-hidden="true"
          className="w-full h-full overflow-visible"
        >
          {/* Handle */}
          <g transform="rotate(42 48 34)">
            <rect
              x="44"
              y="34"
              width="10"
              height="38"
              rx="4.8"
              fill="#C85A3F"
              stroke="#0D2554"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            {/* Handle shadow stripe */}
            <rect x="45.6" y="36" width="3.2" height="33" rx="1.4" fill="#A4422C" />

            {/* Mallet Barrel */}
            <rect
              x="35"
              y="10"
              width="28"
              height="25"
              rx="2.5"
              fill="#C85A3F"
              stroke="#0D2554"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            {/* Barrel warm shadow side */}
            <path
              d="M36.5 11.5 H47 V33.5 H36.5 Z"
              fill="#A4422C"
              opacity="0.72"
            />

            {/* Top Gold Cap Band */}
            <rect
              x="31"
              y="5"
              width="36"
              height="8.5"
              rx="2.6"
              fill={isSold ? '#34D399' : '#FFB82B'}
              stroke="#0D2554"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            <rect
              x="32.8"
              y="6.8"
              width="12"
              height="4.8"
              rx="1"
              fill={isSold ? '#10B981' : '#E89215'}
            />

            {/* Bottom Gold Cap Band (striking edge) */}
            <rect
              x="31"
              y="31.5"
              width="36"
              height="8.5"
              rx="2.6"
              fill={isSold ? '#34D399' : '#FFB82B'}
              stroke="#0D2554"
              strokeWidth="2.9"
              strokeLinejoin="round"
            />
            <rect
              x="32.8"
              y="33.3"
              width="12"
              height="4.8"
              rx="1"
              fill={isSold ? '#10B981' : '#E89215'}
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
