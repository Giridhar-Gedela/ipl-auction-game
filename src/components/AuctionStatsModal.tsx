import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Search, Trophy, X, XCircle } from 'lucide-react';
import type { AuctionRoom, Player } from '../../shared/types';
import {
  DISPLAY_SET_LABELS,
  DISPLAY_SET_ORDER,
  formatLakhs,
  formatShortBasePrice,
  getDisplaySetCode,
  isPlayerOverseas,
} from '../game/rules';
import { OverseasFlightIcon, RoleIcon } from './RoleIcon';
import { TeamCrest } from './TeamCrest';

interface AuctionStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: AuctionRoom;
}

type StatsTab = 'upcoming' | 'sold' | 'unsold' | 'leaderboard';

function getRoleMeta(role: Player['role']): { label: string; textClass: string } {
  switch (role) {
    case 'Batter':
      return { label: 'Batsman', textClass: 'text-sky-300' };
    case 'Bowler':
      return { label: 'Bowler', textClass: 'text-rose-300' };
    case 'All-Rounder':
      return { label: 'All-Rounder', textClass: 'text-violet-300' };
    case 'Wicketkeeper':
      return { label: 'Wicket-Keeper', textClass: 'text-amber-300' };
    default:
      return { label: role, textClass: 'text-zinc-300' };
  }
}

