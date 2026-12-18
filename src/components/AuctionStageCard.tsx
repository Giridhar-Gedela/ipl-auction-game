import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import type { AuctionRoom, Player } from '../../shared/types';
import {
  formatLakhs,
  getPlayerFanPulse,
  getPlayerFanPulseLabel,
  getPlayerFantasyPoints,
  getPlayerPhaseSummary,
  isPlayerOverseas,
} from '../game/rules';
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

export function getCountryFlag(country: string): string {
  return COUNTRY_FLAGS[country.trim().toLowerCase()] ?? '🏏';
}

interface AuctionStageCardProps {
  room: AuctionRoom;
  player: Player | null;
  serverClockOffsetMs: number;
  showPlayerStats: boolean;
  isStarred: boolean;
  autoBidCapLakhs: number | null;
  onToggleStar: (playerId: string) => void;
}

export function AuctionStageCard({
  room,
  player,
  serverClockOffsetMs,
  showPlayerStats,
  isStarred,
  autoBidCapLakhs,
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
  const totalMs = room.settings.timerSeconds * 1000;
  const pctLeft = Math.min(100, Math.max(0, (timeLeftMs / Math.max(1, totalMs)) * 100));
  const secondsCeil = Math.max(0, Math.ceil(timeLeftMs / 1000));

  const hasCurrentBid = state.highestBidderTeamId !== null && state.currentBidLakhs > 0;
  const leadingTeam = hasCurrentBid
    ? room.teams.find((t) => t.id === state.highestBidderTeamId) ?? null
    : null;

  const displayBidLakhs = hasCurrentBid
    ? state.currentBidLakhs
    : player?.basePriceLakhs ?? 0;

  const lotNumber = Math.min(state.currentPlayerIndex + 1, room.players.length);
  const stageTeams = room.teams.slice(0, 6);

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
      {/* Atmospheric Stadium Backdrop */}
      <div className="relative h-[168px] sm:h-[192px] overflow-hidden border-b border-white/[0.08] bg-[#0B0D10]">
        <img
          src="/assets/images/auction_stadium_hero_1797498199672.jpg"
          alt="Floodlit stadium auction floor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#09090B]/70 via-[#0B1210]/45 to-[#09090B]/95"
        />

        {/* Digital Overhead Scoreboard */}
        <div className="relative z-10 h-full flex flex-col items-center justify-between px-4 py-3.5">
          {state.phase === 'going_once' ||
          state.phase === 'going_twice' ||
          state.phase === 'sold' ||
          state.phase === 'unsold' ? (
            <div
              key={`${state.phase}-${state.sequenceId}`}
              className={`animate-slam-in px-4 py-1 rounded-lg border text-[11px] sm:text-xs font-bold tracking-wider uppercase whitespace-nowrap ${
                state.phase === 'sold'
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : state.phase === 'unsold'
                    ? 'bg-rose-950/90 border-rose-500 text-rose-200'
                    : 'bg-[#F5F2EB] border-[#D4AF37] text-[#09090B]'
              }`}
            >
              {stageCallout}
            </div>
          ) : (
            <div className="h-6" />
          )}

          <div className="rounded-xl bg-[#09090B]/92 border border-[#D4AF37]/45 px-6 py-2.5 text-center shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
            <div className="text-[10px] font-mono-tabular tracking-[0.16em] text-[#A1A1AA] uppercase">
              LOT {lotNumber}/{room.players.length}
            </div>
            <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[#E2C15A] leading-tight mt-0.5">
              {formatLakhs(displayBidLakhs)}
            </div>
            <div className="text-[11px] font-semibold tracking-wider text-[#FAFAFA]/90 uppercase mt-0.5">
              {hasCurrentBid && leadingTeam ? `${leadingTeam.code} LEADS` : 'BASE PRICE'}
            </div>
          </div>

          {/* Stage Floor Franchise Desks */}
          <div className="w-full max-w-2xl grid grid-cols-6 gap-1.5 sm:gap-2">
            {stageTeams.map((team) => {
              const isLeader = state.highestBidderTeamId === team.id;
              return (
                <div
                  key={team.id}
                  style={{
                    borderTopColor: team.primaryColor,
                  }}
                  className={`relative rounded-md border border-t-2 px-1.5 py-1 text-center transition-transform duration-150 ${
                    isLeader
                      ? 'bg-[#1D1D24] border-white/40 -translate-y-1 shadow-[0_0_14px_rgba(212,175,55,0.35)]'
                      : 'bg-[#111115]/85 border-white/[0.08] opacity-75'
                  }`}
                >
                  {isLeader && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-2.5 right-1 w-3 h-3 rounded-full bg-[#F5F2EB] border border-[#09090B]"
                    />
                  )}
                  <span className="font-mono-tabular text-[10px] font-bold tracking-wide text-[#FAFAFA]">
                    {team.code}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Player Spotlight Panel */}
      <div className="p-4 sm:p-5 bg-[#111114] space-y-4">
        {player ? (
          (() => {
            const fantasyPts = getPlayerFantasyPoints(player);
            const fanPulse = getPlayerFanPulse(player);
            const fanPulseLabel = getPlayerFanPulseLabel(fanPulse, player.fanPulseLabel);
            const overseas = isPlayerOverseas(player);
            const isBowlerPrimary = player.role === 'Bowler';
            const primaryStatLabel = isBowlerPrimary ? 'Bowling' : 'Batting';
            const primaryStatVal = isBowlerPrimary
              ? player.bowlingRating
              : player.battingRating;
            const flag = getCountryFlag(player.country);

            return (
              <>
                {/* Top Row: Clean Unboxed Metadata + Target Bookmark */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <PlayerSilhouettePortrait player={player} />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A1A1AA]">
                        <span className="font-semibold text-[#D4AF37]">{player.role}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{getPlayerPhaseSummary(player)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span aria-hidden="true">{flag}</span>
                          <span>{player.country}</span>
                          {overseas && (
                            <span className="text-[#D4AF37] font-semibold">· OS</span>
                          )}
                        </span>
                      </div>

                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#FAFAFA] uppercase leading-tight truncate">
                        {player.name}
                      </h1>

                      <p className="text-[11px] text-[#A1A1AA] truncate">
                        {player.setName || player.category}
                        {showPlayerStats ? ` · ${player.battingStyle}` : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleStar(player.id)}
                    aria-label={isStarred ? 'Remove target star' : 'Star as target player'}
                    className={`min-h-[40px] min-w-[40px] px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors ${
                      isStarred
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#E2C15A]'
                        : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isStarred ? 'fill-current' : ''}`} />
                    <span className="hidden sm:inline whitespace-nowrap">
                      {isStarred && autoBidCapLakhs
                        ? `Auto ≤ ${formatLakhs(autoBidCapLakhs)}`
                        : isStarred
                          ? 'Target'
                          : 'Target'}
                    </span>
                  </button>
                </div>

                {/* Primary Rating Tiles (Batting/Bowling vs Overall) */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#18181D] border border-white/[0.06] py-2.5 px-3 text-center">
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#FAFAFA] leading-none">
                      {primaryStatVal}
                    </div>
                    <div className="text-[11px] text-[#A1A1AA] mt-1">{primaryStatLabel}</div>
                  </div>

                  <div className="rounded-xl bg-[#F5F2EB] py-2.5 px-3 text-center">
                    <div className="font-mono-tabular text-2xl font-extrabold text-[#09090B] leading-none">
                      {player.overallRating}
                    </div>
                    <div className="text-[11px] font-medium text-[#3F3F46] mt-1">Overall</div>
                  </div>
                </div>

                {/* Compact Fantasy, Fan Pulse & Career Stats Row */}
                <div className="rounded-xl bg-[#09090B] border border-white/[0.08] px-3.5 py-2.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[#A1A1AA]">Fantasy Points</span>
                      <span className="font-mono-tabular font-bold text-[#D4AF37]">
                        {fantasyPts.toLocaleString()} FP
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="text-[#A1A1AA]">
                        Fan Pulse · <span className="text-[#FAFAFA] font-medium">{fanPulseLabel}</span>
                      </span>
                      <span className="font-mono-tabular font-bold text-[#FAFAFA]">
                        {fanPulse}/100
                      </span>
                    </div>
                  </div>

                  {showPlayerStats ? (
                    <div
                      data-testid="player-career-stats"
                      className="pt-2 border-t border-white/[0.06] grid grid-cols-3 sm:grid-cols-6 gap-2 text-center"
                    >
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
                  ) : (
                    <div
                      data-testid="player-career-stats-hidden"
                      className="pt-2 border-t border-white/[0.06] text-[11px] text-[#A1A1AA]"
                    >
                      Career CSV stats hidden by host rules
                    </div>
                  )}
                </div>

                {/* Bid Readout & Leading Franchise */}
                <div className="flex items-end justify-between gap-4 pt-1">
                  <div>
                    <div className="text-xs text-[#A1A1AA] font-mono-tabular">
                      Base {formatLakhs(player.basePriceLakhs)}
                    </div>
                    <div className="text-[11px] text-[#A1A1AA] mt-1">
                      {hasCurrentBid ? 'Current bid' : 'Opening bid'}
                    </div>
                    <div className="font-mono-tabular text-3xl sm:text-4xl font-extrabold text-[#FAFAFA] leading-none mt-0.5">
                      {formatLakhs(displayBidLakhs)}
                    </div>
                  </div>

                  {leadingTeam ? (
                    <div className="flex items-center gap-2.5 rounded-xl bg-[#09090B] border border-white/[0.08] px-3 py-2 min-w-0">
                      <TeamCrest
                        code={leadingTeam.code}
                        color={leadingTeam.primaryColor}
                        size={30}
                      />
                      <span className="text-xs sm:text-sm font-semibold text-[#FAFAFA] truncate">
                        {leadingTeam.name}
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-[#A1A1AA] pb-1">
                      Awaiting opening bid
                    </div>
                  )}
                </div>

                {/* Slim Horizontal Countdown Progress Bar + Seconds */}
                <div className="flex items-center gap-3 pt-1">
                  <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        state.status === 'paused'
                          ? 'bg-zinc-500'
                          : timeLeftMs <= 3000
                            ? 'bg-rose-500'
                            : timeLeftMs <= 5500
                              ? 'bg-[#D4AF37]'
                              : 'bg-[#F5F2EB]'
                      }`}
                      style={{ width: `${pctLeft}%` }}
                    />
                  </div>
                  <span
                    aria-live="polite"
                    className={`font-mono-tabular text-xs font-bold min-w-[30px] text-right ${
                      state.status === 'paused'
                        ? 'text-zinc-400'
                        : timeLeftMs <= 3000
                          ? 'text-rose-400'
                          : 'text-[#FAFAFA]'
                    }`}
                  >
                    {state.status === 'paused' ? 'PAUSE' : `${secondsCeil}s`}
                  </span>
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
