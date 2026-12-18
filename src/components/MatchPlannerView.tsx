import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Award,
  Check,
  Crown,
  Download,
  FastForward,
  History,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuthUser,
  BattingAggressionMode,
  Player,
  SeasonFixture,
  TeamMatchPlan,
} from '../../shared/types';
import { formatLakhs, isPlayerOverseas } from '../game/rules';
import {
  analyzeMatchPlanAlerts,
  autoAssignBowlingOvers,
  autoBuildTeamMatchPlan,
  computeLiveSeasonPointsTable,
} from '../game/seasonSim';
import { api } from '../utils/apiClient';
import { TeamCrest } from './TeamCrest';

interface MatchPlannerViewProps {
  room: AuctionRoom;
  user: AuthUser;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
}

const AGGRESSION_MODES: { id: BattingAggressionMode; label: string }[] = [
  { id: 'steady', label: 'Steady' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'attack', label: 'Attack' },
];

const RETENTION_SLABS_CR = [18, 14, 11, 18, 14];

export function MatchPlannerView({
  room,
  user,
  onRoomUpdate,
  onLeaveRoom,
}: MatchPlannerViewProps) {
  const isHost = room.hostUserId === user.id;
  const season = room.seasonState;

  const myTeam = useMemo(
    () =>
      room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id) ??
      room.teams.find((t) => t.ownerType !== 'empty') ??
      room.teams[0],
    [room.teams, user.id],
  );

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of room.players) map.set(p.id, p);
    for (const pur of room.purchases) map.set(pur.playerId, pur.player);
    return map;
  }, [room.players, room.purchases]);

  const teamById = useMemo(() => new Map(room.teams.map((t) => [t.id, t])), [room.teams]);

  const serverPlan = useMemo<TeamMatchPlan>(() => {
    if (season && myTeam && season.plansByTeam[myTeam.id]) {
      return season.plansByTeam[myTeam.id];
    }
    return autoBuildTeamMatchPlan(myTeam.id, room.purchases);
  }, [season, myTeam, room.purchases]);

  const [draftPlan, setDraftPlan] = useState<TeamMatchPlan>(serverPlan);
  const [lastSavedPlan, setLastSavedPlan] = useState<TeamMatchPlan | null>(null);
  const [swapXiIndex, setSwapXiIndex] = useState<number | null>(null);
  const [resultsFilter, setResultsFilter] = useState<'mine' | 'all'>('mine');
  const [selectedScorecard, setSelectedScorecard] = useState<SeasonFixture | null>(null);
  const [showRetentionModal, setShowRetentionModal] = useState(false);
  const [retainedIds, setRetainedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    setDraftPlan(serverPlan);
    setSwapXiIndex(null);
  }, [serverPlan]);

  // Determine next upcoming fixture involving user (or next unplayed overall)
  const upcomingFixture = useMemo(() => {
    if (!season) return null;
    const myNext = season.fixtures.find(
      (f) => !f.played && (f.homeTeamId === myTeam.id || f.awayTeamId === myTeam.id),
    );
    if (myNext) return myNext;
    return season.fixtures.find((f) => !f.played) ?? null;
  }, [season, myTeam.id]);

  const opponentTeam = useMemo(() => {
    if (!upcomingFixture) return null;
    const oppId =
      upcomingFixture.homeTeamId === myTeam.id
        ? upcomingFixture.awayTeamId
        : upcomingFixture.homeTeamId;
    return teamById.get(oppId) ?? null;
  }, [upcomingFixture, myTeam.id, teamById]);

  const opponentPlan = useMemo(() => {
    if (!season || !opponentTeam) return undefined;
    return season.plansByTeam[opponentTeam.id];
  }, [season, opponentTeam]);

  const mySquadPlayers = useMemo(
    () =>
      room.purchases
        .filter((p) => p.teamId === myTeam.id)
        .map((p) => p.player)
        .sort((a, b) => b.overallRating - a.overallRating),
    [room.purchases, myTeam.id],
  );

  const xiPlayers = useMemo(
    () =>
      draftPlan.xiPlayerIds
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p)),
    [draftPlan.xiPlayerIds, playerMap],
  );

  const benchPlayers = useMemo(() => {
    const inXi = new Set(draftPlan.xiPlayerIds);
    return mySquadPlayers.filter((p) => !inXi.has(p.id));
  }, [mySquadPlayers, draftPlan.xiPlayerIds]);

  const oppXiPlayers = useMemo(
    () =>
      (opponentPlan?.xiPlayerIds ?? [])
        .map((id) => playerMap.get(id))
        .filter((p): p is Player => Boolean(p)),
    [opponentPlan, playerMap],
  );

  const alertAnalysis = useMemo(
    () =>
      analyzeMatchPlanAlerts({
        plan: draftPlan,
        playerMap,
        opponentPlan,
      }),
    [draftPlan, playerMap, opponentPlan],
  );

  const osCountInXi = useMemo(() => xiPlayers.filter(isPlayerOverseas).length, [xiPlayers]);

  const bowlerOverCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of draftPlan.bowlingOvers) {
      if (!id) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [draftPlan.bowlingOvers]);

  const hasOverLimitViolation = useMemo(
    () => Array.from(bowlerOverCounts.values()).some((c) => c > 4),
    [bowlerOverCounts],
  );

  const hasConsecutiveOverWarning = useMemo(() => {
    for (let i = 1; i < draftPlan.bowlingOvers.length; i++) {
      if (draftPlan.bowlingOvers[i] && draftPlan.bowlingOvers[i] === draftPlan.bowlingOvers[i - 1]) {
        return true;
      }
    }
    return false;
  }, [draftPlan.bowlingOvers]);

  const pointsTable = useMemo(() => {
    if (!season) return [];
    return computeLiveSeasonPointsTable(room.teams, season.fixtures, room.purchases);
  }, [room.teams, season, room.purchases]);

  const playoffFixtures = useMemo(
    () => (season?.fixtures ?? []).filter((f) => f.stage !== 'league'),
    [season],
  );

  const playedFixtures = useMemo(() => {
    if (!season) return [];
    const list = season.fixtures.filter((f) => f.played).reverse();
    if (resultsFilter === 'mine') {
      return list.filter(
        (f) =>
          f.stage !== 'league' || f.homeTeamId === myTeam.id || f.awayTeamId === myTeam.id,
      );
    }
    return list;
  }, [season, resultsFilter, myTeam.id]);

  // Season Awards when champion crowned
  const seasonLeaders = useMemo(() => {
    if (!season) return { orange: null, purple: null, mvp: null };
    const stats = Object.values(season.playerStats ?? {});
    const orange = [...stats].sort((a, b) => b.runs - a.runs)[0] ?? null;
    const purple = [...stats].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0] ?? null;
    const mvp =
      [...stats].sort(
        (a, b) => b.runs + b.wickets * 24 - (a.runs + a.wickets * 24),
      )[0] ?? null;
    return { orange, purple, mvp };
  }, [season]);

  if (!season) {
    return (
      <div className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
        <div className="rounded-2xl bg-[#111114] border border-zinc-800 p-6 max-w-md text-center space-y-3">
          <p className="font-display text-xl font-bold">Season Not Initialized</p>
          <p className="text-xs text-zinc-400">Return to Trade Window or Auction to launch the IPL Season.</p>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#09090B] text-xs font-semibold"
          >
            Back Home
          </button>
        </div>
      </div>
    );
  }

  function handleAutoBuildPlan() {
    const fresh = autoBuildTeamMatchPlan(myTeam.id, room.purchases);
    setDraftPlan(fresh);
    setSwapXiIndex(null);
  }

  function handleRestoreLastXi() {
    if (!lastSavedPlan) return;
    setDraftPlan(lastSavedPlan);
    setSwapXiIndex(null);
  }

  function moveXiSlot(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= draftPlan.xiPlayerIds.length) return;
    const next = [...draftPlan.xiPlayerIds];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    setDraftPlan({ ...draftPlan, xiPlayerIds: next });
  }

  function handleBenchSwap(benchPlayerId: string) {
    if (swapXiIndex === null) return;
    const removedId = draftPlan.xiPlayerIds[swapXiIndex];
    const nextXi = [...draftPlan.xiPlayerIds];
    nextXi[swapXiIndex] = benchPlayerId;

    // Replace any overs assigned to removedId with benchPlayerId or re-autofill safely
    const nextOvers = draftPlan.bowlingOvers.map((id) =>
      id === removedId ? benchPlayerId : id,
    );
    const nextXiPlayers = nextXi
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p));

    setDraftPlan({
      ...draftPlan,
      xiPlayerIds: nextXi,
      bowlingOvers:
        nextOvers.length === 20 ? nextOvers : autoAssignBowlingOvers(nextXiPlayers),
    });
    setSwapXiIndex(null);
  }

  function handleAutoFillOvers() {
    setDraftPlan({
      ...draftPlan,
      bowlingOvers: autoAssignBowlingOvers(xiPlayers),
    });
  }

  function handleOverChange(overIdx: number, bowlerId: string) {
    const next = [...draftPlan.bowlingOvers];
    while (next.length < 20) next.push(xiPlayers[0]?.id ?? '');
    next[overIdx] = bowlerId;
    setDraftPlan({ ...draftPlan, bowlingOvers: next });
  }

  async function handleConfirmAndSimulate() {
    setBusy(true);
    setErrorText(null);
    try {
      setLastSavedPlan(draftPlan);
      if (myTeam.ownerUserId === user.id) {
        const updated = await api.updateMatchPlan(room.code, myTeam.id, {
          ...draftPlan,
          confirmed: true,
        });
        onRoomUpdate(updated.room);
      }
      const simRes = await api.simulateSeasonStep(room.code, false);
      onRoomUpdate(simRes.room);
    } catch (err) {
      setErrorText((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateRestOfSeason() {
    setBusy(true);
    setErrorText(null);
    try {
      setLastSavedPlan(draftPlan);
      if (myTeam.ownerUserId === user.id) {
        await api.updateMatchPlan(room.code, myTeam.id, {
          ...draftPlan,
          confirmed: true,
        });
      }
      const simRes = await api.simulateSeasonStep(room.code, true);
      onRoomUpdate(simRes.room);
    } catch (err) {
      setErrorText((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleSaveRoomJson() {
    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the_bidding_room_${room.code}_season${season?.seasonNumber ?? 1}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openRetentionDialog() {
    const autoSuggested = mySquadPlayers.slice(0, 4).map((p) => p.id);
    setRetainedIds(autoSuggested);
    setShowRetentionModal(true);
  }

  function toggleRetain(playerId: string) {
    setRetainedIds((prev) => {
      if (prev.includes(playerId)) return prev.filter((id) => id !== playerId);
      if (prev.length >= 5) return prev;
      return [...prev, playerId];
    });
  }

  async function handleLaunchNextSeason() {
    setBusy(true);
    setErrorText(null);
    try {
      const res = await api.startNextSeason(room.code, retainedIds);
      setShowRetentionModal(false);
      onRoomUpdate(res.room);
    } catch (err) {
      setErrorText((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const championTeam = season.championTeamId ? teamById.get(season.championTeamId) : null;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Top Header */}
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
              <Trophy className="w-5 h-5 text-[#D4AF37]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
                Season {season.seasonNumber} · Match Planner
              </h1>
            </div>
            <p className="text-xs text-zinc-400">
              {myTeam.code} Command Desk · Lineups, Phase Aggression, 20-Over Schedule &amp; Live Table
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveRoomJson}
            className="px-3.5 py-2 rounded-lg bg-[#111114] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            Save Game
          </button>
          {!championTeam && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleSimulateRestOfSeason}
                className="px-3.5 py-2 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <FastForward className="w-3.5 h-3.5 text-[#D4AF37]" />
                Auto for the rest of the league
              </button>
              <button
                type="button"
                disabled={busy || !upcomingFixture}
                onClick={handleConfirmAndSimulate}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Confirm Team
              </button>
            </>
          )}
        </div>
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-5 space-y-5 flex-1">
        {errorText && (
          <div className="rounded-xl bg-rose-950/40 border border-rose-700/60 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{errorText}</span>
            <button type="button" onClick={() => setErrorText(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Champion Celebration Banner */}
        {championTeam && (
          <section className="rounded-2xl bg-[#111114] border border-[#D4AF37]/70 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <TeamCrest code={championTeam.code} color={championTeam.primaryColor} size={56} />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  IPL Season {season.seasonNumber} Champions
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50">
                  {championTeam.name}
                </h2>
                <div className="flex flex-wrap gap-3 mt-1 text-xs text-zinc-300 font-mono-tabular">
                  {seasonLeaders.orange && (
                    <span>
                      <strong className="text-amber-400">Orange Cap:</strong> {seasonLeaders.orange.playerName} ({seasonLeaders.orange.runs} runs)
                    </span>
                  )}
                  {seasonLeaders.purple && (
                    <span>
                      <strong className="text-purple-400">Purple Cap:</strong> {seasonLeaders.purple.playerName} ({seasonLeaders.purple.wickets} wkts)
                    </span>
                  )}
                  {seasonLeaders.mvp && (
                    <span>
                      <strong className="text-emerald-400">MVP:</strong> {seasonLeaders.mvp.playerName}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isHost && (
              <button
                type="button"
                onClick={openRetentionDialog}
                className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Start Next Season (Retain up to 5)
              </button>
            )}
          </section>
        )}

        {/* Next Match & Quick Plan Bar */}
        {upcomingFixture && !championTeam && (
          <section className="rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-2 shrink-0">
                <TeamCrest
                  code={teamById.get(upcomingFixture.homeTeamId)?.code ?? 'HM'}
                  color={teamById.get(upcomingFixture.homeTeamId)?.primaryColor ?? '#D4AF37'}
                  size={34}
                />
                <span className="text-xs font-bold text-zinc-500">v</span>
                <TeamCrest
                  code={teamById.get(upcomingFixture.awayTeamId)?.code ?? 'AW'}
                  color={teamById.get(upcomingFixture.awayTeamId)?.primaryColor ?? '#38BDF8'}
                  size={34}
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                  {upcomingFixture.label} · {teamById.get(upcomingFixture.homeTeamId)?.code} v{' '}
                  {teamById.get(upcomingFixture.awayTeamId)?.code}
                </p>
                <p className="text-xs text-zinc-400 truncate">
                  {upcomingFixture.venue} — {upcomingFixture.pitchNote}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoBuildPlan}
                className="px-3 py-1.5 rounded-lg bg-[#09090B] border border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                AUTO
              </button>
              <button
                type="button"
                disabled={!lastSavedPlan}
                onClick={handleRestoreLastXi}
                className="px-3 py-1.5 rounded-lg bg-[#09090B] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-300 flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5" />
                LAST XI
              </button>
              <span
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono-tabular font-semibold ${
                  osCountInXi > 4
                    ? 'bg-rose-950/50 border-rose-700 text-rose-300'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-300'
                }`}
              >
                OS {osCountInXi}/4
              </span>
            </div>
          </section>
        )}

        {/* Smart Alerts Strip */}
        {alertAnalysis.alerts.length > 0 && (
          <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {alertAnalysis.alerts.slice(0, 4).map((al, i) => (
              <div
                key={`${al.title}_${i}`}
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  al.severity === 'warn'
                    ? 'bg-amber-950/25 border-amber-700/50 text-amber-200'
                    : al.severity === 'good'
                      ? 'bg-emerald-950/25 border-emerald-700/50 text-emerald-200'
                      : 'bg-[#111114] border-zinc-800 text-zinc-300'
                }`}
              >
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{al.title}</span>
                </p>
                <p className="text-[11px] opacity-85 mt-0.5 line-clamp-2">{al.detail}</p>
              </div>
            ))}
          </section>
        )}

        {/* 3-Column Match Planner Grid */}
        <section className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Column 1: BATTING PLAN + SCOUTING OPPONENT */}
          <div className="lg:col-span-3 space-y-5">
            <div className="rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Batting Plan
              </h2>
              {(
                [
                  { key: 'pp', label: 'Powerplay (Overs 1–6)' },
                  { key: 'middle', label: 'Middle Overs (7–15)' },
                  { key: 'death', label: 'Death Overs (16–20)' },
                ] as const
              ).map((phase) => (
                <div key={phase.key} className="space-y-1.5">
                  <p className="text-xs font-medium text-zinc-300">{phase.label}</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {AGGRESSION_MODES.map((m) => {
                      const active = draftPlan.battingAggression[phase.key] === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setDraftPlan({
                              ...draftPlan,
                              battingAggression: {
                                ...draftPlan.battingAggression,
                                [phase.key]: m.id,
                              },
                            })
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                              : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Scouting Opponent
                </h2>
                {opponentTeam && (
                  <span className="text-xs font-bold text-[#D4AF37]">{opponentTeam.code}</span>
                )}
              </div>
              {oppXiPlayers.length === 0 ? (
                <p className="text-xs text-zinc-500">All league fixtures completed.</p>
              ) : (
                <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
                  {oppXiPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className="rounded-lg bg-[#09090B] border border-zinc-800/80 px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-semibold text-zinc-200 truncate">
                          {idx + 1}. {p.name}
                        </span>
                        <span className="font-mono-tabular text-[#E2C15A] shrink-0">
                          {p.overallRating}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-1">
                        <span className="text-[10px] text-zinc-500">{p.role}</span>
                        {p.vsSpinTag && (
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded border ${
                              p.vsSpinTag === 'Weak vs Spin'
                                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                            }`}
                          >
                            {p.vsSpinTag}
                          </span>
                        )}
                        {p.vsPaceTag && (
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded border ${
                              p.vsPaceTag === 'Weak vs Pace'
                                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                : 'bg-sky-500/10 border-sky-500/25 text-sky-300'
                            }`}
                          >
                            {p.vsPaceTag}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Column 2: YOUR XI AND BATTING ORDER + BENCH SWAP */}
          <div className="lg:col-span-5 rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Your XI &amp; Batting Order ({xiPlayers.length}/11)
              </h2>
              <span className="text-[11px] text-zinc-400">
                {swapXiIndex !== null ? 'Pick a Bench player below to swap' : 'Reorder or Swap'}
              </span>
            </div>

            <div className="space-y-1.5">
              {xiPlayers.map((p, idx) => {
                const penalty = alertAnalysis.positionPenalties[p.id];
                const isSelectedForSwap = swapXiIndex === idx;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                      isSelectedForSwap
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                        : 'bg-[#09090B] border-zinc-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-xs font-mono-tabular font-bold text-zinc-500">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {p.name}
                          </span>
                          {isPlayerOverseas(p) && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              OS
                            </span>
                          )}
                          {p.role === 'Wicketkeeper' && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-[#D4AF37]/15 text-[#E2C15A] border border-[#D4AF37]/30">
                              WK
                            </span>
                          )}
                          {penalty && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono-tabular">
                              {penalty}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-zinc-400 font-mono-tabular truncate">
                          {p.role} · {p.primaryBatPhase ?? 'Middle'} · BAT {p.battingRating} / BWL {p.bowlingRating}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveXiSlot(idx, -1)}
                        className="p-1 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === xiPlayers.length - 1}
                        onClick={() => moveXiSlot(idx, 1)}
                        className="p-1 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {benchPlayers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSwapXiIndex(isSelectedForSwap ? null : idx)}
                          className={`px-2 py-1 rounded text-[10px] font-semibold border whitespace-nowrap ${
                            isSelectedForSwap
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                              : 'bg-zinc-900 border-zinc-800 hover:border-zinc-600 text-zinc-300'
                          }`}
                        >
                          <ArrowLeftRight className="w-3 h-3 inline mr-0.5" />
                          Swap
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {benchPlayers.length > 0 && (
              <div className="pt-3 border-t border-zinc-800 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Bench &amp; Impact Subs ({benchPlayers.length})
                </p>
                <div className="grid sm:grid-cols-2 gap-1.5 max-h-[180px] overflow-y-auto pr-1">
                  {benchPlayers.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      disabled={swapXiIndex === null}
                      onClick={() => handleBenchSwap(bp.id)}
                      className={`text-left rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
                        swapXiIndex !== null
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37]/50 hover:bg-[#D4AF37]/20 text-zinc-100'
                          : 'bg-[#09090B] border-zinc-800/80 text-zinc-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold truncate">{bp.name}</span>
                        <span className="font-mono-tabular text-[#E2C15A]">{bp.overallRating}</span>
                      </div>
                      <span className="text-[10px] text-zinc-500">
                        {bp.role} {isPlayerOverseas(bp) ? '· OS' : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Column 3: BOWLING PLAN (20 Overs) */}
          <div className="lg:col-span-4 rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Bowling Plan (20 Overs)
              </h2>
              <button
                type="button"
                onClick={handleAutoFillOvers}
                className="px-2.5 py-1 rounded-lg bg-[#09090B] border border-zinc-700 hover:border-[#D4AF37] text-[11px] font-semibold text-zinc-200 flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3 text-[#D4AF37]" />
                AUTO-FILL
              </button>
            </div>

            {(hasOverLimitViolation || hasConsecutiveOverWarning) && (
              <div className="rounded-lg bg-amber-950/40 border border-amber-700/50 px-3 py-2 text-[11px] text-amber-200">
                {hasOverLimitViolation
                  ? 'Max 4 overs allowed per bowler in T20s. Click AUTO-FILL to rebalance.'
                  : 'Same bowler assigned consecutive overs.'}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 max-h-[480px] overflow-y-auto pr-1">
              {Array.from({ length: 20 }, (_, i) => {
                const overNum = i + 1;
                const phase = overNum <= 6 ? 'PP' : overNum >= 16 ? 'DEATH' : 'MID';
                const phaseBadge =
                  phase === 'PP'
                    ? 'text-sky-300 border-sky-500/30 bg-sky-500/10'
                    : phase === 'DEATH'
                      ? 'text-rose-300 border-rose-500/30 bg-rose-500/10'
                      : 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10';
                const currentBowlerId = draftPlan.bowlingOvers[i] ?? '';
                const count = bowlerOverCounts.get(currentBowlerId) ?? 0;

                return (
                  <div
                    key={overNum}
                    className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono-tabular font-bold text-zinc-400">
                        Ov {overNum}
                      </span>
                      <span className={`text-[9px] font-semibold px-1.5 py-0.2 rounded border ${phaseBadge}`}>
                        {phase}
                      </span>
                    </div>
                    <select
                      value={currentBowlerId}
                      onChange={(e) => handleOverChange(i, e.target.value)}
                      className={`w-full rounded bg-[#111114] border px-1.5 py-1 text-[11px] text-zinc-100 ${
                        count > 4 ? 'border-rose-600' : 'border-zinc-800'
                      }`}
                    >
                      {xiPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name.split(' ').slice(-1)[0]} ({bowlerOverCounts.get(p.id) ?? 0}/4)
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom Split: Live Points Table + Latest Results */}
        <section className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Points Table + Playoffs */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl bg-[#111114] border border-zinc-800/90 overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-zinc-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#D4AF37]" />
                  Live IPL Points Table
                </h2>
                <span className="text-[11px] text-zinc-500">Top 4 qualify for Playoffs</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#09090B] text-zinc-400 border-b border-zinc-800">
                    <tr>
                      <th className="py-2 px-3">Pos</th>
                      <th className="py-2 px-2">Team</th>
                      <th className="py-2 px-2 text-right">P</th>
                      <th className="py-2 px-2 text-right">W</th>
                      <th className="py-2 px-2 text-right">L</th>
                      <th className="py-2 px-2 text-right">Pts</th>
                      <th className="py-2 px-2 text-right">NRR</th>
                      <th className="py-2 px-3 text-right">Form</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {pointsTable.map((row) => (
                      <tr
                        key={row.teamId}
                        className={
                          row.teamId === myTeam.id
                            ? 'bg-[#D4AF37]/12'
                            : row.position <= 4
                              ? 'bg-emerald-950/[0.12]'
                              : ''
                        }
                      >
                        <td className="py-2 px-3 font-mono-tabular font-bold text-[#D4AF37]">
                          {row.position}
                        </td>
                        <td className="py-2 px-2 font-semibold text-zinc-100">
                          <div className="flex items-center gap-2">
                            <TeamCrest code={row.teamCode} color={row.primaryColor} size={20} />
                            <span>{row.teamCode}</span>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular text-zinc-400">
                          {row.played}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular text-zinc-200">
                          {row.won}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular text-zinc-400">
                          {row.lost}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-tabular font-bold text-zinc-50">
                          {row.points}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono-tabular ${
                            row.netRunRate >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {row.netRunRate >= 0 ? `+${row.netRunRate.toFixed(3)}` : row.netRunRate.toFixed(3)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            {(row.recentForm ?? []).map((res, idx) => (
                              <span
                                key={idx}
                                className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${
                                  res === 'W'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {res}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {playoffFixtures.length > 0 && (
              <div className="rounded-2xl bg-[#111114] border border-[#D4AF37]/40 p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                  IPL Playoffs Bracket
                </h3>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {playoffFixtures.map((pf) => {
                    const home = teamById.get(pf.homeTeamId);
                    const away = teamById.get(pf.awayTeamId);
                    const winner = pf.winnerTeamId ? teamById.get(pf.winnerTeamId) : null;
                    return (
                      <button
                        key={pf.id}
                        type="button"
                        disabled={!pf.played}
                        onClick={() => pf.played && setSelectedScorecard(pf)}
                        className="text-left rounded-xl bg-[#09090B] border border-zinc-800 hover:border-[#D4AF37]/60 p-3 space-y-1 disabled:opacity-80"
                      >
                        <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-[#D4AF37]">
                          <span>{pf.label}</span>
                          {winner && <span className="text-emerald-400">Winner: {winner.code}</span>}
                        </div>
                        <p className="text-xs font-bold text-zinc-100">
                          {home?.code} v {away?.code}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {pf.summary || `${pf.venue}`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Latest Match Results */}
          <div className="lg:col-span-5 rounded-2xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-zinc-100">
                Latest Results ({playedFixtures.length})
              </h2>
              <div className="flex items-center gap-1 rounded-lg bg-[#09090B] border border-zinc-800 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setResultsFilter('mine')}
                  className={`px-2 py-1 rounded ${
                    resultsFilter === 'mine' ? 'bg-[#D4AF37] text-[#09090B] font-semibold' : 'text-zinc-400'
                  }`}
                >
                  My + Playoffs
                </button>
                <button
                  type="button"
                  onClick={() => setResultsFilter('all')}
                  className={`px-2 py-1 rounded ${
                    resultsFilter === 'all' ? 'bg-[#D4AF37] text-[#09090B] font-semibold' : 'text-zinc-400'
                  }`}
                >
                  All
                </button>
              </div>
            </div>

            {playedFixtures.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                No matches played yet. Review your XI and click Confirm Team to play!
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {playedFixtures.map((fix) => {
                  const home = teamById.get(fix.homeTeamId);
                  const away = teamById.get(fix.awayTeamId);
                  return (
                    <button
                      key={fix.id}
                      type="button"
                      onClick={() => setSelectedScorecard(fix)}
                      className="w-full text-left rounded-xl bg-[#09090B] border border-zinc-800/90 hover:border-[#D4AF37]/60 p-3 space-y-1 transition-colors"
                    >
                      <div className="flex items-center justify-between text-[10px] text-zinc-500">
                        <span className="font-semibold text-[#D4AF37]">{fix.label}</span>
                        <span>Click for Scorecard</span>
                      </div>
                      <p className="text-xs font-bold text-zinc-100">
                        {home?.code} v {away?.code} — {fix.summary}
                      </p>
                      {fix.playerOfTheMatchName && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          POTM: {fix.playerOfTheMatchName}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Expandable Match Scorecard Modal */}
      {selectedScorecard && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-zinc-800 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase text-[#D4AF37]">
                  {selectedScorecard.label} · {selectedScorecard.venue}
                </p>
                <h3 className="font-display text-xl font-bold text-zinc-50 mt-0.5">
                  {selectedScorecard.summary}
                </h3>
                {selectedScorecard.playerOfTheMatchName && (
                  <p className="text-xs text-emerald-400 mt-1">
                    Player of the Match: {selectedScorecard.playerOfTheMatchName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedScorecard(null)}
                className="p-1.5 rounded-lg bg-[#09090B] border border-zinc-800 text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {[selectedScorecard.innings1, selectedScorecard.innings2].map(
                (inn, idx) =>
                  inn && (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#09090B] border border-zinc-800 p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                        <span className="font-display text-sm font-bold text-zinc-100">
                          {inn.battingTeamCode} Innings
                        </span>
                        <span className="font-mono-tabular text-sm font-bold text-[#D4AF37]">
                          {inn.runs}/{inn.wickets} ({inn.overs} ov)
                        </span>
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <div className="grid grid-cols-12 text-zinc-500 pb-1 border-b border-zinc-800/60">
                          <span className="col-span-6">Batter</span>
                          <span className="col-span-2 text-right">R</span>
                          <span className="col-span-2 text-right">B</span>
                          <span className="col-span-2 text-right">SR</span>
                        </div>
                        {inn.batters.map((b) => (
                          <div
                            key={b.playerId}
                            className="grid grid-cols-12 items-center py-0.5 text-zinc-200 font-mono-tabular"
                          >
                            <div className="col-span-6 pr-1 truncate font-sans">
                              <span className="font-medium">{b.playerName}</span>
                              <span className="block text-[9px] text-zinc-500 truncate">
                                {b.dismissal}
                              </span>
                            </div>
                            <span className="col-span-2 text-right font-bold">{b.runs}</span>
                            <span className="col-span-2 text-right text-zinc-400">{b.balls}</span>
                            <span className="col-span-2 text-right text-zinc-400">{b.strikeRate}</span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1 text-[11px] pt-2 border-t border-zinc-800">
                        <div className="grid grid-cols-12 text-zinc-500 pb-1 border-b border-zinc-800/60">
                          <span className="col-span-5">Bowler</span>
                          <span className="col-span-2 text-right">O</span>
                          <span className="col-span-2 text-right">R</span>
                          <span className="col-span-1 text-right">W</span>
                          <span className="col-span-2 text-right">Econ</span>
                        </div>
                        {inn.bowlers.map((bw) => (
                          <div
                            key={bw.playerId}
                            className="grid grid-cols-12 items-center py-0.5 text-zinc-200 font-mono-tabular"
                          >
                            <span className="col-span-5 truncate font-sans font-medium">
                              {bw.playerName}
                            </span>
                            <span className="col-span-2 text-right text-zinc-400">{bw.overs}</span>
                            <span className="col-span-2 text-right text-zinc-400">{bw.runs}</span>
                            <span className="col-span-1 text-right font-bold text-[#D4AF37]">
                              {bw.wickets}
                            </span>
                            <span className="col-span-2 text-right text-zinc-400">{bw.economy}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ),
              )}
            </div>
          </div>
        </div>
      )}

      {/* Next Season Retention & RTM Modal */}
      {showRetentionModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111114] border border-[#D4AF37]/50 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase text-[#D4AF37] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Season {season.seasonNumber + 1} Retentions &amp; RTM Cards
                </p>
                <h3 className="font-display text-xl font-bold text-zinc-50 mt-0.5">
                  Retain up to 5 Core Players ({retainedIds.length}/5 Selected)
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Retained slots earn ₹18 Cr / ₹14 Cr / ₹11 Cr slabs; unused slots convert into{' '}
                  <strong className="text-[#E2C15A]">{5 - retainedIds.length} RTM cards</strong>!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRetentionModal(false)}
                className="p-1.5 rounded-lg bg-[#09090B] border border-zinc-800 text-zinc-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-1">
              {mySquadPlayers.map((p) => {
                const idx = retainedIds.indexOf(p.id);
                const selected = idx >= 0;
                const slabCr = selected ? (p.basePriceLakhs <= 50 ? 4 : RETENTION_SLABS_CR[idx] ?? 11) : null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleRetain(p.id)}
                    className={`rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-zinc-50'
                        : 'bg-[#09090B] border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{p.name}</p>
                      <p className="text-[10px] text-zinc-400 font-mono-tabular">
                        {p.role} · OVR {p.overallRating} · Base {formatLakhs(p.basePriceLakhs)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {slabCr !== null && (
                        <span className="text-[10px] font-mono-tabular font-bold text-[#E2C15A]">
                          ₹{slabCr} Cr
                        </span>
                      )}
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          selected
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                            : 'border-zinc-700'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              <span className="text-xs text-zinc-400 font-mono-tabular">
                Projected RTM Cards: <strong className="text-[#D4AF37]">{5 - retainedIds.length}</strong> · Remaining Purse:{' '}
                <strong className="text-emerald-400">
                  {formatLakhs(
                    room.settings.startingPurseLakhs -
                      retainedIds.reduce((sum, id, i) => {
                        const pl = playerMap.get(id);
                        return sum + ((pl?.basePriceLakhs ?? 100) <= 50 ? 400 : (RETENTION_SLABS_CR[i] ?? 11) * 100);
                      }, 0),
                  )}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRetentionModal(false)}
                  className="px-3.5 py-2 rounded-lg bg-zinc-800 text-xs font-medium text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLaunchNextSeason}
                  className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Launch Season {season.seasonNumber + 1} Auction
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
