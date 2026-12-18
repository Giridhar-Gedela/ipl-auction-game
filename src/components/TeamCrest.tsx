import { useEffect, useState } from 'react';
import type { Player } from '../../shared/types';
import { getTeamLogoUrl } from '../utils/teamLogos';
import { getPlayerImageUrl } from '../utils/playerImages';

function FranchiseEmblem({ code }: { code: string }) {
  switch (code) {
    case 'CSK':
      // Chennai Super Kings: Golden Roaring Lion Crest
      return (
        <g>
          <circle cx="24" cy="24" r="20.5" fill="#172554" stroke="#FDB913" strokeWidth="2" />
          <circle cx="24" cy="24" r="17" fill="#1E3A8A" fillOpacity="0.45" />
          {/* Crown */}
          <path d="M16 14L19 9.5L24 12.5L29 9.5L32 14H16Z" fill="#FDB913" />
          {/* Roaring Lion Mane & Head */}
          <path
            d="M24 14.5C29.8 14.5 34 18.8 33.8 24.4C33.6 29.5 29.4 33.5 24 34.5C18.6 33.5 14.4 29.5 14.2 24.4C14 18.8 18.2 14.5 24 14.5Z"
            fill="#FDB913"
          />
          <path
            d="M19 21.5L22.5 20.5L24 23L25.5 20.5L29 21.5L28 26.5L24 29.5L20 26.5L19 21.5Z"
            fill="#172554"
          />
          <path d="M21 28.5H27L24 32L21 28.5Z" fill="#172554" />
          <circle cx="21.4" cy="23.2" r="1" fill="#FDE047" />
          <circle cx="26.6" cy="23.2" r="1" fill="#FDE047" />
        </g>
      );

    case 'MI':
      // Mumbai Indians: Iconic Sudarshan Chakra Starburst
      return (
        <g>
          <circle cx="24" cy="24" r="20.5" fill="#003575" stroke="#D1AB3E" strokeWidth="2" />
          {/* Chakra Razor Rays */}
          <g fill="#D1AB3E">
            <path d="M24 5.5L26.5 13L21.5 13Z" />
            <path d="M24 42.5L26.5 35L21.5 35Z" />
            <path d="M5.5 24L13 21.5L13 26.5Z" />
            <path d="M42.5 24L35 21.5L35 26.5Z" />
            <path d="M10.9 10.9L17.8 14.5L14.5 17.8Z" />
            <path d="M37.1 37.1L30.2 33.5L33.5 30.2Z" />
            <path d="M37.1 10.9L33.5 17.8L30.2 14.5Z" />
            <path d="M10.9 37.1L14.5 30.2L17.8 33.5Z" />
          </g>
          <circle cx="24" cy="24" r="10.2" fill="#004BA0" stroke="#F8FAFC" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="6.8" fill="#003575" stroke="#D1AB3E" strokeWidth="1.3" />
          <text
            x="24"
            y="26.8"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="7.8"
            fontWeight="800"
            fontFamily="Outfit, sans-serif"
            letterSpacing="0.5"
          >
            MI
          </text>
        </g>
      );

    case 'RCB':
      // Royal Challengers Bengaluru: Crowned Gold Lion on Crimson & Obsidian Shield
      return (
        <g>
          <path
            d="M24 4L39 9.5V23C39 32.5 32.4 39.8 24 43.5C15.6 39.8 9 32.5 9 23V9.5L24 4Z"
            fill="#141417"
            stroke="#D4AF37"
            strokeWidth="2"
          />
          <path
            d="M24 6.5L36.5 11.2V22.8C36.5 30.7 31 37 24 40.3V6.5Z"
            fill="#B91C1C"
          />
          {/* Gold Crown */}
          <path d="M18.5 13.5L21 10L24 12.2L27 10L29.5 13.5H18.5Z" fill="#F3D878" />
          {/* Rampant Lion Silhouette */}
          <path
            d="M22.5 15.2C26.5 15.2 29.5 17.8 29.5 21.5C29.5 24 27.6 25.8 26.8 27.4L29 31.5L25.5 32.5L24 29L20.5 34.5L17.8 32.8L20.6 26.5C18.8 24.8 18 22.4 18.5 19.6C19 16.8 20.6 15.2 22.5 15.2Z"
            fill="#E5C158"
          />
        </g>
      );

    case 'KKR':
      // Kolkata Knight Riders: Winged Gold Knight Helmet on Royal Purple Shield
      return (
        <g>
          <path
            d="M24 4L38.5 10V22.5C38.5 31.8 32.2 39 24 43C15.8 39 9.5 31.8 9.5 22.5V10L24 4Z"
            fill="#2E1A47"
            stroke="#D4AF37"
            strokeWidth="2"
          />
          {/* Horns / Plume */}
          <path d="M13 13C15.5 11.5 18.5 13.2 19.5 17H16.2C14.8 15.5 13.5 14.2 13 13Z" fill="#E5C158" />
          <path d="M35 13C32.5 11.5 29.5 13.2 28.5 17H31.8C33.2 15.5 34.5 14.2 35 13Z" fill="#E5C158" />
          {/* Knight Helmet */}
          <path
            d="M17.5 17.5C17.5 14 20.5 12 24 12C27.5 12 30.5 14 30.5 17.5V27.5L24 34L17.5 27.5V17.5Z"
            fill="#D4AF37"
          />
          {/* Helmet Visor T-Slit */}
          <path d="M19.8 20.5H28.2V22.5H25.2V30.5H22.8V22.5H19.8V20.5Z" fill="#2E1A47" />
        </g>
      );

    case 'SRH':
      // Sunrisers Hyderabad: Fiery Rising Sun & Phoenix Wings
      return (
        <g>
          <circle cx="24" cy="24" r="20.5" fill="#18181B" stroke="#F26522" strokeWidth="2" />
          {/* Rising Sun */}
          <path d="M12.5 25.5C12.5 19.2 17.6 14 24 14C30.4 14 35.5 19.2 35.5 25.5H12.5Z" fill="#F26522" />
          <path d="M15.8 25.5C15.8 21 19.5 17.3 24 17.3C28.5 17.3 32.2 21 32.2 25.5H15.8Z" fill="#FBBF24" />
          {/* Phoenix / Eagle Wings */}
          <path
            d="M8.5 23.5L17.5 25.8L24 21.5L30.5 25.8L39.5 23.5L33 29.8L24 35.5L15 29.8L8.5 23.5Z"
            fill="#EA580C"
            stroke="#FDBA74"
            strokeWidth="0.9"
          />
          <path d="M21 26L24 23.5L27 26L24 32L21 26Z" fill="#18181B" />
        </g>
      );

    case 'RR':
      // Rajasthan Royals: Jaipur Pink & Royal Blue Regal Crown Emblem
      return (
        <g>
          <circle cx="24" cy="24" r="20.5" fill="#1E3A8A" stroke="#EA1A85" strokeWidth="2" />
          <circle cx="24" cy="24" r="16.8" fill="#EA1A85" fillOpacity="0.18" />
          {/* Royal Crown */}
          <path
            d="M12.5 28L10.5 16L17.8 21L24 12.5L30.2 21L37.5 16L35.5 28H12.5Z"
            fill="#EA1A85"
            stroke="#F9A8D4"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <rect x="13" y="29.5" width="22" height="3.2" rx="1.2" fill="#F8FAFC" />
          <circle cx="24" cy="12" r="1.6" fill="#FDE047" />
          <circle cx="10.5" cy="15.5" r="1.4" fill="#FDE047" />
          <circle cx="37.5" cy="15.5" r="1.4" fill="#FDE047" />
        </g>
      );

    case 'DC':
      // Delhi Capitals: Twin Arc Blue/Red Shield with Fierce Tiger Silhouette
      return (
        <g>
          <path
            d="M24 4L38.5 9.5V22.5C38.5 31.8 32.2 39 24 43C15.8 39 9.5 31.8 9.5 22.5V9.5L24 4Z"
            fill="#004C93"
            stroke="#EF1B23"
            strokeWidth="2"
          />
          <path d="M9.5 22.5V9.5L24 4V43C15.8 39 9.5 31.8 9.5 22.5Z" fill="#00356B" />
          {/* Red Inner Crest */}
          <path d="M24 9.5L33 13V22.5C33 28.5 29.1 33.5 24 36.2C18.9 33.5 15 28.5 15 22.5V13L24 9.5Z" fill="#D91E2A" />
          {/* Tiger Head Silhouette */}
          <path
            d="M17.5 18L20 15.5L22.5 17.8H25.5L28 15.5L30.5 18L29.5 24.5L24 29.5L18.5 24.5L17.5 18Z"
            fill="#F8FAFC"
          />
          <path d="M20.5 20.8L22.8 21.8L21.2 22.8L20.5 20.8Z" fill="#00356B" />
          <path d="M27.5 20.8L25.2 21.8L26.8 22.8L27.5 20.8Z" fill="#00356B" />
          <path d="M22.5 25.5H25.5L24 27.5L22.5 25.5Z" fill="#D91E2A" />
        </g>
      );

    case 'PBKS':
      // Punjab Kings: Crimson Shield with Gold Lion & Crest Trim
      return (
        <g>
          <path
            d="M24 4L38.5 9.5V22.5C38.5 31.8 32.2 39 24 43C15.8 39 9.5 31.8 9.5 22.5V9.5L24 4Z"
            fill="#B91C1C"
            stroke="#E5C158"
            strokeWidth="2"
          />
          <path d="M13 13.5L35 30.5" stroke="#E5C158" strokeOpacity="0.28" strokeWidth="3.5" />
          {/* Crowned Lion Head */}
          <path d="M19 14L21.5 10.5L24 12.8L26.5 10.5L29 14H19Z" fill="#F3D878" />
          <path
            d="M17.5 21C17.5 17.2 20.4 14.8 24 14.8C27.6 14.8 30.5 17.2 30.5 21C30.5 25.5 27.6 29.5 24 31.8C20.4 29.5 17.5 25.5 17.5 21Z"
            fill="#E5C158"
          />
          <path d="M20.2 21.5L23 20.8L24 22.8L25 20.8L27.8 21.5L26.6 26.5L24 28.5L21.4 26.5L20.2 21.5Z" fill="#7F1D1D" />
        </g>
      );

    case 'GT':
      // Gujarat Titans: Obsidian Navy & Gold Winged Lightning Crest
      return (
        <g>
          <path
            d="M24 3.5L39.5 12V27L24 43.5L8.5 27V12L24 3.5Z"
            fill="#171E2E"
            stroke="#C9A449"
            strokeWidth="2"
          />
          <path
            d="M24 7.5L35.5 13.8V25.2L24 38.8L12.5 25.2V13.8L24 7.5Z"
            fill="#222C42"
          />
          {/* Titan Lightning Bolt */}
          <path
            d="M26.5 10.5L17.5 23.5H23.2L21 35.5L31.5 21H25.2L26.5 10.5Z"
            fill="#D4AF37"
            stroke="#FDE68A"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </g>
      );

    case 'LSG':
      // Lucknow Super Giants: Winged Garuda Crest in Cobalt & Saffron-Gold
      return (
        <g>
          <circle cx="24" cy="24" r="20.5" fill="#0A3A82" stroke="#F59E0B" strokeWidth="2" />
          {/* Left & Right Garuda Wings */}
          <path d="M7.5 19.5L17 22L19 26.5L10.5 28L7.5 19.5Z" fill="#F59E0B" />
          <path d="M40.5 19.5L31 22L29 26.5L37.5 28L40.5 19.5Z" fill="#F59E0B" />
          <path d="M9.5 15.5L18.5 19.5L17 22L8 18.5L9.5 15.5Z" fill="#38BDF8" />
          <path d="M38.5 15.5L29.5 19.5L31 22L40 18.5L38.5 15.5Z" fill="#38BDF8" />
          {/* Central Crest Diamond & Cricket Ball */}
          <path d="M24 10.5L29.5 21.5L24 35.5L18.5 21.5L24 10.5Z" fill="#F8FAFC" />
          <circle cx="24" cy="22" r="4" fill="#DC2626" stroke="#0A3A82" strokeWidth="1" />
        </g>
      );

    default:
      return (
        <g>
          <path
            d="M24 4L38.5 9.5V22.5C38.5 31.8 32.2 39 24 43C15.8 39 9.5 31.8 9.5 22.5V9.5L24 4Z"
            fill="#111114"
            stroke="#D4AF37"
            strokeWidth="2"
          />
          <text
            x="24"
            y="27"
            textAnchor="middle"
            fill="#F4F4F5"
            fontSize="10.5"
            fontWeight="700"
            fontFamily="Outfit, sans-serif"
          >
            {code.slice(0, 4)}
          </text>
        </g>
      );
  }
}

