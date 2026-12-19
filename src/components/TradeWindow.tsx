import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Check,
  Trophy,
  X,
} from 'lucide-react';
import type { AuctionRoom, AuthUser } from '../../shared/types';
import {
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

export function TradeWindow({ room, user, onRoomUpdate, onLeaveRoom }: TradeWindowProps) {
  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const limits = getFormatLimits(room.settings);

  const otherTeams = useMemo(
    () => room.teams.filter((t) => t.id !== myTeam?.id),
    [room.teams, myTeam?.id],
  );

  const [partnerTeamId, setPartnerTeamId] = useState<string>(otherTeams[0]?.id ?? '');
  const [offerPlayerId, setOfferPlayerId] = useState<string>('');
  const [requestPlayerId, setRequestPlayerId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const myPlayers = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [myTeam, room.purchases],
  );

  const partnerTeam = room.teams.find((t) => t.id === partnerTeamId) ?? otherTeams[0] ?? null;
  const partnerPlayers = useMemo(
    () => (partnerTeam ? room.purchases.filter((p) => p.teamId === partnerTeam.id) : []),
    [partnerTeam, room.purchases],
  );

  const selectedOffer = myPlayers.find((p) => p.playerId === offerPlayerId) ?? null;
  const selectedRequest = partnerPlayers.find((p) => p.playerId === requestPlayerId) ?? null;

  const swapCheck =
    myTeam && partnerTeam && selectedOffer && selectedRequest
      ? validateTradeSwap({
          fromTeamId: myTeam.id,
          toTeamId: partnerTeam.id,
          offerPlayer: selectedOffer.player,
          requestPlayer: selectedRequest.player,
          settings: room.settings,
          purchases: room.purchases,
        })
      : null;

  const trades = room.trades ?? [];
  const pendingTrades = trades.filter((t) => t.status === 'pending');
  const resolvedTrades = trades.filter((t) => t.status !== 'pending');

  async function handlePropose() {
    if (!partnerTeam || !selectedOffer || !selectedRequest || busy) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.proposeTrade(room.code, {
        toTeamId: partnerTeam.id,
        offerPlayerId: selectedOffer.playerId,
        requestPlayerId: selectedRequest.playerId,
      });
      onRoomUpdate(res.room);
      setOfferPlayerId('');
      setRequestPlayerId('');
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

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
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
              Post-Auction Trade Window
            </h1>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              Exchange 1-for-1 players while keeping OS ({limits.maxOverseas}) &amp; IND ({limits.maxIndian}) caps
            </p>
          </div>
        </div>

        {isHost && (
          <button
            type="button"
            disabled={busy}
            onClick={handleFinalizeResults}
            className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trophy className="w-4 h-4" />
            Finalize &amp; Results
          </button>
        )}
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

        {/* Left: Propose Trade */}
        <section className="lg:col-span-7 rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
            <h2 className="font-display text-base font-bold">Propose a 1-for-1 Swap</h2>
            {myTeam && (
              <span className="text-xs font-mono-tabular text-[#D4AF37]">{myTeam.code}</span>
            )}
          </div>

          {!myTeam ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">
              Spectator mode — you do not control a franchise in this room.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <label htmlFor="trade-partner" className="block text-xs text-[#A1A1AA] mb-1.5">
                  Select Trade Partner
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {otherTeams.map((t) => {
                    const selected = partnerTeam?.id === t.id;
                    const isHumanActive = t.ownerType === 'human' && t.connected && !t.isBotTakeover;
                    const isBotPlay = t.ownerType === 'bot' || Boolean(t.isBotTakeover);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setPartnerTeamId(t.id);
                          setRequestPlayerId('');
                        }}
                        className={`p-2 rounded-xl border text-xs flex flex-col items-center gap-1 transition-colors ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                            : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:border-white/20'
                        }`}
                      >
                        <TeamCrest code={t.code} color={t.primaryColor} size={26} />
                        <span className="font-semibold flex items-center gap-0.5">
                          {t.code}
                          {isHumanActive && <span className="text-[#D4AF37]" title="Active player">*</span>}
                          {isBotPlay && <Bot className="w-3 h-3 text-sky-400" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-300">You Give ({myTeam.code})</div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {myPlayers.length === 0 ? (
                      <p className="text-xs text-[#A1A1AA]">No players in your squad.</p>
                    ) : (
                      myPlayers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setOfferPlayerId(p.playerId)}
                          className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                            offerPlayerId === p.playerId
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
                      ))
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-zinc-300">
                    You Receive ({partnerTeam?.code ?? 'Partner'})
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                    {partnerPlayers.length === 0 ? (
                      <p className="text-xs text-[#A1A1AA]">No players in partner squad.</p>
                    ) : (
                      partnerPlayers.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setRequestPlayerId(p.playerId)}
                          className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                            requestPlayerId === p.playerId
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
                      ))
                    )}
                  </div>
                </div>
              </div>

              {swapCheck && !swapCheck.valid && (
                <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/35 rounded-lg px-3 py-2">
                  {swapCheck.reason}
                </p>
              )}

              <button
                type="button"
                disabled={!selectedOffer || !selectedRequest || !swapCheck?.valid || busy}
                onClick={handlePropose}
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
                Send Trade Proposal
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
                  const offerP = getPlayerById(tr.offerPlayerId);
                  const reqP = getPlayerById(tr.requestPlayerId);
                  const isIncoming = myTeam?.id === tr.toTeamId;
                  const isOutgoing = myTeam?.id === tr.fromTeamId;
                  return (
                    <div key={tr.id} className="rounded-xl bg-[#09090B] border border-[#D4AF37]/35 p-3 space-y-2 text-xs">
                      <div className="font-semibold">
                        <span className="text-[#D4AF37]">{fromT?.code}</span> offers {offerP?.name} ⇄{' '}
                        <span className="text-emerald-400">{toT?.code}</span>’s {reqP?.name}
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
                  const offerP = getPlayerById(tr.offerPlayerId);
                  const reqP = getPlayerById(tr.requestPlayerId);
                  return (
                    <div key={tr.id} className="rounded-lg bg-[#09090B] border border-white/[0.06] px-3 py-2 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {fromT?.code} ({offerP?.name}) ⇄ {toT?.code} ({reqP?.name})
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
            <h2 className="font-display text-sm font-bold">Squad Limits</h2>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
              {room.teams.map((t) => {
                const counts = getTeamRestrictionCounts(t.id, room.purchases);
                const isHumanActive = t.ownerType === 'human' && t.connected && !t.isBotTakeover;
                const isBotPlay = t.ownerType === 'bot' || Boolean(t.isBotTakeover);
                return (
                  <div key={t.id} className="flex items-center justify-between bg-[#09090B] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                    <span className="flex items-center gap-1.5 font-semibold">
                      {t.code}
                      {isHumanActive && <span className="text-[#D4AF37]">*</span>}
                      {isBotPlay && <Bot className="w-3 h-3 text-sky-400" />}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                      {counts.squadCount}/{limits.maxSquadSize} · OS {counts.overseasCount}/{limits.maxOverseas} · IND {counts.indianCount}/{limits.maxIndian}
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
