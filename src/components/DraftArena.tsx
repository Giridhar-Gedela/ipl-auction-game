import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Check,
  Copy,
  Pause,
  Play,
  Search,
  X,
} from 'lucide-react';
import type { AuctionRoom, AuthUser, Player, PlayerRole } from '../../shared/types';
import {
  AUCTION_FORMAT_PRESETS,
  getFormatLimits,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  validateDraftPick,
} from '../game/rules';
import { api } from '../utils/apiClient';
import { getPlayerImageUrl } from '../utils/playerImages';
import { OverseasFlightIcon, RoleIcon } from './RoleIcon';
import { TeamCrest } from './TeamCrest';

interface DraftArenaProps {
  room: AuctionRoom;
  user: AuthUser;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
}

const ROLE_FILTERS: ('All' | PlayerRole)[] = ['All', 'Batter', 'All-Rounder', 'Wicketkeeper', 'Bowler'];

export function DraftArena({ room, user, onRoomUpdate, onLeaveRoom }: DraftArenaProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | PlayerRole>('All');
  const [originFilter, setOriginFilter] = useState<'All' | 'IND' | 'OS'>('All');
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const isHost = room.hostUserId === user.id;
  const limits = getFormatLimits(room.settings);
  const ds = room.draftState;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const currentTeam = room.teams.find((t) => t.id === ds?.currentTeamId) ?? null;
  const isMyTurn = Boolean(myTeam && currentTeam && myTeam.id === currentTeam.id && room.auctionState.status === 'live');
  const purchasedIds = useMemo(() => new Set(room.purchases.map((p) => p.playerId)), [room.purchases]);

  const myCounts = useMemo(
    () => (myTeam ? getTeamRestrictionCounts(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );

  const availablePlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return room.players
      .filter((p) => {
        if (purchasedIds.has(p.id)) return false;
        if (roleFilter !== 'All' && p.role !== roleFilter) return false;
        if (originFilter === 'IND' && isPlayerOverseas(p)) return false;
        if (originFilter === 'OS' && !isPlayerOverseas(p)) return false;
        if (q) {
          return (
            p.name.toLowerCase().includes(q) ||
            p.country.toLowerCase().includes(q) ||
            p.role.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.overallRating - a.overallRating);
  }, [room.players, purchasedIds, roleFilter, originFilter, query]);

  const mySquad = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [myTeam, room.purchases],
  );

  const recentPicks = useMemo(() => [...room.purchases].reverse().slice(0, 12), [room.purchases]);

  const snakePreview = useMemo(() => {
    if (!ds || ds.orderTeamIds.length === 0) return [];
    const n = ds.orderTeamIds.length;
    const out: { pickNo: number; round: number; teamId: string; isCurrent: boolean }[] = [];
    for (let offset = 0; offset < 6; offset++) {
      const pn = ds.pickNumber + offset;
      if (pn >= ds.totalPicks) break;
      const round = Math.floor(pn / n) + 1;
      const idxInRound = pn % n;
      const dir = round % 2 === 1 ? 1 : -1;
      const ordIdx = dir === 1 ? idxInRound : n - 1 - idxInRound;
      const tid = ds.orderTeamIds[ordIdx];
      if (tid) out.push({ pickNo: pn + 1, round, teamId: tid, isCurrent: offset === 0 });
    }
    return out;
  }, [ds]);

  async function handlePick(player: Player) {
    if (!myTeam || !isMyTurn || busyPlayerId) return;
    setError(null);
    setBusyPlayerId(player.id);
    try {
      const res = await api.makeDraftPick(room.code, myTeam.id, player.id);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyPlayerId(null);
    }
  }

  function handleCopyCode() {
    navigator.clipboard?.writeText(`${window.location.origin}/?room=${room.code}`).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  const formatLabel = AUCTION_FORMAT_PRESETS[limits.format]?.label ?? 'Draft';

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Exit draft"
            className="p-2 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleCopyCode}
            className="px-2.5 py-1.5 rounded-lg bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/50 font-mono-tabular text-xs flex items-center gap-1.5 shrink-0"
          >
            <span className="text-[#A1A1AA]">Room</span>
            <span className="font-bold text-[#D4AF37]">{room.code}</span>
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />}
          </button>
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#A1A1AA] font-mono-tabular truncate">
            <span className="px-2 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#E2C15A] font-semibold">
              Picking in Order
            </span>
            <span>
              {formatLabel} · Pick {Math.min((ds?.pickNumber ?? 0) + 1, ds?.totalPicks ?? 0)}/{ds?.totalPicks ?? 0} · No Bids / No RTMs
            </span>
          </div>
        </div>

        {isHost && (
          <div className="flex items-center gap-2 shrink-0">
            {room.auctionState.status === 'live' ? (
              <button
                type="button"
                onClick={() => api.pauseAuction(room.code).then((r) => onRoomUpdate(r.room))}
                className="h-9 px-3 rounded-lg bg-[#111114] hover:bg-[#1B1B20] border border-white/[0.08] text-xs font-semibold flex items-center gap-1.5"
              >
                <Pause className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => api.resumeAuction(room.code).then((r) => onRoomUpdate(r.room))}
                className="h-9 px-3 rounded-lg bg-[#F5F2EB] hover:bg-white text-xs font-bold text-[#09090B] flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Resume</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => api.openTradeWindow(room.code).then((r) => onRoomUpdate(r.room))}
              className="h-9 px-3 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/45 text-xs font-semibold text-[#E2C15A] flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Trade Window</span>
            </button>
          </div>
        )}
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-950/75 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Snake Draft Order Strip */}
        <section className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#FAFAFA]">
                {currentTeam ? (
                  <>
                    Round {ds?.currentRound ?? 1} ·{' '}
                    <span className="text-[#D4AF37]">{currentTeam.name}</span> on the clock
                    {isMyTurn ? ' (Your Turn!)' : ''}
                  </>
                ) : (
                  'Finalizing Draft...'
                )}
              </h1>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Snake draft order · * Active Player · <Bot className="w-3 h-3 inline -mt-0.5 mx-0.5" /> Bot / Auto-takeover
              </p>
            </div>

            {myTeam && myCounts && (
              <div className="flex items-center gap-3 rounded-xl bg-[#09090B] border border-white/[0.08] px-3.5 py-2 text-xs font-mono-tabular">
                <TeamCrest code={myTeam.code} color={myTeam.primaryColor} size={28} />
                <div>
                  <span className="text-[#A1A1AA]">Squad </span>
                  <span className="font-bold text-[#FAFAFA]">{myCounts.squadCount}/{limits.maxSquadSize}</span>
                </div>
                <div>
                  <span className="text-[#A1A1AA]">OS </span>
                  <span className="font-bold text-[#E2C15A]">{myCounts.overseasCount}/{limits.maxOverseas}</span>
                </div>
                <div>
                  <span className="text-[#A1A1AA]">IND </span>
                  <span className="font-bold text-emerald-400">{myCounts.indianCount}/{limits.maxIndian}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {snakePreview.map((slot) => {
              const t = room.teams.find((tm) => tm.id === slot.teamId);
              if (!t) return null;
              const isHumanActive = t.ownerType === 'human' && t.connected && !t.isBotTakeover;
              const isBotPlay = t.ownerType === 'bot' || Boolean(t.isBotTakeover);
              return (
                <div
                  key={`${slot.pickNo}-${slot.teamId}`}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border shrink-0 transition-colors ${
                    slot.isCurrent
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                      : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA]'
                  }`}
                >
                  <TeamCrest code={t.code} color={t.primaryColor} size={24} />
                  <div className="text-xs leading-tight">
                    <div className="font-semibold flex items-center gap-1">
                      <span>{t.code}</span>
                      {isHumanActive && <span className="text-[#D4AF37]" title="Active player">*</span>}
                      {isBotPlay && <Bot className="w-3 h-3 text-sky-400" />}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-zinc-500">Pick #{slot.pickNo}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Available Players Picker */}
          <section className="lg:col-span-8 rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search available players by name, role, or country..."
                  className="w-full h-10 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none pl-9 pr-3 text-xs text-[#FAFAFA]"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(['All', 'IND', 'OS'] as const).map((origin) => (
                  <button
                    key={origin}
                    type="button"
                    onClick={() => setOriginFilter(origin)}
                    className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold border whitespace-nowrap ${
                      originFilter === origin
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E2C15A]'
                        : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA]'
                    }`}
                  >
                    {origin}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ROLE_FILTERS.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    roleFilter === role
                      ? 'bg-[#F5F2EB] text-[#09090B] border-[#F5F2EB]'
                      : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 max-h-[580px] overflow-y-auto pr-1">
              {availablePlayers.slice(0, 80).map((pl) => {
                const isOS = isPlayerOverseas(pl);
                const img = getPlayerImageUrl(pl);
                const validity = myTeam
                  ? validateDraftPick({ team: myTeam, player: pl, settings: room.settings, purchases: room.purchases })
                  : { valid: false, reason: 'Spectator mode' };
                const canPick = isMyTurn && validity.valid;
                return (
                  <div
                    key={pl.id}
                    className="rounded-xl bg-[#09090B] border border-white/[0.08] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {img ? (
                        <img
                          src={img}
                          alt={pl.name}
                          className="w-11 h-11 rounded-lg object-cover object-top bg-[#17171D] shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-[#17171D] border border-white/[0.08] flex items-center justify-center text-xs font-bold text-[#D4AF37] shrink-0">
                          {pl.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#FAFAFA] truncate flex items-center gap-1.5">
                          <span className="truncate">{pl.name}</span>
                          {isOS && <OverseasFlightIcon size={12} />}
                        </div>
                        <div className="text-[11px] text-[#A1A1AA] truncate flex items-center gap-1.5">
                          <RoleIcon role={pl.role} size={14} />
                          <span>{pl.role}</span>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="truncate">{pl.country}</span>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-zinc-400">
                          OVR {pl.overallRating} · Bat {pl.battingRating} · Bowl {pl.bowlingRating}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canPick || busyPlayerId === pl.id}
                      title={!isMyTurn ? 'Wait for your turn' : validity.reason || 'Pick player'}
                      onClick={() => handlePick(pl)}
                      className="px-3 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:bg-zinc-800 disabled:text-zinc-500 text-[#09090B] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {busyPlayerId === pl.id ? '...' : 'Pick'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Sidebar: My Squad + Teams + Recent Picks */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5">
              <h2 className="font-display text-sm font-bold text-[#FAFAFA]">
                Franchises ({room.teams.length})
              </h2>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {room.teams.map((t) => {
                  const counts = getTeamRestrictionCounts(t.id, room.purchases);
                  const active = t.id === currentTeam?.id;
                  const isHumanActive = t.ownerType === 'human' && t.connected && !t.isBotTakeover;
                  const isBotPlay = t.ownerType === 'bot' || Boolean(t.isBotTakeover);
                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl px-3 py-2 border flex items-center justify-between text-xs ${
                        active ? 'bg-[#D4AF37]/12 border-[#D4AF37]' : 'bg-[#09090B] border-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamCrest code={t.code} color={t.primaryColor} size={24} />
                        <span className="font-semibold text-[#FAFAFA] truncate">{t.code}</span>
                        {isHumanActive && <span className="text-[#D4AF37] font-bold" title="Active player">*</span>}
                        {isBotPlay && <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#A1A1AA] shrink-0">
                        {counts.squadCount}/{limits.maxSquadSize} · {counts.overseasCount}/{limits.maxOverseas} OS
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {myTeam && (
              <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5">
                <h2 className="font-display text-sm font-bold text-[#FAFAFA]">
                  Your Squad ({mySquad.length}/{limits.maxSquadSize})
                </h2>
                {mySquad.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]">No players picked yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {mySquad.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs bg-[#09090B] border border-white/[0.06] rounded-lg px-2.5 py-2">
                        <span className="truncate font-medium flex items-center gap-1.5">
                          <span className="truncate">{p.player.name}</span>
                          {isPlayerOverseas(p.player) && <OverseasFlightIcon size={11} />}
                        </span>
                        <span className="text-[11px] text-[#A1A1AA] shrink-0 flex items-center gap-1">
                          <RoleIcon role={p.player.role} size={13} />
                          <span>{p.player.role}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5">
              <h2 className="font-display text-sm font-bold text-[#FAFAFA]">Recent Picks</h2>
              {recentPicks.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">Waiting for the first pick.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {recentPicks.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs py-1 border-b border-white/[0.06] last:border-0">
                      <span className="truncate">
                        <span className="font-bold text-[#D4AF37] mr-1.5">{p.teamCode}</span>
                        {p.player.name}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-zinc-500">{p.player.role}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