export function TeamCrest({
  code,
  color,
  size = 36,
}: {
  code: string;
  color?: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const logoSrc = getTeamLogoUrl(code);
  const imgSize = Math.max(16, size - 8);

  if (logoSrc && !imgFailed) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderColor: color ? `${color}66` : 'rgba(255,255,255,0.18)',
        }}
        className="shrink-0 rounded-xl bg-[#F7F7F7] border p-1 flex items-center justify-center overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
      >
        <img
          key={logoSrc}
          src={logoSrc}
          alt={`${code} logo`}
          width={imgSize}
          height={imgSize}
          loading="eager"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="max-w-full max-h-full w-full h-full object-contain select-none"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    >
      <FranchiseEmblem code={code} />
    </svg>
  );
}

export function PlayerSilhouettePortrait({ player }: { player: Player }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [player.id]);

  const initials = player.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const roleAccent =
    player.role === 'Batter'
      ? '#D4AF37'
      : player.role === 'Bowler'
        ? '#94A3B8'
        : player.role === 'All-Rounder'
          ? '#6EE7B7'
          : '#E2C15A';

  const resolvedUrl = getPlayerImageUrl(player);

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        key={resolvedUrl}
        src={resolvedUrl}
        alt={player.name}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-16 h-16 sm:w-24 sm:h-24 rounded-lg object-cover border border-[#D4AF37]/40 bg-[#141418] shrink-0"
      />
    );
  }

  return (
    <div className="relative w-16 h-16 sm:w-24 sm:h-24 rounded-lg bg-[#141418] border border-zinc-800 flex items-center justify-center overflow-hidden shrink-0">
      <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id="pGlowMinimal" cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor={roleAccent} stopOpacity="0.18" />
            <stop offset="100%" stopColor="#09090B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="96" height="96" fill="url(#pGlowMinimal)" />
        <circle cx="48" cy="34" r="15" fill="#1F1F25" stroke={roleAccent} strokeWidth="1.4" />
        <path
          d="M22 86C22 68 33 56 48 56C63 56 74 68 74 86"
          fill="#1F1F25"
          stroke={roleAccent}
          strokeWidth="1.4"
        />
        <text
          x="48"
          y="39"
          textAnchor="middle"
          fill="#F4F4F5"
          fontSize="13"
          fontWeight="700"
          fontFamily="Outfit, sans-serif"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
}

const COUNTRY_FLAG_MAP: Record<string, string> = {
  india: '🇮🇳',
  ind: '🇮🇳',
  australia: '🇦🇺',
  aus: '🇦🇺',
  england: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  eng: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'south africa': '🇿🇦',
  sa: '🇿🇦',
  rsa: '🇿🇦',
  'new zealand': '🇳🇿',
  nz: '🇳🇿',
  'west indies': '🌴',
  wi: '🌴',
  afghanistan: '🇦🇫',
  afg: '🇦🇫',
  'sri lanka': '🇱🇰',
  sl: '🇱🇰',
  bangladesh: '🇧🇩',
  ban: '🇧🇩',
  zimbabwe: '🇿🇼',
  zim: '🇿🇼',
  ireland: '🇮🇪',
  ire: '🇮🇪',
  singapore: '🇸🇬',
  namibia: '🇳🇦',
  scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  usa: '🇺🇸',
  uae: '🇦🇪',
  nepal: '🇳🇵',
};

export function getCountryFlag(country: string): string {
  const key = (country || '').trim().toLowerCase();
  return COUNTRY_FLAG_MAP[key] ?? '🏏';
}

export function CricketRoleIcon({
  role,
  size = 15,
  className = '',
}: {
  role: Player['role'];
  size?: number;
  className?: string;
}) {
  if (role === 'Batter') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          d="M17.5 3.5L20.5 6.5L18.2 8.8L15.2 5.8L17.5 3.5Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15.2 5.8L6.2 14.8C5.4 15.6 5.4 16.9 6.2 17.7L6.3 17.8C7.1 18.6 8.4 18.6 9.2 17.8L18.2 8.8"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6.2 17.8L3.5 20.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (role === 'Bowler') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle
          cx="12"
          cy="12"
          r="8.5"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M6.2 6.8C9.8 9.2 14.2 14.8 17.8 17.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="2 2"
        />
        <path
          d="M7.6 5.4C11.2 7.8 15.6 13.4 19.2 15.8"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  if (role === 'Wicketkeeper') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path d="M7 20V6M12 20V6M17 20V6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M6 5.5H11M13 5.5H18" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="19" cy="17" r="2.5" fill="currentColor" />
      </svg>
    );
  }

  // All-Rounder: crossed Cricket Bat + Stitched Ball
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16.5 3.5L20 7L10 17L6.5 13.5L16.5 3.5Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M6.5 17.5L3.5 20.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle
        cx="17"
        cy="17"
        r="3.8"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function TeamJerseyEmptyAvatar({
  code,
  primaryColor,
  accentColor,
  size = 42,
}: {
  code: string;
  primaryColor: string;
  accentColor?: string;
  size?: number;
}) {
  const accent = accentColor || '#FAFAFA';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="32" cy="32" r="30" fill="#141418" stroke="#27272A" strokeWidth="1.5" />
      {/* Minimal head silhouette */}
      <circle cx="32" cy="21" r="9.5" fill="#52525B" />
      {/* Shoulders & IPL Team Jersey */}
      <path
        d="M12.5 55.5C13.8 42.5 21.5 34.5 32 34.5C42.5 34.5 50.2 42.5 51.5 55.5C46.2 59.6 39.4 62 32 62C24.6 62 17.8 59.6 12.5 55.5Z"
        fill={primaryColor}
      />
      {/* Jersey V-neck collar & diagonal trim */}
      <path d="M26.5 35L32 41L37.5 35" fill="#09090B" fillOpacity="0.55" />
      <path
        d="M25.5 35L32 42L38.5 35"
        stroke={accent}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 46.5L47.5 42.5"
        stroke={accent}
        strokeOpacity="0.35"
        strokeWidth="2.5"
      />
      <text
        x="32"
        y="53.5"
        textAnchor="middle"
        fill="#09090B"
        fillOpacity="0.88"
        fontSize="8.5"
        fontWeight="900"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {code.slice(0, 4)}
      </text>
    </svg>
  );
}
