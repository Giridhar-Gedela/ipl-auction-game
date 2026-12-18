import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Check,
  Clock,
  Download,
  Play,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { AuctionRoom, AuthUser, PurchaseRecord, TradeProposal } from '../../shared/types';
import { computeTeamWeakness, formatLakhs, getPlayerFairValueLakhs, isPlayerOverseas } from '../game/rules';
import { api } from '../utils/apiClient';
import { TeamCrest } from './TeamCrest';

interface TradeWindowViewProps {
  room: AuctionRoom;
  user: AuthUser;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
}

export function TradeWindowView({
  room,
  user,
  onRoomUpdate,
  onLeaveRoom,
}: TradeWindowViewProps) {
  const isHost = room.hostUserId === user.id;
  const myTeam = useMemo(
    () => room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id) ?? null,
    [room.teams, user.id],
  );
  const partnerCandidates = useMemo(
    () => room.teams.filter((t) => t.ownerType !== 'empty' && t.id !== myTeam?.id),
    [room.teams, myTeam?.id],
  );

  const [targetTeamId, setTargetTeamId] = useState<string>(partnerCandidates[0]?.id ?? '');
  const [offerPlayerIds, setOfferPlayerIds] = useState<string[]>([]);
  const [requestPlayerIds, setRequestPlayerIds] = useState<string[]>([]);
  const [offerCashLakhs, setOfferCashLakhs] = useState<number>(0);
  const [requestCashLakhs, setRequestCashLakhs] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!partnerCandidates.some((t) => t.id === targetTeamId) && partnerCandidates[0]) {
      setTargetTeamId(partnerCandidates[0].id);
      setRequestPlayerIds([]);
    }
  }, [partnerCandidates, targetTeamId]);

  useEffect(() => {
    if (!room.auctionState.tradeDeadlineAt) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [room.auctionState.tradeDeadlineAt]);

  const targetTeam = useMemo(
    () => room.teams.find((t) => t.id === targetTeamId) ?? partnerCandidates[0] ?? null,
    [room.teams, targetTeamId, partnerCandidates],
  );

  const mySquad = useMemo(
    () =>
      myTeam
        ? room.purchases
            .filter((p) => p.teamId === myTeam.id)
            .sort((a, b) => b.player.overallRating - a.player.overallRating)
        : [],
    [room.purchases, myTeam],
  );

  const targetSquad = useMemo(
    () =>
      targetTeam
        ? room.purchases
            .filter((p) => p.teamId === targetTeam.id)
            .sort((a, b) => b.player.overallRating - a.player.overallRating)
        : [],
    [room.purchases, targetTeam],
  );

  const myWeakness = useMemo(
    () => (myTeam ? computeTeamWeakness(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );
  const targetWeakness = useMemo(
    () => (targetTeam ? computeTeamWeakness(targetTeam.id, room.purchases) : null),
    [targetTeam, room.purchases],
  );

  const tradeTimeLeftSec = room.auctionState.tradeDeadlineAt
    ? Math.max(0, Math.ceil((room.auctionState.tradeDeadlineAt - nowMs) / 1000))
    : null;
  const formattedCountdown =
    tradeTimeLeftSec !== null
      ? `${Math.floor(tradeTimeLeftSec / 60)}:${String(tradeTimeLeftSec % 60).padStart(2, '0')}`
      : null;

  const pendingIncoming = useMemo(
    () =>
      (room.trades ?? []).filter(
        (tr) => tr.status === 'pending' && myTeam && tr.toTeamId === myTeam.id,
      ),
    [room.trades, myTeam],
  );

  const offerFairSum = useMemo(
    () =>
      offerPlayerIds.reduce((sum, id) => {
        const pur = mySquad.find((p) => p.playerId === id);
        return sum + (pur ? getPlayerFairValueLakhs(pur.player) : 0);
      }, 0) + offerCashLakhs,
    [offerPlayerIds, mySquad, offerCashLakhs],
  );

  const requestFairSum = useMemo(
    () =>
      requestPlayerIds.reduce((sum, id) => {
        const pur = targetSquad.find((p) => p.playerId === id);
        return sum + (pur ? getPlayerFairValueLakhs(pur.player) : 0);
      }, 0) + requestCashLakhs,
    [requestPlayerIds, targetSquad, requestCashLakhs],
  );

  function toggleOffer(playerId: string) {
    setOfferPlayerIds((prev) =>
      prev.includes(playerId) ? prev.filter((x) => x !== playerId) : [...prev, playerId],
    );
  }

  function toggleRequest(playerId: string) {
    setRequestPlayerIds((prev) =>
      prev.includes(playerId) ? prev.filter((x) => x !== playerId) : [...prev, playerId],
    );
  }

  async function handleProposeTrade() {
    if (!myTeam || !targetTeam) return;
    if (offerPlayerIds.length === 0 && requestPlayerIds.length === 0) {
      setFeedback({ type: 'err', text: 'Select at least one player to offer or request.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.proposeTrade(room.code, {
        fromTeamId: myTeam.id,
        toTeamId: targetTeam.id,
        offerPlayerIds,
        requestPlayerIds,
        offerCashLakhs,
        requestCashLakhs,
      });
      onRoomUpdate(res.room);
      const latest = res.room.trades?.[0];
      if (latest?.status === 'accepted') {
        setFeedback({ type: 'ok', text: latest.reason || 'Trade accepted & completed!' });
        setOfferPlayerIds([]);
        setRequestPlayerIds([]);
        setOfferCashLakhs(0);
        setRequestCashLakhs(0);
      } else if (latest?.status === 'rejected') {
        setFeedback({ type: 'err', text: latest.reason || 'Trade offer declined.' });
      } else {
        setFeedback({ type: 'ok', text: `Trade proposal sent to ${targetTeam.code}.` });
        setOfferPlayerIds([]);
        setRequestPlayerIds([]);
        setOfferCashLakhs(0);
        setRequestCashLakhs(0);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondTrade(tradeId: string, accept: boolean) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.respondTrade(room.code, tradeId, accept);
      onRoomUpdate(res.room);
      setFeedback({
        type: accept ? 'ok' : 'err',
        text: accept ? 'Trade accepted and rosters updated.' : 'Trade declined.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleStartSeason() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.startSeason(room.code);
      onRoomUpdate(res.room);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function handleSaveRoomJson() {
    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the_bidding_room_${room.code}_trade.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const playerLookup = useMemo(() => {
    const map = new Map<string, PurchaseRecord>();
    for (const p of room.purchases) map.set(p.playerId, p);
    for (const pl of room.players) {
      if (!map.has(pl.id)) {
        map.set(pl.id, {
          id: pl.id,
          roomId: room.id,
          playerId: pl.id,
          player: pl,
          teamId: '',
          teamCode: '',
          teamName: '',
          priceLakhs: pl.basePriceLakhs,
          isBot: false,
          purchasedAt: 0,
        });
      }
    }
    return map;
  }, [room.purchases, room.players, room.id]);

  const teamLookup = useMemo(() => new Map(room.teams.map((t) => [t.id, t])), [room.teams]);

  function renderSquadPlayerRow(
    pur: PurchaseRecord,
    selected: boolean,
    onToggle: () => void,
    disabled: boolean,
  ) {
    const isOs = isPlayerOverseas(pur.player);
    return (
      <button
        key={pur.playerId}
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
          selected
            ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-zinc-50'
            : 'bg-[#09090B] border-zinc-800/80 hover:border-zinc-700 text-zinc-200'
        } disabled:opacity-50`}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <span
            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
              selected
                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                : 'border-zinc-700 bg-zinc-900'
            }`}
          >
            {selected && <Check className="w-3 h-3 stroke-[3]" />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold truncate">{pur.player.name}</span>
              {isOs && (
                <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                  OS
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400 font-mono-tabular truncate">
              {pur.player.role} · OVR {pur.player.overallRating} · Paid {formatLakhs(pur.priceLakhs)}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono-tabular text-[#E2C15A] shrink-0">
          Est {formatLakhs(getPlayerFairValueLakhs(pur.player))}
        </span>
      </button>
    );
  }

  function renderTradeRow(tr: TradeProposal) {
    const fromT = teamLookup.get(tr.fromTeamId);
    const toT = teamLookup.get(tr.toTeamId);
    const offeredNames = tr.offerPlayerIds
      .map((id) => playerLookup.get(id)?.player.name ?? 'Player')
      .join(', ');
    const requestedNames = tr.requestPlayerIds
      .map((id) => playerLookup.get(id)?.player.name ?? 'Player')
      .join(', ');

    const badgeCls =
      tr.status === 'accepted'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : tr.status === 'rejected'
          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          : 'bg-[#D4AF37]/15 text-[#E2C15A] border-[#D4AF37]/40';

    return (
      <div
        key={tr.id}
        className="rounded-xl bg-[#09090B] border border-zinc-800/90 p-3 flex flex-col gap-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <span>{fromT?.code ?? 'TM'}</span>
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>{toT?.code ?? 'TM'}</span>
          </div>
          <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${badgeCls}`}>
            {tr.status}
          </span>
        </div>
        <div className="text-[11px] text-zinc-300 space-y-0.5">
          <p>
            <span className="text-zinc-500">{fromT?.code} sends:</span>{' '}
            {offeredNames || 'Players: None'}
            {tr.offerCashLakhs > 0 ? ` + ${formatLakhs(tr.offerCashLakhs)}` : ''}
          </p>
          <p>
            <span className="text-zinc-500">{toT?.code} sends:</span>{' '}
            {requestedNames || 'Players: None'}
            {tr.requestCashLakhs > 0 ? ` + ${formatLakhs(tr.requestCashLakhs)}` : ''}
          </p>
        </div>
        {tr.reason && <p className="text-[11px] text-zinc-400 italic">{tr.reason}</p>}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800/80 bg-[#09090B]/95 px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 hover:border-zinc-700 text-zinc-300"
            title="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-[#D4AF37]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
                Post-Auction Trade Window
              </h1>
            </div>
            <p className="text-xs text-zinc-400">
              Room {room.code} · Swap players or cash to plug squad gaps before the IPL Season
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {formattedCountdown !== null && (
            <div className="px-3 py-1.5 rounded-lg bg-[#111114] border border-[#D4AF37]/40 text-xs font-mono-tabular font-semibold text-[#E2C15A] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {tradeTimeLeftSec === 0 ? 'Window Complete' : `Window ${formattedCountdown}`}
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveRoomJson}
            className="px-3.5 py-2 rounded-lg bg-[#111114] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            Save .json
          </button>
          {isHost ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartSeason}
              className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Start Match Planner / IPL Season
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-xs text-zinc-400">
              Waiting for Host to launch Season
            </span>
          )}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-5 space-y-5 flex-1">
        {feedback && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center justify-between gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                : 'bg-rose-950/40 border-rose-700/60 text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-zinc-400 hover:text-zinc-200">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Incoming Human-to-Human Offers */}
        {pendingIncoming.length > 0 && (
          <section className="rounded-2xl bg-[#111114] border border-[#D4AF37]/50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Incoming Trade Offers ({pendingIncoming.length})
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {pendingIncoming.map((tr) => {
                const fromT = teamLookup.get(tr.fromTeamId);
                return (
                  <div
                    key={tr.id}
                    className="rounded-xl bg-[#09090B] border border-zinc-800 p-3 space-y-2.5"
                  >
                    {renderTradeRow(tr)}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRespondTrade(tr.id, true)}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#09090B] text-xs font-semibold whitespace-nowrap"
                      >
                        Accept {fromT?.code} Offer
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRespondTrade(tr.id, false)}
                        className="flex-1 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium whitespace-nowrap"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Franchise Partner Selector Strip */}
        <section className="rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Select Trade Partner Franchise
            </h2>
            {myTeam && (
              <span className="text-xs text-zinc-300 font-mono-tabular">
                Your Purse: <strong className="text-[#D4AF37]">{formatLakhs(myTeam.purseLakhs)}</strong>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-9 gap-2">
            {partnerCandidates.map((t) => {
              const active = targetTeam?.id === t.id;
              const sqCount = room.purchases.filter((p) => p.teamId === t.id).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTargetTeamId(t.id);
                    setRequestPlayerIds([]);
                  }}
                  className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-zinc-50'
                      : 'bg-[#09090B] border-zinc-800 hover:border-zinc-700 text-zinc-300'
                  }`}
                >
                  <TeamCrest code={t.code} color={t.primaryColor} size={24} />
                  <div className="min-w-0 text-left">
                    <div className="text-xs font-bold flex items-center gap-1">
                      <span>{t.code}</span>
                      {t.ownerType === 'bot' || (t.ownerType === 'human' && !t.connected) ? (
                        <Bot className="w-3 h-3 text-zinc-500" />
                      ) : (
                        <User className="w-3 h-3 text-[#D4AF37]" />
                      )}
                    </div>
                    <p className="text-[10px] text-zinc-400 font-mono-tabular truncate">
                      {sqCount} ply · {formatLakhs(t.purseLakhs)}
                      {t.ownerType === 'human' && !t.connected ? ' · Offline' : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Dual Squad Builder + Summary Bar */}
        {!myTeam ? (
          <div className="rounded-2xl bg-[#111114] border border-zinc-800 p-6 text-center text-sm text-zinc-400">
            You do not own a franchise in this room. Only franchise owners can propose trades.
          </div>
        ) : (
          <section className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Your Squad */}
            <div className="lg:col-span-5 rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <TeamCrest code={myTeam.code} color={myTeam.primaryColor} size={32} />
                  <div>
                    <h3 className="font-display text-base font-bold text-zinc-100">
                      Offer from {myTeam.code} ({mySquad.length})
                    </h3>
                    <p className="text-[11px] text-zinc-400 truncate">
                      Needs: {myWeakness?.needsText ?? 'All slots'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-tabular font-semibold text-emerald-400">
                  {formatLakhs(myTeam.purseLakhs)}
                </span>
              </div>

              <div className="max-h-[340px] overflow-y-auto pr-1 space-y-2">
                {mySquad.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">No players in squad.</p>
                ) : (
                  mySquad.map((p) =>
                    renderSquadPlayerRow(
                      p,
                      offerPlayerIds.includes(p.playerId),
                      () => toggleOffer(p.playerId),
                      busy,
                    ),
                  )
                )}
              </div>

              <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-3">
                <label className="text-xs text-zinc-400">Add Cash Sweetener (Lakhs)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={myTeam.purseLakhs}
                    step={50}
                    value={offerCashLakhs}
                    onChange={(e) => setOfferCashLakhs(Math.max(0, Number(e.target.value) || 0))}
                    className="w-28 rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-xs font-mono-tabular text-zinc-100"
                  />
                  <span className="text-xs font-mono-tabular text-[#D4AF37] w-16 text-right">
                    {formatLakhs(offerCashLakhs)}
                  </span>
                </div>
              </div>
            </div>

            {/* Center Trade Deal Desk & History */}
            <div className="lg:col-span-2 flex flex-col gap-3">
              <div className="rounded-2xl bg-[#111114] border border-[#D4AF37]/40 p-4 space-y-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                  Deal Balance
                </p>
                <div className="space-y-1.5 text-xs font-mono-tabular">
                  <div className="rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-1.5">
                    <span className="text-[10px] text-zinc-500 block">You Send ({offerPlayerIds.length})</span>
                    <span className="text-zinc-100 font-bold">{formatLakhs(offerFairSum)}</span>
                  </div>
                  <ArrowLeftRight className="w-4 h-4 text-[#D4AF37] mx-auto" />
                  <div className="rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-1.5">
                    <span className="text-[10px] text-zinc-500 block">You Receive ({requestPlayerIds.length})</span>
                    <span className="text-emerald-300 font-bold">{formatLakhs(requestFairSum)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || !targetTeam || (offerPlayerIds.length === 0 && requestPlayerIds.length === 0)}
                  onClick={handleProposeTrade}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Propose Trade
                </button>
                <p className="text-[10px] text-zinc-500">
                  {targetTeam?.ownerType === 'bot'
                    ? 'AI GM evaluates squad gaps & fair value immediately.'
                    : targetTeam && !targetTeam.connected
                      ? 'Owner offline — AI GM evaluates offer immediately.'
                      : 'Human GM receives live offer in inbox.'}
                </p>
              </div>
            </div>

            {/* Partner Squad */}
            {targetTeam && (
              <div className="lg:col-span-5 rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    <TeamCrest code={targetTeam.code} color={targetTeam.primaryColor} size={32} />
                    <div>
                      <h3 className="font-display text-base font-bold text-zinc-100">
                        Request from {targetTeam.code} ({targetSquad.length})
                      </h3>
                      <p className="text-[11px] text-zinc-400 truncate">
                        Needs: {targetWeakness?.needsText ?? 'All slots'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-zinc-300">
                    {formatLakhs(targetTeam.purseLakhs)}
                  </span>
                </div>

                <div className="max-h-[340px] overflow-y-auto pr-1 space-y-2">
                  {targetSquad.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-6 text-center">No players in squad.</p>
                  ) : (
                    targetSquad.map((p) =>
                      renderSquadPlayerRow(
                        p,
                        requestPlayerIds.includes(p.playerId),
                        () => toggleRequest(p.playerId),
                        busy,
                      ),
                    )
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-3">
                  <label className="text-xs text-zinc-400">Request Cash (Lakhs)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={targetTeam.purseLakhs}
                      step={50}
                      value={requestCashLakhs}
                      onChange={(e) => setRequestCashLakhs(Math.max(0, Number(e.target.value) || 0))}
                      className="w-28 rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-xs font-mono-tabular text-zinc-100"
                    />
                    <span className="text-xs font-mono-tabular text-[#D4AF37] w-16 text-right">
                      {formatLakhs(requestCashLakhs)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Trade Ledger */}
        <section className="rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
          <h2 className="font-display text-base font-semibold text-zinc-100">
            Trade Activity Log ({room.trades?.length ?? 0})
          </h2>
          {!room.trades || room.trades.length === 0 ? (
            <p className="text-xs text-zinc-500">No trades proposed yet.</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {room.trades.map(renderTradeRow)}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
