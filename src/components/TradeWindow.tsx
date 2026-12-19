import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Trophy,
  X,
} from 'lucide-react';
import type { AuctionRoom, AuthUser, TradeProposal } from '../../shared/types';
import {
  formatLakhs,
  getAcceptedTradePartners,
  getFormatLimits,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  validateTradeSwap,
} from '../game/rules';
import { api } from '../utils/apiClient';
import { OverseasFlightIcon, RoleIcon } from './RoleIcon';
import { TeamCrest } from './TeamCrest';

interface TradeWindowProps {
  room: AuctionRoom;
  user: AuthUser;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TradeWindow({ room, user, onRoomUpdate, onLeaveRoom }: TradeWindowProps) {
  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const limits = getFormatLimits(room.settings);
  const isAuctionMode = limits.playMode === 'auction';

  const otherTeams = useMemo(
    () => room.teams.filter((t) => t.id !== myTeam?.id),
    [room.teams, myTeam?.id],
  );

  const [partnerTeamId, setPartnerTeamId] = useState<string>(otherTeams[0]?.id ?? '');
  const [offerPlayerIds, setOfferPlayerIds] = useState<string[]>([]);
  const [requestPlayerIds, setRequestPlayerIds] = useState<string[]>([]);
  const [offerCashLakhs, setOfferCashLakhs] = useState<number>(0);
  const [requestCashLakhs, setRequestCashLakhs] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const deadlineAt = room.auctionState.tradeWindowDeadlineAt ?? null;
  const remainingMs = deadlineAt ? Math.max(0, deadlineAt - nowMs) : null;

  const trades = room.trades ?? [];
  const pendingTrades = trades.filter((t) => t.status === 'pending');
  const resolvedTrades = trades.filter((t) => t.status !== 'pending');

  const myPartners = useMemo(
    () => (myTeam ? getAcceptedTradePartners(myTeam.id, trades) : new Set<string>()),
    [myTeam, trades],
  );

  const myPlayers = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [myTeam, room.purchases],
  );

  const partnerTeam = room.teams.find((t) => t.id === partnerTeamId) ?? otherTeams[0] ?? null;
  const partnerPlayers = useMemo(
    () => (partnerTeam ? room.purchases.filter((p) => p.teamId === partnerTeam.id) : []),
    [partnerTeam, room.purchases],
  );

  const selectedOffers = myPlayers.filter((p) => offerPlayerIds.includes(p.playerId));
  const selectedRequests = partnerPlayers.filter((p) => requestPlayerIds.includes(p.playerId));

  const togglePlayerId = (list: string[], id: string, max = 2): string[] => {
    if (list.includes(id)) return list.filter((x) => x !== id);
    if (list.length >= max) return [...list.slice(1), id];
    return [...list, id];
  };

  const swapCheck =
    myTeam && partnerTeam && selectedOffers.length > 0 && selectedRequests.length > 0
      ? validateTradeSwap({
          fromTeamId: myTeam.id,
          toTeamId: partnerTeam.id,
          offerPlayers: selectedOffers.map((p) => p.player),
          requestPlayers: selectedRequests.map((p) => p.player),
          offerCashLakhs: isAuctionMode ? offerCashLakhs : 0,
          requestCashLakhs: isAuctionMode ? requestCashLakhs : 0,
          fromTeamPurseLakhs: myTeam.purseLakhs,
          toTeamPurseLakhs: partnerTeam.purseLakhs,
          existingTrades: trades,
          settings: room.settings,
          purchases: room.purchases,
        })
      : null;

