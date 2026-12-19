import { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import type { AuctionRoom, Player } from '../../shared/types';
import {
  DISPLAY_SET_LABELS,
  formatFanPulseOutOf10,
  formatFantasyScore100,
  formatLakhs,
  getDisplaySetCode,
  getPlayerFanPulse,
  getPlayerFanPulseLabel,
  getPlayerPhaseSummary,
  isPlayerOverseas,
} from '../game/rules';
import { AuctionGavel3D } from './AuctionGavel3D';
import { OverseasFlightIcon, RoleIcon } from './RoleIcon';
import { PlayerSilhouettePortrait, TeamCrest } from './TeamCrest';

const COUNTRY_FLAGS: Record<string, string> = {
  india: '🇮🇳',
  australia: '🇦🇺',
  england: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  'south africa': '🇿🇦',
  'new zealand': '🇳🇿',
  'west indies': '🌴',
  afghanistan: '🇦🇫',
  'sri lanka': '🇱🇰',
  bangladesh: '🇧🇩',
  ireland: '🇮🇪',
  zimbabwe: '🇿🇼',
  singapore: '🇸🇬',
  nepal: '🇳🇵',
  netherlands: '🇳🇱',
  namibia: '🇳🇦',
  usa: '🇺🇸',
};

const COUNTRY_FLAG_IMAGES: Record<string, string> = {
  india: '/assets/aistudio/download__2__d6bd671f.jpeg',
  england: '/assets/aistudio/download__1__cac7dd2b.jpeg',
  australia:
    '/assets/aistudio/Bandeira_da_Austr_lia__a_bandeira_da_Austr_lia___Vetor_Premium_6b5bebf5.jpeg',
  'new zealand':
    '/assets/aistudio/File_Flag_of_New_Zealand__3-2__svg_-_Wikimedia_Commons_854bd50b.jpeg',
  'west indies':
    '/assets/aistudio/West_Indies_Polyester_Fabric_Flag_5ft_x_3ft_f83dbc3d.jpeg',
  afghanistan: '/assets/aistudio/Afghanistan_Facts_23c67a26.jpeg',
  'sri lanka':
    '/assets/aistudio/File_Flag_of_Sri_Lanka__3-2__svg_-_Wikimedia_Commons_a1e13ad4.jpeg',
  'south africa':
    '/assets/aistudio/Barbados_things_2561___barbados__places__3047b356.jpeg',
  usa: '/assets/aistudio/Download_united_states_of_america_flag_icon_for____e8ccf2a5.jpeg',
};

export function getCountryFlag(country: string): string {
  return COUNTRY_FLAGS[country.trim().toLowerCase()] ?? '🏏';
}

function CountryFlag({ country }: { country: string }) {
  const key = country.trim().toLowerCase();
  const imgSrc = COUNTRY_FLAG_IMAGES[key];

  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={`${country} flag`}
        referrerPolicy="no-referrer"
        className="w-[18px] h-[12px] rounded-[2px] object-cover border border-white/15 shrink-0"
      />
    );
  }

  if (key === 'bangladesh') {
    return (
      <svg
        viewBox="0 0 18 12"
        aria-label={`${country} flag`}
        className="w-[18px] h-[12px] rounded-[2px] border border-white/15 shrink-0"
      >
        <rect width="18" height="12" fill="#006A4E" />
        <circle cx="8" cy="6" r="3.4" fill="#F42A41" />
      </svg>
    );
  }

  if (key === 'nepal') {
    return (
      <svg
        viewBox="0 0 18 12"
        aria-label={`${country} flag`}
        className="w-[18px] h-[12px] rounded-[2px] border border-white/15 bg-[#09090B] shrink-0"
      >
        <polygon points="3,1 13,6 6,6 14,11 3,11" fill="#DC143C" stroke="#003893" strokeWidth="1" />
      </svg>
    );
  }

  if (key === 'ireland') {
    return (
      <svg
        viewBox="0 0 18 12"
        aria-label={`${country} flag`}
        className="w-[18px] h-[12px] rounded-[2px] border border-white/15 shrink-0"
      >
        <rect x="0" width="6" height="12" fill="#169B62" />
        <rect x="6" width="6" height="12" fill="#FFFFFF" />
        <rect x="12" width="6" height="12" fill="#FF883E" />
      </svg>
    );
  }

  if (key === 'netherlands') {
    return (
      <svg
        viewBox="0 0 18 12"
        aria-label={`${country} flag`}
        className="w-[18px] h-[12px] rounded-[2px] border border-white/15 shrink-0"
      >
        <rect y="0" width="18" height="4" fill="#AE1C28" />
        <rect y="4" width="18" height="4" fill="#FFFFFF" />
        <rect y="8" width="18" height="4" fill="#21468B" />
      </svg>
    );
  }

  if (key === 'zimbabwe') {
    return (
      <svg
        viewBox="0 0 18 12"
        aria-label={`${country} flag`}
        className="w-[18px] h-[12px] rounded-[2px] border border-white/15 shrink-0"
      >
        <rect y="0" width="18" height="2.4" fill="#319208" />
        <rect y="2.4" width="18" height="2.4" fill="#FFD200" />
        <rect y="4.8" width="18" height="2.4" fill="#DE2010" />
        <rect y="7.2" width="18" height="2.4" fill="#FFD200" />
        <rect y="9.6" width="18" height="2.4" fill="#319208" />
        <polygon points="0,0 7,6 0,12" fill="#FFFFFF" stroke="#000000" strokeWidth="0.6" />
      </svg>
    );
  }

  return (
    <span aria-hidden="true" className="text-xs leading-none">
      {getCountryFlag(country)}
    </span>
  );
}