export function AuctionStatsModal({
  isOpen,
  onClose,
  room,
}: AuctionStatsModalProps) {
  const [tab, setTab] = useState<StatsTab>('upcoming');
  const [query, setQuery] = useState('');

  const soldIds = useMemo(
    () => new Set(room.purchases.map((p) => p.playerId)),
    [room.purchases],
  );
  const unsoldIds = useMemo(
    () => new Set(room.auctionState.unsoldPlayerIds ?? []),
    [room.auctionState.unsoldPlayerIds],
  );

  const upcomingPlayers = useMemo(() => {
    const start = room.auctionState.currentPlayerIndex;
    const seen = new Set<string>();
    const list: Player[] = [];
    for (let i = start; i < room.players.length; i++) {
      const p = room.players[i];
      if (!p || soldIds.has(p.id) || unsoldIds.has(p.id) || seen.has(p.id)) continue;
      seen.add(p.id);
      list.push(p);
    }
    return list;
  }, [room.players, room.auctionState.currentPlayerIndex, soldIds, unsoldIds]);

  const unsoldPlayers = useMemo(() => {
    return room.players
      .filter((p) => unsoldIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [room.players, unsoldIds]);

  const groupedUpcoming = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? upcomingPlayers.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.role.toLowerCase().includes(q) ||
            p.country.toLowerCase().includes(q) ||
            DISPLAY_SET_LABELS[getDisplaySetCode(p)].toLowerCase().includes(q),
        )
      : upcomingPlayers;

    const groups = new Map<string, Player[]>();
    for (const code of DISPLAY_SET_ORDER) {
      groups.set(code, []);
    }
    for (const p of filtered) {
      const code = getDisplaySetCode(p);
      groups.get(code)?.push(p);
    }

    return DISPLAY_SET_ORDER.map((code) => {
      const players = (groups.get(code) ?? []).sort((a, b) => a.name.localeCompare(b.name));
      return {
        code,
        label: DISPLAY_SET_LABELS[code],
        players,
      };
    }).filter((g) => g.players.length > 0);
  }, [upcomingPlayers, query]);

  const leaderboard = useMemo(() => {
    return room.teams
      .map((team) => {
        const bought = room.purchases.filter((p) => p.teamId === team.id);
        const spentLakhs = bought.reduce((sum, p) => sum + p.priceLakhs, 0);
        const overseas = bought.filter((p) => isPlayerOverseas(p.player)).length;
        return { team, boughtCount: bought.length, spentLakhs, overseas };
      })
      .sort((a, b) => b.spentLakhs - a.spentLakhs || b.boughtCount - a.boughtCount);
  }, [room.teams, room.purchases]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auction-stats-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[#111114] border border-white/[0.1] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <h2 id="auction-stats-title" className="font-display text-lg sm:text-xl font-bold text-[#FAFAFA]">
            Auction Stats
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close auction stats"
            className="min-w-[36px] min-h-[36px] rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.06] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Underline Tabs */}
        <div className="px-3 sm:px-6 pt-2 border-b border-white/[0.08] flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'upcoming', label: 'Upcoming', count: upcomingPlayers.length, icon: Clock },
              { id: 'sold', label: 'Sold', count: room.purchases.length, icon: CheckCircle2 },
              { id: 'unsold', label: 'Unsold', count: unsoldPlayers.length, icon: XCircle },
              { id: 'leaderboard', label: 'Leaderboard', count: room.teams.length, icon: Trophy },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 rounded-t-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'bg-[#19191E] text-[#FAFAFA] border-[#D4AF37]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                <span
                  className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded ${
                    active ? 'bg-[#D4AF37]/20 text-[#F2D578]' : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-5">
          {tab === 'upcoming' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search player or set..."
                    className="w-full h-9 rounded-lg bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none pl-8 pr-3 text-xs text-[#FAFAFA] placeholder:text-zinc-500"
                  />
                </div>
                <span className="text-[11px] text-zinc-500">
                  Sorted A–Z per set · Auction draw order is randomized every game
                </span>
              </div>

              {groupedUpcoming.length === 0 ? (
                <p className="text-sm text-[#A1A1AA] py-10 text-center">
                  No matching upcoming players remaining.
                </p>
              ) : (
                groupedUpcoming.map((group) => (
                  <section key={group.code} className="space-y-2.5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center rounded-full bg-[#9A6E12]/25 border border-[#D4AF37]/45 px-3 py-1 text-xs font-bold text-[#F0C850] whitespace-nowrap shrink-0">
                        {group.label}
                      </span>
                      <div className="h-[1px] flex-1 bg-white/[0.08]" />
                      <span className="text-[11px] font-mono-tabular text-zinc-400 whitespace-nowrap shrink-0">
                        {group.players.length} {group.players.length === 1 ? 'player' : 'players'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {group.players.map((pl) => {
                        const roleMeta = getRoleMeta(pl.role);
                        const overseas = isPlayerOverseas(pl);
                        return (
                          <div
                            key={pl.id}
                            className="rounded-xl bg-[#18181D] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="text-sm font-bold text-[#FAFAFA] leading-snug truncate">
                                {pl.name}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] font-medium">
                                <span className={`inline-flex items-center gap-1 ${roleMeta.textClass}`}>
                                  <RoleIcon role={pl.role} size={13} />
                                  {roleMeta.label}
                                </span>
                                {overseas && (
                                  <span className="inline-flex items-center gap-1 text-violet-300">
                                    <OverseasFlightIcon size={11} />
                                    OS
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono-tabular text-sm font-bold text-emerald-400 leading-none">
                                {formatShortBasePrice(pl.basePriceLakhs)}
                              </div>
                              <div className="text-[10px] text-zinc-500 mt-1">Base</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </>
          )}

          {tab === 'sold' && (
            room.purchases.length === 0 ? (
              <p className="text-sm text-[#A1A1AA] py-10 text-center">
                No players sold yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[...room.purchases].reverse().map((pur) => {
                  const team = room.teams.find((t) => t.id === pur.teamId);
                  return (
                    <div
                      key={pur.id}
                      className="rounded-xl bg-[#18181D] border border-emerald-500/20 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamCrest
                          code={pur.teamCode}
                          color={team?.primaryColor ?? '#10B981'}
                          size={30}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#FAFAFA] truncate">
                            {pur.player.name}
                          </div>
                          <div className="text-[11px] text-[#A1A1AA] truncate">
                            {pur.teamCode} · {getRoleMeta(pur.player.role).label}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-sm font-bold text-emerald-400 shrink-0">
                        {formatLakhs(pur.priceLakhs)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === 'unsold' && (
            unsoldPlayers.length === 0 ? (
              <p className="text-sm text-[#A1A1AA] py-10 text-center">
                No unsold players so far.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {unsoldPlayers.map((pl) => {
                  const roleMeta = getRoleMeta(pl.role);
                  return (
                    <div
                      key={pl.id}
                      className="rounded-xl bg-[#18181D] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-zinc-200 truncate">{pl.name}</div>
                        <div className={`text-[11px] font-medium ${roleMeta.textClass}`}>
                          {roleMeta.label}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-tabular text-xs font-semibold text-zinc-400">
                          {formatShortBasePrice(pl.basePriceLakhs)}
                        </div>
                        <div className="text-[10px] text-rose-400">Unsold</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {tab === 'leaderboard' && (
            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div
                  key={row.team.id}
                  className="rounded-xl bg-[#18181D] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-tabular text-xs font-bold text-zinc-500 w-5 shrink-0">
                      {idx + 1}
                    </span>
                    <TeamCrest
                      code={row.team.code}
                      color={row.team.primaryColor}
                      size={32}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#FAFAFA] truncate">
                        {row.team.name}
                      </div>
                      <div className="text-[11px] text-[#A1A1AA] font-mono-tabular">
                        {row.boughtCount} players · {row.overseas} OS
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-xs font-bold text-emerald-400">
                      {formatLakhs(row.team.purseLakhs)} left
                    </div>
                    <div className="font-mono-tabular text-[11px] text-zinc-400">
                      Spent {formatLakhs(row.spentLakhs)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