  async function handlePropose() {
    if (!partnerTeam || selectedOffers.length === 0 || selectedRequests.length === 0 || busy) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.proposeTrade(room.code, {
        toTeamId: partnerTeam.id,
        offerPlayerIds,
        requestPlayerIds,
        offerCashLakhs: isAuctionMode ? offerCashLakhs : 0,
        requestCashLakhs: isAuctionMode ? requestCashLakhs : 0,
      });
      onRoomUpdate(res.room);
      setOfferPlayerIds([]);
      setRequestPlayerIds([]);
      setOfferCashLakhs(0);
      setRequestCashLakhs(0);
      setNotice(res.room.auctionState.lastEventMessage ?? 'Trade proposal sent.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRespond(tradeId: string, action: 'accept' | 'reject' | 'cancel') {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.respondToTrade(room.code, tradeId, action);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeResults() {
    setError(null);
    setBusy(true);
    try {
      const res = await api.closeTradeWindow(room.code);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const getPlayerById = (playerId: string) =>
    room.players.find((p) => p.id === playerId) ??
    room.purchases.find((p) => p.playerId === playerId)?.player ??
    null;

  const describeTradeSide = (tr: TradeProposal, side: 'offer' | 'request') => {
    const ids =
      side === 'offer'
        ? tr.offerPlayerIds?.length
          ? tr.offerPlayerIds
          : [tr.offerPlayerId]
        : tr.requestPlayerIds?.length
          ? tr.requestPlayerIds
          : [tr.requestPlayerId];
    const names = ids.map((id) => getPlayerById(id)?.name ?? 'Player').join(' + ');
    const cash = side === 'offer' ? (tr.offerCashLakhs ?? 0) : (tr.requestCashLakhs ?? 0);
    return cash > 0 ? `${names} + ${formatLakhs(cash)}` : names;
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Leave room"
            className="p-2 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2 truncate">
              <ArrowLeftRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
              Pre-Season Trade Window
            </h1>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              Max 2 partner teams · 1-1, 1-2 or 2-1 swaps{isAuctionMode ? ' · Leftover purse cash allowed' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {remainingMs !== null && (
            <div
              className={`px-3 py-1.5 rounded-lg border font-mono-tabular text-xs font-bold flex items-center gap-1.5 ${
                remainingMs <= 30_000
                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                  : 'bg-[#111114] border-white/[0.12] text-[#E2C15A]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatCountdown(remainingMs)}
            </div>
          )}

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleFinalizeResults}
              className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Trophy className="w-4 h-4" />
              Start Season &amp; Results
            </button>
          )}
        </div>
      </header>

      <main className="max-w-[1360px] w-full mx-auto px-3 sm:px-6 py-5 grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-12 space-y-2">
          {error && (
            <div className="rounded-xl bg-rose-950/75 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          {notice && !error && (
            <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200">
              {notice}
            </div>
          )}
        </div>

        {/* Left: Propose Multi-Player + Cash Trade */}
        <section className="lg:col-span-7 rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <h2 className="font-display text-base font-bold">Propose a Trade</h2>
            {myTeam && (
              <div className="flex items-center gap-3 text-xs font-mono-tabular">
                <span className="text-zinc-400">
                  Partners: <span className="text-[#E2C15A] font-bold">{myPartners.size}/2</span>
                </span>
                {isAuctionMode && (
                  <span className="text-emerald-400 font-bold">
                    Purse {formatLakhs(myTeam.purseLakhs)}
                  </span>
                )}
              </div>
            )}
          </div>

          {!myTeam ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">
              Spectator mode — you do not control a franchise in this room.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-[#A1A1AA] mb-1.5">
                  <span>Select Trade Partner</span>
                  {myPartners.size >= 2 && (
                    <span className="text-[11px] text-amber-400">
                      Partner limit reached (2/2) — only existing partners unlocked
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {otherTeams.map((t) => {
                    const selected = partnerTeam?.id === t.id;
                    const partnerCount = getAcceptedTradePartners(t.id, trades).size;
                    const lockedOut =
                      (myPartners.size >= 2 && !myPartners.has(t.id)) ||
                      (partnerCount >= 2 && !myPartners.has(t.id));
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={lockedOut}
                        onClick={() => {
                          setPartnerTeamId(t.id);
                          setRequestPlayerIds([]);
                          setRequestCashLakhs(0);
                        }}
                        className={`p-2 rounded-xl border text-xs flex flex-col items-center gap-1 transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                            : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:border-white/20'
                        }`}
                      >
                        <TeamCrest code={t.code} color={t.primaryColor} size={26} />
                        <span className="font-semibold">{t.code}</span>
                        {isAuctionMode && (
                          <span className="text-[10px] font-mono-tabular text-zinc-500">
                            {formatLakhs(t.purseLakhs)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>You Give ({myTeam.code})</span>
                    <span className="font-mono-tabular text-[11px] text-[#E2C15A]">
                      {offerPlayerIds.length}/2 selected
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {myPlayers.length === 0 ? (
                      <p className="text-xs text-[#A1A1AA]">No players in your squad.</p>
                    ) : (
                      myPlayers.map((p) => {
                        const checked = offerPlayerIds.includes(p.playerId);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setOfferPlayerIds((prev) => togglePlayerId(prev, p.playerId, 2))
                            }
                            className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                              checked
                                ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                                : 'bg-[#09090B] border-white/[0.08] text-zinc-300 hover:border-white/20'
                            }`}
                          >
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              <span className="truncate">{p.player.name}</span>
                              {isPlayerOverseas(p.player) && <OverseasFlightIcon size={11} />}
                            </div>
                            <div className="text-[11px] text-[#A1A1AA] font-mono-tabular flex items-center gap-1.5 mt-0.5">
                              <RoleIcon role={p.player.role} size={13} />
                              <span>{p.player.role}</span>
                              <span aria-hidden="true">·</span>
                              <span>OVR {p.player.overallRating}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {isAuctionMode && (
                    <div className="pt-1">
                      <label htmlFor="offer-cash" className="block text-[11px] text-zinc-400 mb-1">
                        Add Cash from Purse (max {formatLakhs(myTeam.purseLakhs)})
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="offer-cash"
                          type="number"
                          min={0}
                          max={myTeam.purseLakhs}
                          step={50}
                          value={offerCashLakhs}
                          onChange={(e) =>
                            setOfferCashLakhs(Math.max(0, Math.min(myTeam.purseLakhs, Number(e.target.value) || 0)))
                          }
                          className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-2.5 py-1.5 text-xs font-mono-tabular text-zinc-100"
                        />
                        <span className="text-[11px] font-mono-tabular text-[#E2C15A] shrink-0">
                          {formatLakhs(offerCashLakhs)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>You Receive ({partnerTeam?.code ?? 'Partner'})</span>
                    <span className="font-mono-tabular text-[11px] text-emerald-400">
                      {requestPlayerIds.length}/2 selected
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {partnerPlayers.length === 0 ? (
                      <p className="text-xs text-[#A1A1AA]">No players in partner squad.</p>
                    ) : (
                      partnerPlayers.map((p) => {
                        const checked = requestPlayerIds.includes(p.playerId);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setRequestPlayerIds((prev) => togglePlayerId(prev, p.playerId, 2))
                            }
                            className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                              checked
                                ? 'bg-emerald-950/60 border-emerald-500/60 text-[#FAFAFA]'
                                : 'bg-[#09090B] border-white/[0.08] text-zinc-300 hover:border-white/20'
                            }`}
                          >
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              <span className="truncate">{p.player.name}</span>
                              {isPlayerOverseas(p.player) && <OverseasFlightIcon size={11} />}
                            </div>
                            <div className="text-[11px] text-[#A1A1AA] font-mono-tabular flex items-center gap-1.5 mt-0.5">
                              <RoleIcon role={p.player.role} size={13} />
                              <span>{p.player.role}</span>
                              <span aria-hidden="true">·</span>
                              <span>OVR {p.player.overallRating}</span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {isAuctionMode && partnerTeam && (
                    <div className="pt-1">
                      <label htmlFor="req-cash" className="block text-[11px] text-zinc-400 mb-1">
                        Request Cash (max {formatLakhs(partnerTeam.purseLakhs)})
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="req-cash"
                          type="number"
                          min={0}
                          max={partnerTeam.purseLakhs}
                          step={50}
                          value={requestCashLakhs}
                          onChange={(e) =>
                            setRequestCashLakhs(
                              Math.max(0, Math.min(partnerTeam.purseLakhs, Number(e.target.value) || 0)),
                            )
                          }
                          className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-emerald-500 focus:outline-none px-2.5 py-1.5 text-xs font-mono-tabular text-zinc-100"
                        />
                        <span className="text-[11px] font-mono-tabular text-emerald-400 shrink-0">
                          {formatLakhs(requestCashLakhs)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {swapCheck && !swapCheck.valid && (
                <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/35 rounded-lg px-3 py-2">
                  {swapCheck.reason}
                </p>
              )}

              <button
                type="button"
                disabled={
                  selectedOffers.length === 0 ||
                  selectedRequests.length === 0 ||
                  !swapCheck?.valid ||
                  busy
                }
                onClick={handlePropose}
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
                Send Trade Proposal ({selectedOffers.length || 0}-for-{selectedRequests.length || 0})
              </button>
            </div>
          )}
        </section>

        {/* Right: Active Offers, History, Franchise Caps */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-3">
            <h2 className="font-display text-sm font-bold">
              Pending Trade Offers ({pendingTrades.length})
            </h2>
            {pendingTrades.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">No pending offers right now.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingTrades.map((tr) => {
                  const fromT = room.teams.find((t) => t.id === tr.fromTeamId);
                  const toT = room.teams.find((t) => t.id === tr.toTeamId);
                  const isIncoming = myTeam?.id === tr.toTeamId;
                  const isOutgoing = myTeam?.id === tr.fromTeamId;
                  return (
                    <div key={tr.id} className="rounded-xl bg-[#09090B] border border-[#D4AF37]/35 p-3 space-y-2 text-xs">
                      <div className="font-semibold leading-relaxed">
                        <span className="text-[#D4AF37]">{fromT?.code}</span> offers{' '}
                        {describeTradeSide(tr, 'offer')} ⇄{' '}
                        <span className="text-emerald-400">{toT?.code}</span>’s{' '}
                        {describeTradeSide(tr, 'request')}
                      </div>
                      <div className="flex items-center gap-2">
                        {isIncoming && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRespond(tr.id, 'accept')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 font-semibold flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRespond(tr.id, 'reject')}
                              className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-200 font-semibold flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {isOutgoing && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRespond(tr.id, 'cancel')}
                            className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5">
            <h2 className="font-display text-sm font-bold">
              Trade History ({resolvedTrades.length})
            </h2>
            {resolvedTrades.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">No completed trades yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 text-xs">
                {resolvedTrades.map((tr) => {
                  const fromT = room.teams.find((t) => t.id === tr.fromTeamId);
                  const toT = room.teams.find((t) => t.id === tr.toTeamId);
                  return (
                    <div key={tr.id} className="rounded-lg bg-[#09090B] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {fromT?.code} ({describeTradeSide(tr, 'offer')}) ⇄ {toT?.code} ({describeTradeSide(tr, 'request')})
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase shrink-0 ${
                          tr.status === 'accepted'
                            ? 'text-emerald-400'
                            : tr.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-zinc-500'
                        }`}
                      >
                        {tr.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2">
            <h2 className="font-display text-sm font-bold">Franchise Limits</h2>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
              {room.teams.map((t) => {
                const counts = getTeamRestrictionCounts(t.id, room.purchases);
                const partnersUsed = getAcceptedTradePartners(t.id, trades).size;
                return (
                  <div key={t.id} className="flex items-center justify-between bg-[#09090B] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold">{t.code}</span>
                    <span className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                      {counts.squadCount}/{limits.maxSquadSize} · OS {counts.overseasCount}/{limits.maxOverseas} · {partnersUsed}/2 trades
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