interface AuctionStageCardProps {
  room: AuctionRoom;
  player: Player | null;
  serverClockOffsetMs: number;
  showPlayerStats: boolean;
  isStarred: boolean;
  autoBidCapLakhs: number | null;
  reducedMotion?: boolean;
  onToggleStar: (playerId: string) => void;
}

export function AuctionStageCard({
  room,
  player,
  serverClockOffsetMs,
  showPlayerStats,
  isStarred,
  autoBidCapLakhs,
  reducedMotion = false,
  onToggleStar,
}: AuctionStageCardProps) {
  const [nowMs, setNowMs] = useState(() => Date.now() + serverClockOffsetMs);
  const state = room.auctionState;

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + serverClockOffsetMs);
    }, 150);
    return () => clearInterval(id);
  }, [serverClockOffsetMs]);

  const timeLeftMs =
    state.status === 'paused'
      ? state.remainingMsWhenPaused ?? 0
      : Math.max(0, state.deadlineAt - nowMs);
  const secondsCeil = Math.max(0, Math.ceil(timeLeftMs / 1000));

  const hasCurrentBid = state.highestBidderTeamId !== null && state.currentBidLakhs > 0;
  const leadingTeam = hasCurrentBid
    ? room.teams.find((t) => t.id === state.highestBidderTeamId) ?? null
    : null;

  const displayBidLakhs = hasCurrentBid
    ? state.currentBidLakhs
    : player?.basePriceLakhs ?? 0;

  const lotNumber = Math.min(state.currentPlayerIndex + 1, room.players.length);
  const stageTeams = room.teams;
  const isHammerActive =
    state.phase === 'going_once' ||
    state.phase === 'going_twice' ||
    state.phase === 'sold';

  const highValueTier =
    state.currentBidLakhs >= 2500
      ? 'superstar'
      : state.currentBidLakhs >= 2000
        ? 'critical'
        : state.currentBidLakhs >= 1500
          ? 'high'
          : 'normal';

  const stageBorderGlow =
    highValueTier === 'superstar'
      ? 'border-[#D4AF37] shadow-[0_0_32px_rgba(212,175,55,0.2)]'
      : highValueTier === 'critical'
        ? 'border-rose-500/80 shadow-[0_0_24px_rgba(244,63,94,0.18)]'
        : highValueTier === 'high'
          ? 'border-[#D4AF37]/60'
          : 'border-white/[0.1]';

  let stageCallout = 'OPENING CALL';
  if (state.status === 'paused') {
    stageCallout = 'AUCTION PAUSED';
  } else if (state.phase === 'sold') {
    stageCallout = `SOLD TO ${state.highestBidderTeamCode ?? 'TEAM'}`;
  } else if (state.phase === 'unsold') {
    stageCallout = 'UNSOLD';
  } else if (state.phase === 'going_twice') {
    stageCallout = hasCurrentBid
      ? `GOING TWICE · ${state.highestBidderTeamCode} AT ${formatLakhs(state.currentBidLakhs)}`
      : 'GOING TWICE · FINAL CALL';
  } else if (state.phase === 'going_once') {
    stageCallout = hasCurrentBid
      ? `GOING ONCE · ${state.highestBidderTeamCode} LEADS`
      : 'GOING ONCE';
  } else if (hasCurrentBid && leadingTeam) {
    stageCallout = `${leadingTeam.code} LEADS`;
  }

  return (
    <div
      className={`relative rounded-2xl bg-[#111114] border overflow-hidden transition-all ${stageBorderGlow}`}
    >
      {/* Ultra-slim Top Lot Strip + 10-Team Ticker (bid amount & gavel merged into bottom bar) */}
      <div className="border-b border-white/[0.08] bg-[#0B0B0F] px-3 sm:px-4 py-1.5 sm:py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="text-[10px] font-mono-tabular tracking-[0.12em] text-[#A1A1AA] uppercase truncate">
            LOT {lotNumber}/{room.players.length}
            {player ? ` · ${DISPLAY_SET_LABELS[getDisplaySetCode(player)]}` : ''}
          </div>
          {state.phase === 'going_once' ||
          state.phase === 'going_twice' ||
          state.phase === 'sold' ||
          state.phase === 'unsold' ? (
            <div
              key={`${state.phase}-${state.sequenceId}`}
              className={`animate-slam-in inline-flex items-center max-w-[60%] px-2 py-0.5 rounded-md border text-[10px] font-bold tracking-wider uppercase truncate shrink-0 ${
                state.phase === 'sold'
                  ? 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200'
                  : state.phase === 'unsold'
                    ? 'bg-rose-950/90 border-rose-500/80 text-rose-200'
                    : 'bg-[#F5F2EB] border-[#D4AF37] text-[#09090B]'
              }`}
            >
              {stageCallout}
            </div>
          ) : (
            <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-[#E2C15A] uppercase truncate shrink-0">
              {stageCallout}
            </div>
          )}
        </div>

        {/* Ultra-compact 10-team ticker strip */}
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
          {stageTeams.map((team) => {
            const isLeader = state.highestBidderTeamId === team.id;
            const isPassed = team.passedCurrentPlayer;
            return (
              <div
                key={team.id}
                style={{ borderTopColor: team.primaryColor }}
                className={`relative rounded border border-t-2 px-1 py-0.5 sm:py-1 text-center transition-colors ${
                  isLeader
                    ? 'bg-[#1E1E26] border-[#D4AF37]/80 text-[#FAFAFA]'
                    : isPassed
                      ? 'bg-[#09090B] border-white/[0.04] text-zinc-600 opacity-50'
                      : 'bg-[#111116] border-white/[0.07] text-zinc-300'
                }`}
              >
                {isLeader && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 right-0.5 w-2 h-2 rounded-full bg-[#E2C15A] ring-2 ring-[#0B0B0F]"
                  />
                )}
                <div className="font-mono-tabular text-[10px] font-bold tracking-wide truncate leading-none">
                  {team.code}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Player Spotlight Panel */}
      <div className="p-3 sm:p-4 bg-[#111114] space-y-2.5 sm:space-y-3">
        {player ? (
          (() => {
            const fantasyScore = formatFantasyScore100(player);
            const fanPulse = getPlayerFanPulse(player);
            const fanPulseLabel = getPlayerFanPulseLabel(fanPulse, player.fanPulseLabel);
            const overseas = isPlayerOverseas(player);
            const isBowlerPrimary = player.role === 'Bowler';
            const primaryStatLabel = isBowlerPrimary ? 'Bowling' : 'Batting';
            const primaryStatVal = isBowlerPrimary
              ? player.bowlingRating
              : player.battingRating;
            return (
              <>
                {/* Top Row: Role Symbol, Phase, Country Flag, Overseas Flight Highlight + Target Bookmark */}
                <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <PlayerSilhouettePortrait player={player} />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#A1A1AA]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#FAFAFA] whitespace-nowrap">
                          <RoleIcon role={player.role} size={16} />
                          <span>{player.role}</span>
                        </span>
                        <span aria-hidden="true" className="text-zinc-600 hidden sm:inline">·</span>
                        <span className="hidden sm:inline truncate">{getPlayerPhaseSummary(player)}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#FAFAFA]/90">
                          <CountryFlag country={player.country} />
                          <span>{player.country}</span>
                        </span>
                        {overseas && (
                          <OverseasFlightIcon size={13} showLabel />
                        )}
                      </div>

                      <h1 className="font-display text-xl sm:text-3xl font-extrabold tracking-tight text-[#FAFAFA] uppercase leading-[1.08] break-words">
                        {player.name}
                      </h1>

                      <p className="text-[11px] text-[#A1A1AA] truncate">
                        {DISPLAY_SET_LABELS[getDisplaySetCode(player)]}
                        {showPlayerStats ? ` · ${player.battingStyle}` : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleStar(player.id)}
                    aria-label={isStarred ? 'Remove from watchlist' : 'Bookmark as target player'}
                    className={`min-h-[38px] min-w-[38px] px-2 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
                      isStarred
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#E2C15A]'
                        : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isStarred ? 'fill-current' : ''}`} />
                    <span className="hidden sm:inline whitespace-nowrap">
                      {isStarred && autoBidCapLakhs
                        ? `Auto ≤ ${formatLakhs(autoBidCapLakhs)}`
                        : 'Target'}
                    </span>
                  </button>
                </div>

                {/* Primary Rating Tiles (Batting/Bowling vs Overall) */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div className="rounded-xl bg-[#18181D] border border-white/[0.06] py-1.5 sm:py-2.5 px-3 text-center">
                    <div className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-[#FAFAFA] leading-none">
                      {primaryStatVal}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#A1A1AA] mt-0.5 sm:mt-1">{primaryStatLabel}</div>
                  </div>

                  <div className="rounded-xl bg-[#F5F2EB] py-1.5 sm:py-2.5 px-3 text-center">
                    <div className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-[#09090B] leading-none">
                      {player.overallRating}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-medium text-[#3F3F46] mt-0.5 sm:mt-1">Overall</div>
                  </div>
                </div>

                {/* Compact Fantasy, Fan Pulse & Career Stats Row */}
                <div className="rounded-xl bg-[#09090B] border border-white/[0.08] px-3.5 py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[#A1A1AA]">Fantasy Points</span>
                      <span className="font-mono-tabular font-bold text-[#D4AF37]">
                        {fantasyScore}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="text-[#A1A1AA]">
                        Fan Pulse · <span className="text-[#FAFAFA] font-medium">{fanPulseLabel}</span>
                      </span>
                      <span className="font-mono-tabular font-bold text-[#FAFAFA]">
                        {formatFanPulseOutOf10(fanPulse)}/10
                      </span>
                    </div>
                  </div>

                  {showPlayerStats ? (
                    <div
                      data-testid="player-career-stats"
                      className="pt-2 border-t border-white/[0.06] space-y-2"
                    >
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Matches</div>
                          <div className="font-mono-tabular text-xs font-bold text-[#FAFAFA]">
                            {player.matches ?? '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Runs</div>
                          <div className="font-mono-tabular text-xs font-bold text-[#D4AF37]">
                            {player.runs !== undefined ? player.runs.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Bat Avg</div>
                          <div className="font-mono-tabular text-xs font-bold text-[#FAFAFA]">
                            {player.battingAvg !== undefined ? player.battingAvg.toFixed(1) : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Strike Rate</div>
                          <div className="font-mono-tabular text-xs font-bold text-emerald-400">
                            {player.strikeRate !== undefined ? player.strikeRate.toFixed(1) : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Wickets</div>
                          <div className="font-mono-tabular text-xs font-bold text-[#FAFAFA]">
                            {player.wickets !== undefined ? player.wickets : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#A1A1AA]">Economy</div>
                          <div className="font-mono-tabular text-xs font-bold text-[#FAFAFA]">
                            {player.economy !== undefined && player.economy > 0
                              ? player.economy.toFixed(2)
                              : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      data-testid="player-career-stats-hidden"
                      className="pt-2 border-t border-white/[0.06] text-[11px] text-[#A1A1AA]"
                    >
                      Career CSV stats hidden by host rules
                    </div>
                  )}
                </div>

                {/* Merged Unified Bid Readout, Leading Franchise, Animated Gavel & Countdown */}
                <div className="flex items-end justify-between gap-2 sm:gap-3 pt-2.5 border-t border-white/[0.08]">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                      Base {formatLakhs(player.basePriceLakhs)} · {hasCurrentBid ? 'Current bid' : 'Opening bid'}
                    </div>
                    <div className="font-mono-tabular text-2xl sm:text-4xl font-extrabold text-[#E2C15A] leading-none mt-1">
                      {formatLakhs(displayBidLakhs)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
                    {isHammerActive && (
                      <AuctionGavel3D
                        phase={state.phase}
                        reducedMotion={reducedMotion}
                        sequenceKey={state.sequenceId}
                        compact
                      />
                    )}

                    {leadingTeam ? (
                      <div className="flex items-center gap-2 rounded-xl bg-[#09090B] border border-white/[0.08] px-2.5 py-1.5 min-w-0 max-w-[140px] sm:max-w-[190px]">
                        <TeamCrest
                          code={leadingTeam.code}
                          color={leadingTeam.primaryColor}
                          size={28}
                        />
                        <span className="text-xs font-semibold text-[#FAFAFA] truncate hidden sm:inline">
                          {leadingTeam.name}
                        </span>
                        <span className="font-mono-tabular text-xs font-bold text-[#FAFAFA] sm:hidden">
                          {leadingTeam.code}
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#A1A1AA] hidden sm:block whitespace-nowrap">
                        Awaiting bid
                      </div>
                    )}

                    <div
                      aria-live="polite"
                      className={`min-w-[50px] h-[46px] px-2 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-colors ${
                        state.status === 'paused'
                          ? 'bg-[#09090B] border-zinc-700 text-zinc-400'
                          : timeLeftMs <= 3000
                            ? 'bg-rose-950/50 border-rose-500/70 text-rose-300'
                            : 'bg-[#1D1607]/85 border-[#D4AF37]/55 text-[#E2C15A]'
                      }`}
                    >
                      <span className="font-mono-tabular text-lg font-extrabold leading-none">
                        {state.status === 'paused' ? '||' : secondsCeil}
                      </span>
                      <span className="text-[9px] font-bold tracking-widest uppercase opacity-80 mt-0.5">
                        {state.status === 'paused' ? 'PAUSE' : 'SEC'}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            );
          })()
        ) : (
          <div className="py-12 text-center text-sm text-[#A1A1AA]">
            Preparing next player...
          </div>
        )}
      </div>
    </div>
  );
}
