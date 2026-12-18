import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Flag,
  Gavel,
  List,
  Maximize2,
  MessageSquare,
  MessageSquareOff,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuthUser,
  LocalAudioPreferences,
  PlayerRole,
  PurchaseRecord,
  RoomTeam,
} from '../../shared/types';
import {
  computeTeamStrength,
  computeTeamWeakness,
  formatLakhs,
  getBidIncrementRules,
  getPlayerFanPulse,
  getPlayerFanPulseLabel,
  getPlayerFantasyPoints,
  getTeamRestrictionCounts,
  getTradeReadiness,
  isPlayerOverseas,
} from '../game/rules';
import { api } from '../utils/apiClient';
import {
  getCommentaryBoothConfig,
  normalizeIntensity,
  normalizeLanguage,
  SPEAKER_META,
} from '../game/commentaryEngine';
import { preloadActiveSetImages } from '../utils/playerImages';
import { soundEngine, type SoundCueType } from '../utils/soundEngine';
import {
  CricketRoleIcon,
  getCountryFlag,
  PlayerSilhouettePortrait,
  TeamCrest,
  TeamJerseyEmptyAvatar,
} from './TeamCrest';

interface AuctionArenaProps {
  room: AuctionRoom;
  serverClockOffsetMs: number;
  user: AuthUser;
  audioPrefs: LocalAudioPreferences;
  latestSoundCue: { cue: string; seq: number } | null;
  latestFxTier: { tier: '15cr' | '20cr' | '25cr'; seq: number } | null;
  onToggleMute: () => void;
  onToggleCommentary: () => void;
  onOpenSettings: () => void;
  onOpenDatabase: () => void;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
}

type RightPanelTab = 'feed' | 'teams' | 'weakness' | 'my_squad';

interface PlayingXiSlotDef {
  key: string;
  num: number;
  label: string;
  group: 'Openers' | 'Middle & Keeper' | 'All-Rounders' | 'Bowlers';
  preferredRoles: PlayerRole[];
}

const PLAYING_XI_SLOTS: PlayingXiSlotDef[] = [
  { key: 'opener_1', num: 1, label: 'Opener 1', group: 'Openers', preferredRoles: ['Batter', 'Wicketkeeper'] },
  { key: 'opener_2', num: 2, label: 'Opener 2', group: 'Openers', preferredRoles: ['Batter', 'All-Rounder', 'Wicketkeeper'] },
  { key: 'no_3', num: 3, label: 'No. 3 Anchor', group: 'Middle & Keeper', preferredRoles: ['Batter', 'Wicketkeeper'] },
  { key: 'mid_4', num: 4, label: 'Middle Order', group: 'Middle & Keeper', preferredRoles: ['Batter', 'All-Rounder'] },
  { key: 'wk_5', num: 5, label: 'Wicketkeeper', group: 'Middle & Keeper', preferredRoles: ['Wicketkeeper'] },
  { key: 'fin_6', num: 6, label: 'Finisher', group: 'All-Rounders', preferredRoles: ['Batter', 'All-Rounder'] },
  { key: 'ar_7', num: 7, label: 'All-Rounder', group: 'All-Rounders', preferredRoles: ['All-Rounder'] },
  { key: 'pace_8', num: 8, label: 'Fast Bowler 1', group: 'Bowlers', preferredRoles: ['Bowler', 'All-Rounder'] },
  { key: 'pace_9', num: 9, label: 'Fast Bowler 2', group: 'Bowlers', preferredRoles: ['Bowler'] },
  { key: 'spin_10', num: 10, label: 'Spinner', group: 'Bowlers', preferredRoles: ['Bowler', 'All-Rounder'] },
  { key: 'death_11', num: 11, label: 'Death Bowler', group: 'Bowlers', preferredRoles: ['Bowler'] },
];

function formatShortStep(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    const txt = Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '');
    return `+${txt} Cr`;
  }
  return `+${lakhs} L`;
}

function AnimatedCircularGauge({
  value,
  max,
  displayValue,
  displayUnit,
  label,
  sublabel,
  strokeColor,
  valueClassName,
}: {
  value: number;
  max: number;
  displayValue: string;
  displayUnit: string;
  label: string;
  sublabel: string;
  strokeColor: string;
  valueClassName?: string;
}) {
  const pct = Math.min(1, Math.max(0, max > 0 ? value / max : 0));
  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  return (
    <div className="rounded-xl bg-[#09090B] border border-zinc-800/90 px-3 py-2.5 flex items-center gap-3">
      <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 64 64" className="w-14 h-14 -rotate-90" aria-hidden="true">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="#27272A"
            strokeWidth="5"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out animate-ring-breathe"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className={`font-mono-tabular text-sm font-extrabold ${valueClassName ?? 'text-zinc-100'}`}>
            {displayValue}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-1">
          <span className="text-xs font-bold text-zinc-100 truncate">{label}</span>
          <span className="font-mono-tabular text-[10px] text-zinc-500 shrink-0">{displayUnit}</span>
        </div>
        <p className="text-[11px] text-zinc-400 truncate mt-0.5 font-mono-tabular">{sublabel}</p>
      </div>
    </div>
  );
}

function StageTopProgressBar({
  status,
  deadlineAt,
  remainingMsWhenPaused,
  timerSeconds,
  serverClockOffsetMs,
}: {
  status: string;
  deadlineAt: number;
  remainingMsWhenPaused: number | null;
  timerSeconds: number;
  serverClockOffsetMs: number;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + serverClockOffsetMs);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + serverClockOffsetMs);
    }, 200);
    return () => clearInterval(id);
  }, [serverClockOffsetMs]);

  const timeLeftMs =
    status === 'paused'
      ? remainingMsWhenPaused ?? 0
      : Math.max(0, deadlineAt - nowMs);
  const totalMs = Math.max(1, timerSeconds * 1000);
  const pctLeft = Math.min(100, Math.max(0, (timeLeftMs / totalMs) * 100));

  return (
    <div className="h-1.5 w-full bg-zinc-800/90 overflow-hidden">
      <div
        className={`h-full transition-all duration-150 ${
          timeLeftMs <= 5000 ? 'bg-rose-500' : 'bg-[#D4AF37]'
        }`}
        style={{ width: `${pctLeft}%` }}
      />
    </div>
  );
}

function StageTimerSquare({
  status,
  deadlineAt,
  remainingMsWhenPaused,
  serverClockOffsetMs,
}: {
  status: string;
  deadlineAt: number;
  remainingMsWhenPaused: number | null;
  serverClockOffsetMs: number;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + serverClockOffsetMs);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + serverClockOffsetMs);
    }, 200);
    return () => clearInterval(id);
  }, [serverClockOffsetMs]);

  const timeLeftMs =
    status === 'paused'
      ? remainingMsWhenPaused ?? 0
      : Math.max(0, deadlineAt - nowMs);
  const secondsInt = Math.max(0, Math.ceil(timeLeftMs / 1000));
  const isCritical = status !== 'paused' && timeLeftMs <= 5000;

  return (
    <div
      aria-live="polite"
      className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-colors ${
        status === 'paused'
          ? 'bg-zinc-900 border-zinc-700 text-zinc-400'
          : isCritical
            ? 'bg-rose-950/60 border-rose-500/75 text-rose-300'
            : 'bg-[#1a1506] border-[#D4AF37]/60 text-[#E2C15A]'
      }`}
    >
      <span className="font-mono-tabular text-xl font-extrabold leading-none">
        {status === 'paused' ? '—' : secondsInt}
      </span>
      <span className="text-[9px] font-bold uppercase tracking-wider opacity-75 mt-1">
        {status === 'paused' ? 'PAUSED' : 'SEC'}
      </span>
    </div>
  );
}

export function AuctionArena({
  room,
  serverClockOffsetMs,
  user,
  audioPrefs,
  latestSoundCue,
  latestFxTier,
  onToggleMute,
  onToggleCommentary,
  onOpenSettings,
  onOpenDatabase,
  onRoomUpdate,
  onLeaveRoom,
}: AuctionArenaProps) {
  const [busyBid, setBusyBid] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inspectedTeamId, setInspectedTeamId] = useState<string | null>(null);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightPanelTab>('feed');
  const [mobileView, setMobileView] = useState<'stage' | 'panel'>('stage');
  const [shakeMode, setShakeMode] = useState<'none' | 'mild' | 'heavy'>('none');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [autoBidDrafts, setAutoBidDrafts] = useState<Record<string, number>>({});
  const [draftSearch, setDraftSearch] = useState('');
  const [draftRoleFilter, setDraftRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [targetSearch, setTargetSearch] = useState('');
  const [targetRoleFilter, setTargetRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [showMarkedTargetsOnly, setShowMarkedTargetsOnly] = useState(false);
  const [weaknessTeamId, setWeaknessTeamId] = useState<string | null>(null);
  const [activeSlotPickerKey, setActiveSlotPickerKey] = useState<string | null>(null);
  const [xiSlotsByTeam, setXiSlotsByTeam] = useState<Record<string, Record<string, string>>>(() => {
    try {
      const raw = localStorage.getItem(`bidding_room_xi_${room.code}`);
      return raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
    } catch {
      return {};
    }
  });
  const [recentUnsoldLog, setRecentUnsoldLog] = useState<
    Array<{ id: string; playerId: string; playerName: string; ts: number }>
  >([]);
  const [busyRtm, setBusyRtm] = useState(false);

  const lastCelebratedSeq = useRef<number>(0);
  const lastSpokenCommentId = useRef<string | null>(null);
  const recordedUnsoldSeqRef = useRef<Set<number>>(new Set());
  const showCommentary = audioPrefs.showCommentary !== false;

  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const state = room.auctionState;
  const player = state.currentPlayer;
  const showPlayerStats = room.settings.showPlayerStatsDuringBidding !== false;
  const enableWeaknessAssist = room.settings.enableWeaknessAssist !== false;
  const enableAutoBid = room.settings.enableAutoBid !== false;
  const isDraftMode = room.settings.pickMode === 'draft';
  const isRtmPending = state.phase === 'rtm_pending' && Boolean(state.rtmState);
  const maxOs = room.settings.maxOverseas ?? 8;
  const myTargetIds = useMemo(
    () => new Set(room.targetPlayerIdsByUser?.[user.id] ?? []),
    [room.targetPlayerIdsByUser, user.id],
  );
  const tradeReadiness = useMemo(() => getTradeReadiness(room), [room]);

  useEffect(() => {
    if (!enableWeaknessAssist && rightTab === 'weakness') {
      setRightTab('feed');
    }
  }, [enableWeaknessAssist, rightTab]);

  useEffect(() => {
    try {
      localStorage.setItem(`bidding_room_xi_${room.code}`, JSON.stringify(xiSlotsByTeam));
    } catch {
      // Ignore storage quota errors
    }
  }, [room.code, xiSlotsByTeam]);

  useEffect(() => {
    if (state.phase === 'unsold' && player && !recordedUnsoldSeqRef.current.has(state.sequenceId)) {
      recordedUnsoldSeqRef.current.add(state.sequenceId);
      setRecentUnsoldLog((prev) => [
        {
          id: `unsold-seq-${state.sequenceId}`,
          playerId: player.id,
          playerName: player.name,
          ts: Date.now(),
        },
        ...prev.filter((u) => u.playerId !== player.id),
      ]);
    }
  }, [state.phase, state.sequenceId, player]);

  useEffect(() => {
    if (state.unsoldPlayerIds.length === 0) return;
    const purchasedIds = new Set(room.purchases.map((p) => p.playerId));
    setRecentUnsoldLog((prev) => {
      const existingIds = new Set(prev.map((x) => x.playerId));
      const additions: Array<{ id: string; playerId: string; playerName: string; ts: number }> = [];
      for (const pid of state.unsoldPlayerIds) {
        if (purchasedIds.has(pid) || existingIds.has(pid)) continue;
        const found = room.players.find((pl) => pl.id === pid);
        if (found) {
          additions.push({
            id: `unsold-init-${pid}`,
            playerId: pid,
            playerName: found.name,
            ts: 1,
          });
        }
      }
      if (additions.length === 0) return prev;
      return [...prev, ...additions];
    });
  }, [state.unsoldPlayerIds, room.purchases, room.players]);

  useEffect(() => {
    if (room.players.length > 0) {
      preloadActiveSetImages(room.players, state.currentPlayerIndex);
    }
  }, [room.players, state.currentPlayerIndex]);

  useEffect(() => {
    if (!latestSoundCue || !room.settings.soundEffectsEnabled) return;
    soundEngine.playCue(latestSoundCue.cue as SoundCueType, audioPrefs);
  }, [latestSoundCue, room.settings.soundEffectsEnabled, audioPrefs]);

  useEffect(() => {
    if (!latestFxTier || audioPrefs.reducedMotion) return;
    setShakeMode(latestFxTier.tier === '15cr' ? 'mild' : 'heavy');
    const timer = setTimeout(() => setShakeMode('none'), 550);
    return () => clearTimeout(timer);
  }, [latestFxTier, audioPrefs.reducedMotion]);

  useEffect(() => {
    if (
      state.phase === 'sold' &&
      state.sequenceId !== lastCelebratedSeq.current &&
      !audioPrefs.reducedMotion
    ) {
      lastCelebratedSeq.current = state.sequenceId;
      confetti({
        particleCount: state.currentBidLakhs >= 2000 ? 60 : 35,
        spread: 60,
        origin: { y: 0.6 },
        disableForReducedMotion: true,
      });
    }
  }, [state.phase, state.sequenceId, state.currentBidLakhs, audioPrefs.reducedMotion]);

  useEffect(() => {
    if (!showCommentary) {
      soundEngine.stopCommentarySpeech();
      return;
    }
    const topLine = room.commentary[0];
    if (!topLine || topLine.id === lastSpokenCommentId.current) return;
    lastSpokenCommentId.current = topLine.id;

    const lang = normalizeLanguage(room.settings.commentaryLanguage);
    soundEngine.speakCommentary(
      topLine.id,
      topLine.text,
      topLine.speaker,
      topLine.eventType,
      lang,
      audioPrefs,
    );

    const isGuestLine =
      Boolean(topLine.isGuest) || Boolean(SPEAKER_META[topLine.speaker]?.isGuest);
    if (isGuestLine && room.settings.soundEffectsEnabled) {
      soundEngine.playCue('guest_entry', audioPrefs);
    }
  }, [
    room.commentary,
    room.settings.commentaryLanguage,
    room.settings.soundEffectsEnabled,
    audioPrefs,
    showCommentary,
  ]);

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const hasCurrentBid = state.highestBidderTeamId !== null && state.currentBidLakhs > 0;
  const openBaseLakhs = player
    ? state.isRecallRound
      ? Math.max(15, Math.round(player.basePriceLakhs / 2))
      : player.basePriceLakhs
    : 0;

  const stepRules = useMemo(() => {
    if (!player) {
      return {
        minStep: 20,
        quickSteps: [20],
        allowedSteps: [20],
      };
    }
    return getBidIncrementRules(
      player.basePriceLakhs,
      hasCurrentBid ? state.currentBidLakhs : openBaseLakhs,
      Boolean(state.isRecallRound),
    );
  }, [player, hasCurrentBid, state.currentBidLakhs, openBaseLakhs, state.isRecallRound]);

  const minNextBid = player
    ? hasCurrentBid
      ? state.currentBidLakhs + stepRules.minStep
      : openBaseLakhs
    : 0;

  const isAuctionActiveStatus = state.status === 'live' || state.status === 'recall';

  async function submitBid(amountLakhs: number) {
    if (!myTeam || !player || busyBid) return;
    setBusyBid(true);
    try {
      const res = await api.placeBid(room.code, myTeam.id, amountLakhs);
      onRoomUpdate(res.room);
    } catch {
      soundEngine.playCue('scratch', audioPrefs);
    } finally {
      setBusyBid(false);
    }
  }

  async function handlePass() {
    if (!myTeam) return;
    try {
      const res = await api.passPlayer(room.code);
      onRoomUpdate(res.room);
    } catch {
      soundEngine.playCue('scratch', audioPrefs);
    }
  }

  async function submitRtm(
    action: 'match' | 'decline' | 'counter',
    counterBidLakhs?: number,
  ) {
    if (busyRtm || !isRtmPending) return;
    setBusyRtm(true);
    try {
      const res = await api.respondRtm(room.code, action, counterBidLakhs);
      onRoomUpdate(res.room);
    } catch {
      soundEngine.playCue('scratch', audioPrefs);
    } finally {
      setBusyRtm(false);
    }
  }

  // Hotkeys: B or Space = Raise Paddle using stepped rule, P = Pass, M = Mute
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'm') {
        onToggleMute();
      } else if (
        (e.key.toLowerCase() === 'b' || e.code === 'Space') &&
        myTeam &&
        player &&
        isAuctionActiveStatus &&
        !isDraftMode &&
        !isRtmPending
      ) {
        if (e.code === 'Space') e.preventDefault();
        submitBid(minNextBid);
      } else if (
        e.key.toLowerCase() === 'p' &&
        myTeam &&
        isAuctionActiveStatus &&
        !isDraftMode &&
        !isRtmPending
      ) {
        handlePass();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function toggleFullScreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function handleSaveJson() {
    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bidding_room_${room.code}_lot${state.currentPlayerIndex + 1}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyRoomCode() {
    const shareUrl = `${window.location.origin}/?room=${room.code}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  const myCounts = useMemo(
    () => (myTeam ? getTeamRestrictionCounts(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );

  const activeWeaknessTeam =
    room.teams.find((t) => t.id === (weaknessTeamId ?? myTeam?.id ?? room.teams[0]?.id)) ??
    room.teams[0];
  const weaknessReport = useMemo(
    () => (activeWeaknessTeam ? computeTeamWeakness(activeWeaknessTeam.id, room.purchases) : null),
    [activeWeaknessTeam, room.purchases],
  );

  // Alphabetically sorted pool of unsold/unclaimed players so draw order stays completely hidden
  const alphabeticalTargetsPool = useMemo(() => {
    const purchasedIds = new Set(room.purchases.map((p) => p.playerId));
    const q = targetSearch.trim().toLowerCase();
    return [...room.players]
      .filter((p) => {
        if (purchasedIds.has(p.id)) return false;
        if (showMarkedTargetsOnly && !myTargetIds.has(p.id)) return false;
        if (targetRoleFilter !== 'ALL' && p.role !== targetRoleFilter) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [room.players, room.purchases, targetSearch, targetRoleFilter, showMarkedTargetsOnly, myTargetIds]);

  function handleToggleTarget(playerId: string) {
    api
      .toggleTargetPlayer(room.code, playerId)
      .then((r) => onRoomUpdate(r.room))
      .catch(() => soundEngine.playCue('scratch', audioPrefs));
  }

  const mySquadPurchases = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [myTeam, room.purchases],
  );

  const unsoldRecallPlayers = useMemo(() => {
    const purchasedIds = new Set(room.purchases.map((p) => p.playerId));
    const unsoldSet = new Set(state.unsoldPlayerIds);
    return room.players
      .filter((p) => unsoldSet.has(p.id) && !purchasedIds.has(p.id))
      .sort((a, b) => b.overallRating - a.overallRating);
  }, [room.players, room.purchases, state.unsoldPlayerIds]);

  const currentDraftTeam = useMemo(() => {
    const order = state.draftOrderTeamIds;
    const pick = state.draftPickNumber ?? 0;
    if (!order || order.length === 0) return null;
    const n = order.length;
    const round = Math.floor(pick / n);
    const offset = pick % n;
    const idx = round % 2 === 0 ? offset : n - 1 - offset;
    return room.teams.find((t) => t.id === order[idx]) ?? null;
  }, [state.draftOrderTeamIds, state.draftPickNumber, room.teams]);

  const availableDraftPlayers = useMemo(() => {
    const taken = new Set(room.purchases.map((p) => p.playerId));
    const q = draftSearch.trim().toLowerCase();
    return room.players
      .filter((p) => {
        if (taken.has(p.id)) return false;
        if (draftRoleFilter !== 'ALL' && p.role !== draftRoleFilter) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 60);
  }, [room.players, room.purchases, draftSearch, draftRoleFilter]);

  const inspectedTeam: RoomTeam | null = useMemo(
    () => room.teams.find((t) => t.id === inspectedTeamId) ?? null,
    [room.teams, inspectedTeamId],
  );

  const inspectedStrength = useMemo(
    () => (inspectedTeam ? computeTeamStrength(inspectedTeam, room.purchases) : null),
    [inspectedTeam, room.purchases],
  );

  const highValueTier =
    state.currentBidLakhs >= 2500
      ? 'superstar'
      : state.currentBidLakhs >= 2000
        ? 'critical'
        : state.currentBidLakhs >= 1500
          ? 'high'
          : 'normal';

  const containerShakeClass =
    shakeMode === 'heavy'
      ? 'animate-shake-heavy'
      : shakeMode === 'mild'
        ? 'animate-shake-mild'
        : '';

  const stageBorderGlow =
    highValueTier === 'superstar'
      ? 'border-[#D4AF37] shadow-[0_0_32px_rgba(212,175,55,0.2)]'
      : highValueTier === 'critical'
        ? 'border-rose-500/80 shadow-[0_0_24px_rgba(244,63,94,0.18)]'
        : highValueTier === 'high'
          ? 'border-[#D4AF37]/70'
          : 'border-zinc-800/90';

  const bidButtonsDisabled =
    busyBid ||
    !isAuctionActiveStatus ||
    isRtmPending ||
    state.phase === 'sold' ||
    state.phase === 'unsold' ||
    !player ||
    !myTeam ||
    state.highestBidderTeamId === myTeam.id;

  return (
    <div className={`min-h-screen bg-[#09090B] text-zinc-100 flex flex-col ${containerShakeClass}`}>
      {/* TOP BROADCAST HUD */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-[#09090B]/95 backdrop-blur-md px-2.5 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Exit arena"
            className="p-1.5 sm:p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="hidden xl:inline font-display text-sm font-extrabold tracking-[-0.03em] text-[#FAFAFA] whitespace-nowrap">
                THE BIDDING ROOM
              </span>
              <button
                type="button"
                onClick={copyRoomCode}
                title="Copy invite link"
                className="px-2 py-0.5 rounded bg-[#111114] border border-zinc-800 font-mono-tabular text-[11px] font-semibold text-[#D4AF37] flex items-center gap-1 shrink-0"
              >
                {room.code}
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                  state.status === 'paused'
                    ? 'bg-zinc-800 text-zinc-300'
                    : state.status === 'recall'
                      ? 'bg-amber-500/20 text-[#E2C15A] border border-[#D4AF37]/40'
                      : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                {state.status === 'paused' ? 'PAUSED' : state.status === 'recall' ? 'RECALL' : 'LIVE'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 font-mono-tabular whitespace-nowrap">
              {isDraftMode
                ? `Pick #${(state.draftPickNumber ?? 0) + 1} · Signed ${room.purchases.length}`
                : `Lot ${Math.min(state.currentPlayerIndex + 1, room.players.length)} of ${room.players.length} · ${room.purchases.length} sold`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {isHost && !isDraftMode && (
            <>
              {isAuctionActiveStatus ? (
                <button
                  type="button"
                  onClick={() => api.pauseAuction(room.code).then((r) => onRoomUpdate(r.room))}
                  aria-label="Pause auction"
                  title="Pause auction"
                  className="group w-9 h-9 rounded-lg bg-[#111114] border border-zinc-800 hover:border-[#D4AF37]/70 hover:bg-[#1a160c] text-zinc-200 hover:text-[#E2C15A] flex items-center justify-center shrink-0 transition-all duration-200 hover:scale-110 active:scale-95 hover:shadow-[0_0_14px_rgba(212,175,55,0.22)]"
                >
                  <Pause className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => api.resumeAuction(room.code).then((r) => onRoomUpdate(r.room))}
                  aria-label="Resume auction"
                  title="Resume auction"
                  className="group w-9 h-9 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] flex items-center justify-center shrink-0 transition-all duration-200 hover:scale-110 active:scale-95 shadow-[0_0_12px_rgba(212,175,55,0.3)] hover:shadow-[0_0_20px_rgba(212,175,55,0.5)]"
                >
                  <Play className="w-4 h-4 fill-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => api.finishAuction(room.code).then((r) => onRoomUpdate(r.room))}
                aria-label="End auction"
                title="End auction"
                className="group w-9 h-9 rounded-lg bg-rose-950/60 hover:bg-rose-600 border border-rose-700/60 hover:border-rose-400 text-rose-200 hover:text-white flex items-center justify-center shrink-0 transition-all duration-200 hover:scale-110 active:scale-95 hover:shadow-[0_0_16px_rgba(244,63,94,0.35)]"
              >
                <Square className="w-3.5 h-3.5 fill-current transition-transform duration-200 group-hover:rotate-6" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleSaveJson}
            aria-label="Save game JSON"
            title="Save Game (.json)"
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-300 hover:text-zinc-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="hidden xl:inline">SAVE GAME</span>
          </button>

          <button
            type="button"
            onClick={onOpenDatabase}
            aria-label="Open player database"
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 shrink-0"
          >
            <Database className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={audioPrefs.muteAll ? 'Unmute sounds' : 'Mute sounds'}
            className="p-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-300 hover:text-zinc-100 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            {audioPrefs.muteAll ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="hidden xl:inline">{audioPrefs.muteAll ? 'SOUND: OFF' : 'SOUND: ON'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullScreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden sm:flex p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile View Switch */}
      <div className="lg:hidden grid grid-cols-2 border-b border-zinc-800 bg-[#09090B] text-xs font-bold">
        <button
          type="button"
          onClick={() => setMobileView('stage')}
          className={`py-2.5 ${
            mobileView === 'stage' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-zinc-400'
          }`}
        >
          AUCTION HALL
        </button>
        <button
          type="button"
          onClick={() => setMobileView('panel')}
          className={`py-2.5 ${
            mobileView === 'panel' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-zinc-400'
          }`}
        >
          FEED · TEAMS · SQUAD
        </button>
      </div>

      {/* MAIN 2-PANE STAGE + 5-TAB CONSOLE */}
      <main className="flex-1 max-w-[1580px] w-full mx-auto p-2.5 sm:p-4 lg:p-5 grid lg:grid-cols-12 gap-4 pb-36 lg:pb-5">
        {/* LEFT/CENTER 7 COLS: HALL STAGE + PLAYER SPOTLIGHT + ACTION DECK */}
        <section
          className={`lg:col-span-7 min-w-0 flex flex-col gap-3 ${
            mobileView === 'stage' ? 'flex' : 'hidden lg:flex'
          }`}
        >

          {/* MODE A: SNAKE DRAFT BOARD */}
          {isDraftMode ? (
            <div className="rounded-2xl bg-[#111114] border border-zinc-800 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#D4AF37] font-semibold">
                    On The Clock · Pick #{(state.draftPickNumber ?? 0) + 1}
                  </p>
                  <div className="flex items-center gap-2.5 mt-1">
                    {currentDraftTeam && (
                      <TeamCrest
                        code={currentDraftTeam.code}
                        color={currentDraftTeam.primaryColor}
                        size={30}
                      />
                    )}
                    <h2 className="font-display text-xl font-bold text-zinc-50">
                      {currentDraftTeam?.name ?? 'Completing Draft'}
                    </h2>
                    {myTeam?.id === currentDraftTeam?.id && (
                      <span className="px-2 py-0.5 rounded bg-[#D4AF37] text-[#09090B] text-[11px] font-bold">
                        YOUR TURN
                      </span>
                    )}
                  </div>
                </div>

                {isHost && (
                  <button
                    type="button"
                    onClick={() => api.finishAuction(room.code).then((r) => onRoomUpdate(r.room))}
                    className="px-3.5 py-2 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs font-semibold text-[#E2C15A]"
                  >
                    Conclude Draft &rarr;
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder="Search player or country..."
                  className="flex-1 min-w-[180px] h-9 rounded-lg bg-[#09090B] border border-zinc-800 px-3 text-xs text-zinc-100"
                />
                {(['ALL', 'Batter', 'All-Rounder', 'Wicketkeeper', 'Bowler'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDraftRoleFilter(r)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                      draftRoleFilter === r
                        ? 'bg-[#D4AF37] text-[#09090B] border-[#D4AF37]'
                        : 'bg-[#09090B] border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
                {availableDraftPlayers.map((p) => {
                  const canPick = Boolean(myTeam && currentDraftTeam?.id === myTeam.id);
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl bg-[#09090B] border border-zinc-800 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {p.name}
                          </span>
                          {isPlayerOverseas(p) && (
                            <span className="text-[10px] font-bold text-sky-300">OS</span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono-tabular">
                          {p.role} · OVR {p.overallRating} · {formatLakhs(p.basePriceLakhs)}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canPick}
                        onClick={() =>
                          api
                            .makeDraftPick(room.code, p.id)
                            .then((r) => onRoomUpdate(r.room))
                            .catch(() => soundEngine.playCue('scratch', audioPrefs))
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-35 text-[#09090B] font-semibold text-xs shrink-0"
                      >
                        Draft
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : state.status === 'recall' && !player ? (
            /* MODE B: UNSOLD RECALL SELECTION BOARD */
            <div className="rounded-2xl bg-[#111114] border border-[#D4AF37]/40 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                    Unsold Recall Round · 0.5× Base Price
                  </p>
                  <h2 className="font-display text-2xl font-bold text-zinc-50 mt-0.5">
                    {unsoldRecallPlayers.length} Players Available for Recall
                  </h2>
                </div>

                {isHost && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!tradeReadiness.ready}
                      title={
                        tradeReadiness.ready
                          ? 'Open Trade Window'
                          : `Requires ${tradeReadiness.required}+ players on all active teams (${tradeReadiness.incompleteTeams.length} short)`
                      }
                      onClick={() =>
                        api
                          .startTradeWindow(room.code)
                          .then((r) => onRoomUpdate(r.room))
                          .catch(() => {})
                      }
                      className="px-3.5 py-2 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-100 disabled:opacity-45"
                    >
                      {tradeReadiness.ready
                        ? 'Open Trade Window →'
                        : `Trade Locked (${tradeReadiness.incompleteTeams.length} Short)`}
                    </button>
                    <button
                      type="button"
                      onClick={() => api.startSeason(room.code).then((r) => onRoomUpdate(r.room))}
                      className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-xs font-semibold text-[#09090B]"
                    >
                      Start Match Planner &rarr;
                    </button>
                  </div>
                )}
              </div>

              {unsoldRecallPlayers.length === 0 ? (
                <p className="text-sm text-zinc-400 py-8 text-center">
                  All unsold lots cleared! Proceed to Trade Window or Match Planner.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {unsoldRecallPlayers.map((p) => {
                    const recallPrice = Math.max(15, Math.round(p.basePriceLakhs / 2));
                    return (
                      <div
                        key={p.id}
                        className="rounded-xl bg-[#09090B] border border-zinc-800 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {p.name}{' '}
                            {isPlayerOverseas(p) && (
                              <span className="text-[10px] text-sky-400 font-semibold">(OS)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono-tabular">
                            {p.role} · OVR {p.overallRating} · Recall{' '}
                            <span className="text-[#D4AF37] font-semibold">{formatLakhs(recallPrice)}</span>
                          </div>
                        </div>

                        {isHost && (
                          <button
                            type="button"
                            onClick={() =>
                              api
                                .nominateRecall(room.code, p.id)
                                .then((r) => onRoomUpdate(r.room))
                                .catch(() => soundEngine.playCue('scratch', audioPrefs))
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs shrink-0"
                          >
                            Recall
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* MODE C: CLEAN DARK-MINIMAL LIVE PLAYER CARD + INTEGRATED ACTION DECK */
            <div className="space-y-3">
              <div className={`rounded-2xl bg-[#111114] border overflow-hidden transition-all ${stageBorderGlow}`}>
                {player && state.phase !== 'sold' && state.phase !== 'unsold' && (
                  <StageTopProgressBar
                    status={state.status}
                    deadlineAt={state.deadlineAt}
                    remainingMsWhenPaused={state.remainingMsWhenPaused}
                    timerSeconds={isRtmPending ? 12 : room.settings.timerSeconds}
                    serverClockOffsetMs={serverClockOffsetMs}
                  />
                )}

                <div className="p-3.5 sm:p-4 space-y-3">
                  {player ? (
                    (() => {
                      const fantasyPts = getPlayerFantasyPoints(player);
                      const fanPulse = getPlayerFanPulse(player);
                      const fanPulseLabel = getPlayerFanPulseLabel(fanPulse, player.fanPulseLabel);
                      const overseas = isPlayerOverseas(player);
                      const isCurrentTargeted = myTargetIds.has(player.id);
                      const leadingTeam = state.highestBidderTeamId
                        ? room.teams.find((t) => t.id === state.highestBidderTeamId)
                        : null;

                      if (state.phase === 'sold') {
                        const soldPur = room.purchases.find((p) => p.playerId === player.id);
                        const wasRtm = Boolean(soldPur?.isRtm);
                        return (
                          <div
                            key={`sold-${state.sequenceId}`}
                            className="animate-slam-in rounded-xl bg-emerald-950/65 border border-emerald-500/70 px-4 py-6 text-center space-y-1.5"
                          >
                            <p className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-emerald-400">
                              SOLD!
                            </p>
                            <p className="font-mono-tabular text-xl sm:text-2xl font-extrabold text-white">
                              {formatLakhs(state.currentBidLakhs)}
                            </p>
                            <div className="flex items-center justify-center gap-2 pt-1">
                              {leadingTeam && (
                                <TeamCrest
                                  code={leadingTeam.code}
                                  color={leadingTeam.primaryColor}
                                  size={22}
                                />
                              )}
                              <span className="text-sm font-bold text-zinc-100">
                                {leadingTeam?.name ?? state.highestBidderTeamCode}
                              </span>
                              {wasRtm && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#09090B] text-[10px] font-extrabold">
                                  RTM
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-emerald-200/80 pt-0.5">
                              {player.name} sold to {leadingTeam?.name ?? state.highestBidderTeamCode}
                            </p>
                          </div>
                        );
                      }

                      if (state.phase === 'unsold') {
                        return (
                          <div
                            key={`unsold-${state.sequenceId}`}
                            className="animate-slam-in rounded-xl bg-rose-950/60 border border-rose-700/80 px-4 py-6 text-center space-y-1"
                          >
                            <p className="font-display text-3xl font-extrabold text-rose-300">UNSOLD</p>
                            <p className="text-xs text-rose-200/80">
                              {player.name} went UNSOLD.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <>
                          {/* Top Row: Unboxed Role + Cricket Icon + Country Flag + Highlighted OS | Price + Square Timer */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <PlayerSilhouettePortrait player={player} />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#E2C15A]">
                                    <CricketRoleIcon role={player.role} size={15} className="text-[#D4AF37] shrink-0" />
                                    {player.role}
                                  </span>
                                  <span aria-hidden="true" className="text-zinc-600">·</span>
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300">
                                    <span aria-hidden="true">{getCountryFlag(player.country)}</span>
                                    <span>{player.country}</span>
                                  </span>
                                  {overseas && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/60 text-[10px] font-extrabold tracking-wider text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.18)]">
                                      OS
                                    </span>
                                  )}
                                  {isCurrentTargeted && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#D4AF37] text-[#09090B] text-[10px] font-extrabold">
                                      TARGET
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleTarget(player.id)}
                                    title={isCurrentTargeted ? 'Remove target bookmark' : 'Mark as target player'}
                                    aria-label={isCurrentTargeted ? 'Remove target bookmark' : 'Mark as target player'}
                                    className={`p-1 rounded border transition-colors ${
                                      isCurrentTargeted
                                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E2C15A]'
                                        : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                  >
                                    <Bookmark className={`w-3 h-3 ${isCurrentTargeted ? 'fill-current' : ''}`} />
                                  </button>
                                </div>

                                <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#FAFAFA] leading-tight truncate mt-1">
                                  {player.name}
                                </h1>

                                {showPlayerStats && (
                                  <p className="text-[11px] text-zinc-400 mt-0.5 font-mono-tabular truncate">
                                    {player.primaryBatPhase ? `${player.primaryBatPhase} · ` : ''}
                                    BAT {player.battingRating} · BOWL {player.bowlingRating}
                                    {player.primaryBowlPhase &&
                                    (player.role === 'Bowler' || player.role === 'All-Rounder')
                                      ? ` · ${player.primaryBowlPhase}`
                                      : ''}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Right Price + Leading Team + Square Timer */}
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                                  {hasCurrentBid ? 'BID' : 'BASE'}
                                </div>
                                <div
                                  className={`font-mono-tabular text-xl sm:text-2xl font-extrabold leading-tight ${
                                    hasCurrentBid ? 'text-emerald-400' : 'text-zinc-100'
                                  }`}
                                >
                                  {formatLakhs(hasCurrentBid ? state.currentBidLakhs : openBaseLakhs)}
                                </div>
                                {hasCurrentBid && leadingTeam && (
                                  <div className="mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-bold text-zinc-100">
                                    <TeamCrest
                                      code={leadingTeam.code}
                                      color={leadingTeam.primaryColor}
                                      size={14}
                                    />
                                    <span>{leadingTeam.code}</span>
                                  </div>
                                )}
                              </div>

                              <StageTimerSquare
                                status={state.status}
                                deadlineAt={state.deadlineAt}
                                remainingMsWhenPaused={state.remainingMsWhenPaused}
                                serverClockOffsetMs={serverClockOffsetMs}
                              />
                            </div>
                          </div>

                          {/* Dual Animated Circular Gauges: Fantasy Rating (0-100) + Fan Pulse (0-10) */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <AnimatedCircularGauge
                              value={fantasyPts}
                              max={100}
                              displayValue={`${fantasyPts}`}
                              displayUnit="/ 100"
                              label="Fantasy Rating"
                              sublabel={
                                fantasyPts >= 85
                                  ? 'Elite Fantasy Anchor'
                                  : fantasyPts >= 70
                                    ? 'High-Impact Starter'
                                    : fantasyPts >= 55
                                      ? 'Steady Role Player'
                                      : 'Value / Emerging'
                              }
                              strokeColor="#D4AF37"
                              valueClassName="text-[#E2C15A]"
                            />

                            <AnimatedCircularGauge
                              value={fanPulse}
                              max={10}
                              displayValue={fanPulse.toFixed(1)}
                              displayUnit="/ 10"
                              label="Fan Pulse"
                              sublabel={`OVR ${player.overallRating} · ${fanPulseLabel}`}
                              strokeColor="#34D399"
                              valueClassName="text-emerald-300"
                            />
                          </div>

                          {/* Redesigned Player Stats Telemetry Dashboard (Preserves host lock visibility) */}
                          {showPlayerStats ? (
                            <div
                              data-testid="player-career-stats"
                              className="rounded-xl bg-[#09090B]/95 border border-zinc-800/90 p-3 grid sm:grid-cols-2 gap-3"
                            >
                              <div className="space-y-2 sm:pr-3 sm:border-r sm:border-zinc-800/80">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-zinc-300">Batting Profile</span>
                                  <span className="font-mono-tabular font-bold text-[#D4AF37]">
                                    BAT {player.battingRating}
                                  </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Runs</span>
                                    <div className="font-mono-tabular text-sm font-bold text-zinc-100">
                                      {player.runs !== undefined ? player.runs.toLocaleString() : '—'}
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Bat Avg</span>
                                    <div className="font-mono-tabular text-sm font-bold text-zinc-200">
                                      {player.battingAvg !== undefined ? player.battingAvg.toFixed(1) : '—'}
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Strike Rate</span>
                                    <div className="font-mono-tabular text-sm font-bold text-emerald-400">
                                      {player.strikeRate !== undefined ? player.strikeRate.toFixed(1) : '—'}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-2 pt-2 border-t border-zinc-800/80 sm:pt-0 sm:border-t-0">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-zinc-300">Bowling &amp; Caps</span>
                                  <span className="font-mono-tabular font-bold text-sky-300">
                                    BOWL {player.bowlingRating}
                                  </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Wickets</span>
                                    <div className="font-mono-tabular text-sm font-bold text-zinc-100">
                                      {player.wickets !== undefined ? player.wickets : '—'}
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Economy</span>
                                    <div className="font-mono-tabular text-sm font-bold text-zinc-200">
                                      {player.economy !== undefined && player.economy > 0
                                        ? player.economy.toFixed(2)
                                        : '—'}
                                    </div>
                                  </div>
                                  <div>
                                    <span className="text-[10px] text-zinc-500">Matches</span>
                                    <div className="font-mono-tabular text-sm font-bold text-zinc-200">
                                      {player.matches ?? '—'}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div
                              data-testid="player-career-stats-hidden"
                              className="rounded-xl bg-[#09090B]/80 border border-zinc-800/80 px-3.5 py-2 text-xs text-zinc-400"
                            >
                              Career stats hidden by host rules · Fantasy Rating &amp; Fan Pulse active
                            </div>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <div className="py-10 text-center text-zinc-400">Preparing next player...</div>
                  )}

                  {state.phase === 'going_once' && (
                    <div
                      key={`go1-${state.sequenceId}`}
                      className="animate-slam-in rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37] px-4 py-2 text-center"
                    >
                      <p className="font-display text-base font-extrabold tracking-wide text-[#E2C15A]">
                        GOING ONCE!{' '}
                        {hasCurrentBid
                          ? `${state.highestBidderTeamCode} · ${formatLakhs(state.currentBidLakhs)}`
                          : 'ANY OPENING BIDS?'}
                      </p>
                    </div>
                  )}

                  {state.phase === 'going_twice' && (
                    <div
                      key={`go2-${state.sequenceId}`}
                      className="animate-slam-in rounded-xl bg-rose-950/70 border border-rose-500/80 px-4 py-2 text-center"
                    >
                      <p className="font-display text-base font-extrabold tracking-wide text-rose-200">
                        GOING TWICE! FINAL CALL
                      </p>
                    </div>
                  )}

                  {/* RTM PENDING CARD — FIXED STEPPED COUNTER BUTTONS ONLY (NO CUSTOM INPUT) */}
                  {state.phase === 'rtm_pending' && state.rtmState && (() => {
                    const rtm = state.rtmState;
                    const formerTeam = room.teams.find((t) => t.id === rtm.formerTeamId);
                    const isMyFormer = Boolean(myTeam && myTeam.id === rtm.formerTeamId);
                    const isMyWinner = Boolean(myTeam && myTeam.id === rtm.winnerTeamId);
                    const rtmStepRules = getBidIncrementRules(
                      player?.basePriceLakhs ?? 100,
                      rtm.matchedBidLakhs,
                      Boolean(state.isRecallRound),
                    );
                    const targetMatchPrice =
                      rtm.stage === 'ask_former_final'
                        ? (rtm.counterBidLakhs ?? rtm.matchedBidLakhs)
                        : rtm.matchedBidLakhs;
                    const waitingTeamCode =
                      rtm.stage === 'ask_winner_counter' ? rtm.winnerTeamCode : rtm.formerTeamCode;

                    return (
                      <div
                        key={`rtm-${state.sequenceId}`}
                        data-testid="rtm-panel"
                        className="animate-slam-in rounded-xl bg-[#09090B] border-2 border-[#D4AF37] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                            <span className="text-xs font-bold uppercase tracking-wider text-[#E2C15A]">
                              Right to Match (RTM) Active
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[11px] font-semibold text-zinc-300">
                            {rtm.formerTeamCode} ({formerTeam?.rtmCardsLeft ?? 0} RTM left) vs{' '}
                            {rtm.winnerTeamCode}
                          </span>
                        </div>

                        {rtm.stage === 'ask_former' && (
                          <div className="space-y-3">
                            <p className="text-xs sm:text-sm text-zinc-200 leading-snug">
                              <strong className="text-[#E2C15A]">{rtm.formerTeamName}</strong> can use an
                              RTM card to match{' '}
                              <strong className="font-mono-tabular text-[#D4AF37]">
                                {formatLakhs(rtm.matchedBidLakhs)}
                              </strong>{' '}
                              (held by {rtm.winnerTeamCode}) for <strong>{player?.name}</strong>.
                            </p>
                            {isMyFormer ? (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busyRtm}
                                  onClick={() => submitRtm('match')}
                                  className="flex-1 min-w-[180px] py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-xs sm:text-sm whitespace-nowrap transition-colors"
                                >
                                  Match {formatLakhs(rtm.matchedBidLakhs)} · Use RTM Card
                                </button>
                                <button
                                  type="button"
                                  disabled={busyRtm}
                                  onClick={() => submitRtm('decline')}
                                  className="py-2.5 px-4 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 disabled:opacity-40 text-zinc-200 font-semibold text-xs sm:text-sm whitespace-nowrap transition-colors"
                                >
                                  Decline RTM
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-zinc-400 font-medium">
                                Waiting for {waitingTeamCode} to trigger or decline RTM...
                              </p>
                            )}
                          </div>
                        )}

                        {rtm.stage === 'ask_winner_counter' && (
                          <div className="space-y-3">
                            <p className="text-xs sm:text-sm text-zinc-200 leading-snug">
                              <strong className="text-[#E2C15A]">{rtm.formerTeamCode}</strong> exercised
                              RTM at{' '}
                              <strong className="font-mono-tabular">
                                {formatLakhs(rtm.matchedBidLakhs)}
                              </strong>
                              ! <strong className="text-emerald-300">{rtm.winnerTeamName}</strong> gets
                              one final stepped raise:
                            </p>
                            {isMyWinner ? (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busyRtm}
                                  onClick={() =>
                                    submitRtm('counter', rtm.matchedBidLakhs + rtmStepRules.minStep)
                                  }
                                  className="py-2 px-3.5 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-xs font-mono-tabular whitespace-nowrap transition-colors"
                                >
                                  {formatShortStep(rtmStepRules.minStep)} (
                                  {formatLakhs(rtm.matchedBidLakhs + rtmStepRules.minStep)})
                                </button>
                                <button
                                  type="button"
                                  disabled={busyRtm}
                                  onClick={() => submitRtm('decline')}
                                  className="py-2 px-3.5 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 disabled:opacity-40 text-zinc-200 font-semibold text-xs whitespace-nowrap transition-colors"
                                >
                                  No Raise · Let Match
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-zinc-400 font-medium">
                                Waiting for {waitingTeamCode} final counter-bid decision...
                              </p>
                            )}
                          </div>
                        )}

                        {rtm.stage === 'ask_former_final' && (
                          <div className="space-y-3">
                            <p className="text-xs sm:text-sm text-zinc-200 leading-snug">
                              <strong className="text-emerald-300">{rtm.winnerTeamCode}</strong> raised
                              the final bid to{' '}
                              <strong className="font-mono-tabular text-[#D4AF37]">
                                {formatLakhs(targetMatchPrice)}
                              </strong>
                              ! Match now or {rtm.winnerTeamCode} keeps {player?.name}.
                            </p>
                            {isMyFormer ? (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={busyRtm || rtm.formerCanAffordCounter === false}
                                  onClick={() => submitRtm('match')}
                                  className="flex-1 min-w-[180px] py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-xs sm:text-sm whitespace-nowrap transition-colors"
                                >
                                  Match {formatLakhs(targetMatchPrice)} · Complete RTM
                                </button>
                                <button
                                  type="button"
                                  disabled={busyRtm}
                                  onClick={() => submitRtm('decline')}
                                  className="py-2.5 px-4 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 disabled:opacity-40 text-zinc-200 font-semibold text-xs sm:text-sm whitespace-nowrap transition-colors"
                                >
                                  Walk Away
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-zinc-400 font-medium">
                                Waiting for {waitingTeamCode} to match {formatLakhs(targetMatchPrice)} or
                                walk away...
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* INTEGRATED PURSE + PRIMARY STEPPED BID CTA + PASS + TARGETS DRAWER SHORTCUT */}
                  {state.phase !== 'sold' && state.phase !== 'unsold' && (
                    <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                      {myTeam && myCounts ? (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#09090B] border border-zinc-800 shrink-0">
                            <TeamCrest code={myTeam.code} color={myTeam.primaryColor} size={24} />
                            <div className="font-mono-tabular">
                              <div className="text-xs font-extrabold text-emerald-400">
                                Purse: {formatLakhs(myTeam.purseLakhs)}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                Squad {myCounts.squadCount}/{room.settings.maxSquadSize} · OS{' '}
                                {myCounts.overseasCount}/{maxOs}
                                {room.settings.enableRtmCards !== false
                                  ? ` · RTM ${myTeam.rtmCardsLeft ?? 0}`
                                  : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex-1 flex items-stretch gap-2">
                            <button
                              type="button"
                              disabled={bidButtonsDisabled}
                              onClick={() => submitBid(minNextBid)}
                              className={`flex-1 min-h-[46px] rounded-xl px-4 py-2 font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-40 font-mono-tabular ${
                                hasCurrentBid
                                  ? 'bg-[#F59E0B] hover:bg-[#FBBF24] text-[#09090B]'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-[#09090B]'
                              }`}
                            >
                              <Gavel className="w-4 h-4 shrink-0" />
                              {hasCurrentBid
                                ? `BID (${formatShortStep(stepRules.minStep)}) · ${formatLakhs(minNextBid)}`
                                : `BID ${formatLakhs(minNextBid)}`}
                            </button>

                            <button
                              type="button"
                              disabled={
                                !isAuctionActiveStatus ||
                                isRtmPending ||
                                !player ||
                                state.highestBidderTeamId === myTeam.id ||
                                myTeam.passedCurrentPlayer
                              }
                              onClick={handlePass}
                              className="px-3.5 rounded-xl bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 disabled:opacity-40 text-zinc-200 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              {myTeam.passedCurrentPlayer ? 'PASSED' : 'PASS (P)'}
                            </button>

                            <button
                              type="button"
                              title="Available Players & Targets"
                              aria-label="Open Available Players and Targets"
                              onClick={() => setShowTargetsModal(true)}
                              className={`px-3 rounded-xl border flex items-center gap-1.5 justify-center transition-colors shrink-0 ${
                                showTargetsModal || myTargetIds.size > 0
                                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#E2C15A] hover:bg-[#D4AF37]/25'
                                  : 'bg-[#18181D] hover:bg-zinc-800 border-zinc-700 text-zinc-300'
                              }`}
                            >
                              <List className="w-4 h-4" />
                              {myTargetIds.size > 0 && (
                                <span className="font-mono-tabular text-[11px] font-bold">
                                  {myTargetIds.size}
                                </span>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-400 text-center py-1">
                          Spectator mode — watching live bids.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* HOST WORKFLOW CONTROLS (NO MANUAL SKIP, NO MARK UNSOLD, NO FAST FORWARD) */}
              {isHost && (
                <div className="rounded-2xl bg-[#111114] border border-zinc-800/90 px-4 py-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mr-1">
                    Host:
                  </span>

                  {state.status !== 'recall' && state.unsoldPlayerIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => api.startRecall(room.code).then((r) => onRoomUpdate(r.room))}
                      className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs text-[#E2C15A] whitespace-nowrap"
                    >
                      Recall Round ({state.unsoldPlayerIds.length})
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!tradeReadiness.ready}
                    title={
                      tradeReadiness.ready
                        ? 'Open Post-Auction Trade Window'
                        : `Trade unlocks when every team has ${tradeReadiness.required}+ players (${tradeReadiness.incompleteTeams.length} short)`
                    }
                    onClick={() =>
                      api
                        .startTradeWindow(room.code)
                        .then((r) => onRoomUpdate(r.room))
                        .catch(() => {})
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 whitespace-nowrap disabled:opacity-45"
                  >
                    {tradeReadiness.ready
                      ? 'Trade Window'
                      : `Trade (${tradeReadiness.incompleteTeams.length} Short)`}
                  </button>

                  <button
                    type="button"
                    onClick={() => api.startSeason(room.code).then((r) => onRoomUpdate(r.room))}
                    className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-xs text-[#E2C15A] flex items-center gap-1 whitespace-nowrap"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Match Planner
                  </button>

                  {!confirmRestart ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-400 flex items-center gap-1 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restart
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmRestart(false);
                          api.restartAuction(room.code).then((r) => onRoomUpdate(r.room));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestart(false)}
                        className="px-2 py-1.5 rounded-lg bg-zinc-800 text-xs text-zinc-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT 5 COLS: 5-TAB STRATEGY & FEED CONSOLE */}
        <aside
          className={`lg:col-span-5 min-w-0 flex flex-col rounded-2xl bg-[#111114] border border-zinc-800/90 overflow-hidden lg:sticky lg:top-[72px] lg:h-[calc(100vh-92px)] ${
            mobileView === 'panel' ? 'flex min-h-[540px]' : 'hidden lg:flex'
          }`}
        >
          {/* Tab Bar (Removed extra Targets tab — accessible directly from Bidding Deck) */}
          <div className="flex border-b border-zinc-800 bg-[#09090B] text-[11px] font-bold">
            {(
              [
                { id: 'feed', label: 'FEED' },
                { id: 'teams', label: 'TEAMS' },
                ...(enableWeaknessAssist ? [{ id: 'weakness' as const, label: 'XI SLOTS' }] : []),
                { id: 'my_squad', label: `MY SQUAD (${mySquadPurchases.length})` },
              ] as { id: RightPanelTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRightTab(t.id)}
                className={`flex-1 py-3 px-1 text-center truncate transition-colors ${
                  rightTab === t.id
                    ? 'bg-[#F5F2EB] text-[#09090B] font-extrabold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: FEED (Commentary + Redesigned Live Bid / Sold / Unsold Feed) */}
          {rightTab === 'feed' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {(() => {
                const lang = normalizeLanguage(room.settings.commentaryLanguage);
                const intensity = normalizeIntensity(room.settings.commentaryIntensity, lang);
                const booth = getCommentaryBoothConfig(lang, intensity);
                const langLabel =
                  lang === 'indian_english' ? 'English' : lang === 'hindi' ? 'Hindi' : 'Teluglish';
                const modeLabel = intensity === 'censored' ? 'Censored' : 'Uncensored';

                return (
                  <div className="flex-1 flex flex-col overflow-hidden border-b border-zinc-800">
                    <div className="px-4 py-2.5 border-b border-zinc-800/80 bg-[#09090B]/60 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-display text-sm font-semibold text-zinc-100 truncate">
                          {booth.title}
                        </h2>
                        <p className="text-[10px] text-zinc-400">
                          {modeLabel} · {langLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onToggleCommentary}
                        className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 ${
                          showCommentary
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A]'
                            : 'bg-[#18181D] border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {showCommentary ? (
                          <MessageSquare className="w-3 h-3" />
                        ) : (
                          <MessageSquareOff className="w-3 h-3" />
                        )}
                        {showCommentary ? 'On' : 'Off'}
                      </button>
                    </div>

                    {showCommentary ? (
                      <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {room.commentary.length === 0 ? (
                          <p className="text-xs text-zinc-400 text-center py-8">
                            Waiting for the next auction call!
                          </p>
                        ) : (
                          room.commentary.map((line) => {
                            const meta = SPEAKER_META[line.speaker];
                            const displayName = line.speakerName || meta?.name || 'Commentator';
                            const initials = meta?.initials || displayName.slice(0, 2).toUpperCase();
                            const isLead =
                              line.speaker === 'munna' ||
                              line.speaker === 'kaushik' ||
                              line.speaker === 'raina' ||
                              line.speaker === 'ravi';
                            const isGuest = Boolean(line.isGuest || meta?.isGuest);
                            return (
                              <div
                                key={line.id}
                                className={`rounded-xl p-2.5 border flex items-start gap-2.5 ${
                                  isGuest
                                    ? 'bg-rose-950/20 border-rose-500/35'
                                    : isLead
                                      ? 'bg-[#D4AF37]/[0.07] border-[#D4AF37]/30'
                                      : 'bg-[#18181C] border-zinc-800'
                                }`}
                              >
                                <div className="w-7 h-7 rounded-lg bg-[#09090B] border border-zinc-700 flex items-center justify-center shrink-0 text-[11px] font-bold text-[#E2C15A]">
                                  {initials}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-semibold text-zinc-100 truncate">
                                      {displayName}
                                    </span>
                                    <span className="text-[10px] text-zinc-500 font-mono-tabular shrink-0">
                                      {new Date(line.createdAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        second: '2-digit',
                                      })}
                                    </span>
                                  </div>
                                  <p className="text-xs text-zinc-200 mt-0.5 leading-snug">
                                    {line.text}
                                  </p>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400 p-4">Commentary hidden on your screen.</p>
                    )}
                  </div>
                );
              })()}

              {/* Redesigned Live Bid / Sold / Unsold Activity Feed (Zero Owner Names) */}
              <div className="h-[250px] flex flex-col overflow-hidden bg-[#09090B]/50">
                <div className="px-4 py-2 border-b border-zinc-800 bg-[#09090B] flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200">Live Bid History</span>
                  <span className="font-mono-tabular text-zinc-400">
                    {room.bids.length} Bids · {room.purchases.length} Sold
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                  {(() => {
                    type ActivityRow =
                      | {
                          kind: 'bid';
                          id: string;
                          ts: number;
                          teamId: string;
                          teamCode: string;
                          playerName: string;
                          amountLakhs: number;
                        }
                      | {
                          kind: 'sold';
                          id: string;
                          ts: number;
                          teamId: string;
                          teamCode: string;
                          playerName: string;
                          priceLakhs: number;
                          isRtm?: boolean;
                        }
                      | {
                          kind: 'unsold';
                          id: string;
                          ts: number;
                          playerName: string;
                        };

                    const rows: ActivityRow[] = [
                      ...room.bids.slice(0, 35).map((b) => ({
                        kind: 'bid' as const,
                        id: `bid-${b.id}`,
                        ts: b.createdAt,
                        teamId: b.teamId,
                        teamCode: b.teamCode,
                        playerName: b.playerName,
                        amountLakhs: b.amountLakhs,
                      })),
                      ...room.purchases.slice(-25).map((pur) => ({
                        kind: 'sold' as const,
                        id: `sold-${pur.id}`,
                        ts: pur.purchasedAt,
                        teamId: pur.teamId,
                        teamCode: pur.teamCode,
                        playerName: pur.player.name,
                        priceLakhs: pur.priceLakhs,
                        isRtm: pur.isRtm,
                      })),
                      ...recentUnsoldLog.slice(0, 20).map((u) => ({
                        kind: 'unsold' as const,
                        id: u.id,
                        ts: u.ts,
                        playerName: u.playerName,
                      })),
                    ]
                      .sort((a, b) => b.ts - a.ts)
                      .slice(0, 50);

                    if (rows.length === 0) {
                      return (
                        <p className="text-xs text-zinc-500 text-center py-8">
                          No bids or lot results yet.
                        </p>
                      );
                    }

                    return rows.map((item) => {
                      if (item.kind === 'unsold') {
                        return (
                          <div
                            key={item.id}
                            className="px-2.5 py-1 flex items-center gap-2 text-xs text-rose-400/90"
                          >
                            <X className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span className="truncate">
                              <strong className="font-semibold text-rose-300">{item.playerName}</strong>{' '}
                              <span className="text-zinc-400">went UNSOLD</span>
                            </span>
                          </div>
                        );
                      }

                      const team = room.teams.find((t) => t.id === item.teamId);

                      if (item.kind === 'sold') {
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[#0b130f] border border-emerald-500/45 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TeamCrest
                                code={team?.code ?? item.teamCode}
                                color={team?.primaryColor}
                                size={24}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="font-bold text-zinc-100 truncate">
                                    {team?.name ?? item.teamCode}
                                  </span>
                                  {item.isRtm && (
                                    <span className="px-1 py-0.2 rounded bg-[#D4AF37] text-[#09090B] text-[9px] font-extrabold">
                                      RTM
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-emerald-300/90 truncate">
                                  {item.playerName} sold to {item.teamCode}{' '}
                                  <span className="font-mono-tabular font-bold text-emerald-400">
                                    &rarr; {formatLakhs(item.priceLakhs)}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-extrabold text-emerald-300 shrink-0">
                              SOLD
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className="px-2.5 py-1.5 rounded-lg bg-[#111114]/80 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Gavel className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            <TeamCrest
                              code={team?.code ?? item.teamCode}
                              color={team?.primaryColor}
                              size={16}
                            />
                            <span className="truncate text-zinc-300">
                              <strong className="font-semibold text-zinc-100">
                                {team?.code ?? item.teamCode}
                              </strong>{' '}
                              bid{' '}
                              <strong className="font-mono-tabular text-[#E2C15A]">
                                {formatLakhs(item.amountLakhs)}
                              </strong>{' '}
                              for <span className="text-zinc-100">{item.playerName}</span>
                            </span>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TEAMS (Zero Owner Names + Easy Inline Expandable Squad Viewer) */}
          {rightTab === 'teams' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {room.teams.map((team) => {
                const isLeading = state.highestBidderTeamId === team.id;
                const isMine = myTeam?.id === team.id;
                const isExpanded = expandedTeamId === team.id;
                const counts = getTeamRestrictionCounts(team.id, room.purchases);
                const teamSquad = room.purchases.filter((p) => p.teamId === team.id);

                return (
                  <div
                    key={team.id}
                    className={`rounded-xl border transition-colors overflow-hidden ${
                      isLeading
                        ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                        : isMine
                          ? 'bg-[#16161B] border-zinc-500/80'
                          : 'bg-[#09090B] border-zinc-800/90 hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedTeamId((prev) => (prev === team.id ? null : team.id))}
                      aria-expanded={isExpanded}
                      className="w-full text-left p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamCrest code={team.code} color={team.primaryColor} size={32} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-100 truncate">
                            {team.name} {isMine ? '(You)' : ''}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-zinc-400">
                            {counts.squadCount}/{room.settings.maxSquadSize} Players · OS{' '}
                            {counts.overseasCount}/{maxOs}
                            {room.settings.enableRtmCards !== false
                              ? ` · RTM ${team.rtmCardsLeft ?? 0}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div className="font-mono-tabular text-xs font-semibold text-emerald-400">
                            {formatLakhs(team.purseLakhs)}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {isExpanded ? 'Hide' : 'View Squad'}
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-zinc-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-zinc-800/80 bg-[#0d0d10] px-3 py-2.5 space-y-2">
                        {teamSquad.length === 0 ? (
                          <p className="text-[11px] text-zinc-500 py-2 text-center">
                            No players signed yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                            {teamSquad.map((pur) => (
                              <div
                                key={pur.id}
                                className="rounded-lg bg-[#111114] border border-zinc-800/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <CricketRoleIcon
                                    role={pur.player.role}
                                    size={13}
                                    className="text-[#D4AF37] shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-zinc-100 truncate">
                                        {pur.player.name}
                                      </span>
                                      <span aria-hidden="true" className="text-[11px]">
                                        {getCountryFlag(pur.player.country)}
                                      </span>
                                      {isPlayerOverseas(pur.player) && (
                                        <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] font-extrabold text-sky-300">
                                          OS
                                        </span>
                                      )}
                                      {pur.isRtm && (
                                        <span className="text-[9px] font-extrabold text-[#E2C15A]">
                                          RTM
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-zinc-400 font-mono-tabular">
                                      {pur.player.role} · FP {getPlayerFantasyPoints(pur.player)}/100 · Pulse{' '}
                                      {getPlayerFanPulse(pur.player).toFixed(1)}/10
                                    </div>
                                  </div>
                                </div>
                                <span className="font-mono-tabular font-semibold text-[#D4AF37] shrink-0">
                                  {formatLakhs(pur.priceLakhs)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          {enableWeaknessAssist && (
                            <button
                              type="button"
                              onClick={() => {
                                setWeaknessTeamId(team.id);
                                setActiveSlotPickerKey(null);
                                setRightTab('weakness');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[11px] font-semibold text-[#E2C15A]"
                            >
                              Playing XI Slots
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectedTeamId(team.id)}
                            className="ml-auto px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-medium text-zinc-300"
                          >
                            Full Modal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 3: INTERACTIVE PLAYING XI SLOTS + TEAM JERSEY EMPTY AVATARS */}
          {rightTab === 'weakness' && weaknessReport && activeWeaknessTeam && (() => {
            const teamPurchases = room.purchases.filter((p) => p.teamId === activeWeaknessTeam.id);
            const rawTeamMap = xiSlotsByTeam[activeWeaknessTeam.id] ?? {};
            const purchaseByPlayerId = new Map<string, PurchaseRecord>(
              teamPurchases.map((pur) => [pur.playerId, pur]),
            );
            const validSlotMap: Record<string, string> = {};
            const assignedSlotByPlayer = new Map<string, string>();
            for (const slot of PLAYING_XI_SLOTS) {
              const pid = rawTeamMap[slot.key];
              if (pid && purchaseByPlayerId.has(pid) && !assignedSlotByPlayer.has(pid)) {
                validSlotMap[slot.key] = pid;
                assignedSlotByPlayer.set(pid, slot.label);
              }
            }

            const assignPlayerToSlot = (slotKey: string, playerId: string) => {
              setXiSlotsByTeam((prev) => {
                const current = { ...(prev[activeWeaknessTeam.id] ?? {}) };
                const prevPlayerInTarget = current[slotKey];
                let oldSlotOfNewPlayer: string | null = null;
                for (const [k, v] of Object.entries(current)) {
                  if (v === playerId) oldSlotOfNewPlayer = k;
                }
                if (oldSlotOfNewPlayer && oldSlotOfNewPlayer !== slotKey) {
                  if (prevPlayerInTarget) {
                    current[oldSlotOfNewPlayer] = prevPlayerInTarget;
                  } else {
                    delete current[oldSlotOfNewPlayer];
                  }
                }
                current[slotKey] = playerId;
                return { ...prev, [activeWeaknessTeam.id]: current };
              });
              setActiveSlotPickerKey(null);
            };

            const clearSlot = (slotKey: string) => {
              setXiSlotsByTeam((prev) => {
                const current = { ...(prev[activeWeaknessTeam.id] ?? {}) };
                delete current[slotKey];
                return { ...prev, [activeWeaknessTeam.id]: current };
              });
            };

            const autoFillSlots = () => {
              const nextMap: Record<string, string> = { ...validSlotMap };
              const used = new Set(Object.values(nextMap));
              const remaining = [...teamPurchases]
                .filter((p) => !used.has(p.playerId))
                .sort((a, b) => b.player.overallRating - a.player.overallRating);

              for (const slot of PLAYING_XI_SLOTS) {
                if (nextMap[slot.key]) continue;
                const matchIdx = remaining.findIndex((p) =>
                  slot.preferredRoles.includes(p.player.role),
                );
                if (matchIdx >= 0) {
                  const chosen = remaining.splice(matchIdx, 1)[0];
                  nextMap[slot.key] = chosen.playerId;
                }
              }
              for (const slot of PLAYING_XI_SLOTS) {
                if (nextMap[slot.key] || remaining.length === 0) continue;
                const chosen = remaining.shift()!;
                nextMap[slot.key] = chosen.playerId;
              }
              setXiSlotsByTeam((prev) => ({ ...prev, [activeWeaknessTeam.id]: nextMap }));
              setActiveSlotPickerKey(null);
            };

            const resetTeamSlots = () => {
              setXiSlotsByTeam((prev) => ({ ...prev, [activeWeaknessTeam.id]: {} }));
              setActiveSlotPickerKey(null);
            };

            const filledCount = Object.keys(validSlotMap).length;
            const activePickerSlot = activeSlotPickerKey
              ? PLAYING_XI_SLOTS.find((s) => s.key === activeSlotPickerKey) ?? null
              : null;

            return (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-zinc-800 bg-[#09090B]/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamCrest
                        code={activeWeaknessTeam.code}
                        color={activeWeaknessTeam.primaryColor}
                        size={24}
                      />
                      <span className="text-xs font-bold text-zinc-100 truncate">
                        Playing XI ({filledCount}/11)
                      </span>
                    </div>

                    <select
                      aria-label="Inspect team Playing XI slots"
                      value={activeWeaknessTeam.id}
                      onChange={(e) => {
                        setWeaknessTeamId(e.target.value);
                        setActiveSlotPickerKey(null);
                      }}
                      className="rounded-lg bg-[#111114] border border-zinc-800 px-2 py-1 text-xs text-zinc-200 max-w-[165px]"
                    >
                      {room.teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} · {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-zinc-400 truncate">
                      Needs: <strong className="text-zinc-200">{weaknessReport.needsText}</strong>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={teamPurchases.length === 0}
                        onClick={autoFillSlots}
                        className="px-2 py-1 rounded bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 disabled:opacity-40 text-[10px] font-bold text-[#E2C15A] inline-flex items-center gap-1"
                      >
                        <Zap className="w-3 h-3" />
                        Auto-Fill
                      </button>
                      {filledCount > 0 && (
                        <button
                          type="button"
                          onClick={resetTeamSlots}
                          className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[10px] font-semibold text-zinc-400"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {activePickerSlot ? (
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#09090B]/50">
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                      <div>
                        <p className="text-xs font-bold text-[#E2C15A]">
                          Assign Slot #{activePickerSlot.num}: {activePickerSlot.label}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Recommended: {activePickerSlot.preferredRoles.join(' / ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSlotPickerKey(null)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-zinc-300 hover:text-white"
                      >
                        Back
                      </button>
                    </div>

                    {teamPurchases.length === 0 ? (
                      <p className="text-xs text-zinc-500 text-center py-8">
                        {activeWeaknessTeam.code} hasn&apos;t signed any players yet.
                      </p>
                    ) : (
                      [...teamPurchases]
                        .sort((a, b) => {
                          const aFit = activePickerSlot.preferredRoles.includes(a.player.role) ? 1 : 0;
                          const bFit = activePickerSlot.preferredRoles.includes(b.player.role) ? 1 : 0;
                          if (aFit !== bFit) return bFit - aFit;
                          return b.player.overallRating - a.player.overallRating;
                        })
                        .map((pur) => {
                          const currentSlotName = assignedSlotByPlayer.get(pur.playerId);
                          const isCurrentHere = validSlotMap[activePickerSlot.key] === pur.playerId;
                          const isGoodFit = activePickerSlot.preferredRoles.includes(pur.player.role);
                          return (
                            <button
                              key={pur.id}
                              type="button"
                              onClick={() => assignPlayerToSlot(activePickerSlot.key, pur.playerId)}
                              className={`w-full text-left rounded-xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                                isCurrentHere
                                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                                  : 'bg-[#111114] border-zinc-800 hover:border-zinc-600'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <CricketRoleIcon
                                  role={pur.player.role}
                                  size={14}
                                  className={isGoodFit ? 'text-[#D4AF37]' : 'text-zinc-500'}
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="font-bold text-zinc-100 truncate">
                                      {pur.player.name}
                                    </span>
                                    <span aria-hidden="true">{getCountryFlag(pur.player.country)}</span>
                                    {isPlayerOverseas(pur.player) && (
                                      <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] font-extrabold text-sky-300">
                                        OS
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 font-mono-tabular">
                                    {pur.player.role} · OVR {pur.player.overallRating} ·{' '}
                                    {currentSlotName ? `In: ${currentSlotName}` : 'Unassigned'}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] font-bold text-[#E2C15A] shrink-0">
                                {isCurrentHere ? 'Selected' : currentSlotName ? 'Swap' : 'Place'}
                              </span>
                            </button>
                          );
                        })
                    )}
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {PLAYING_XI_SLOTS.map((slot) => {
                      const assignedId = validSlotMap[slot.key];
                      const assignedPurchase = assignedId
                        ? purchaseByPlayerId.get(assignedId) ?? null
                        : null;

                      return (
                        <div
                          key={slot.key}
                          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                            assignedPurchase
                              ? 'bg-[#09090B] border-zinc-700/90'
                              : 'bg-[#09090B]/70 border-zinc-800/80 border-dashed'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveSlotPickerKey(slot.key)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                          >
                            {assignedPurchase ? (
                              <div className="w-10 h-10 rounded-full bg-[#141418] border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                                <CricketRoleIcon
                                  role={assignedPurchase.player.role}
                                  size={18}
                                  className="text-[#D4AF37]"
                                />
                              </div>
                            ) : (
                              <TeamJerseyEmptyAvatar
                                code={activeWeaknessTeam.code}
                                primaryColor={activeWeaknessTeam.primaryColor}
                                accentColor={activeWeaknessTeam.accentColor}
                                size={40}
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                                <span className="font-mono-tabular text-[#D4AF37]">#{slot.num}</span>
                                <span>·</span>
                                <span>{slot.label}</span>
                              </div>
                              {assignedPurchase ? (
                                <div className="mt-0.5">
                                  <div className="flex items-center gap-1.5 text-xs">
                                    <span className="font-bold text-zinc-100 truncate">
                                      {assignedPurchase.player.name}
                                    </span>
                                    <span aria-hidden="true">
                                      {getCountryFlag(assignedPurchase.player.country)}
                                    </span>
                                    {isPlayerOverseas(assignedPurchase.player) && (
                                      <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] font-extrabold text-sky-300">
                                        OS
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-zinc-400 font-mono-tabular">
                                    {assignedPurchase.player.role} · OVR{' '}
                                    {assignedPurchase.player.overallRating} ·{' '}
                                    {formatLakhs(assignedPurchase.priceLakhs)}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-xs text-zinc-500 group-hover:text-zinc-300 mt-0.5 flex items-center gap-1">
                                  <UserPlus className="w-3 h-3" />
                                  <span>Empty {activeWeaknessTeam.code} slot · Tap to place</span>
                                </div>
                              )}
                            </div>
                          </button>

                          {assignedPurchase && (
                            <button
                              type="button"
                              aria-label={`Remove ${assignedPurchase.player.name} from ${slot.label}`}
                              onClick={() => clearSlot(slot.key)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-950/40 shrink-0 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 5: MY SQUAD */}
          {rightTab === 'my_squad' && (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {myTeam ? (
                <>
                  <div className="rounded-xl bg-[#09090B] border border-zinc-800 p-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-zinc-100">{myTeam.name}</div>
                      <div className="text-[11px] text-zinc-400 font-mono-tabular">
                        {mySquadPurchases.length}/{room.settings.maxSquadSize} Players · OS{' '}
                        {myCounts?.overseasCount ?? 0}/{maxOs}
                        {room.settings.enableRtmCards !== false
                          ? ` · RTM ${myTeam.rtmCardsLeft ?? 0}`
                          : ''}
                      </div>
                    </div>
                    <div className="font-mono-tabular font-bold text-emerald-400">
                      {formatLakhs(myTeam.purseLakhs)}
                    </div>
                  </div>

                  {mySquadPurchases.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-8">
                      No players signed yet. Raise your paddle!
                    </p>
                  ) : (
                    (['Wicketkeeper', 'Batter', 'All-Rounder', 'Bowler'] as PlayerRole[]).map((role) => {
                      const group = mySquadPurchases.filter((p) => p.player.role === role);
                      if (group.length === 0) return null;
                      return (
                        <div key={role} className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                            {role}s ({group.length})
                          </div>
                          {group.map((pur) => (
                            <div
                              key={pur.id}
                              className="rounded-lg bg-[#09090B] border border-zinc-800/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-zinc-100 truncate">
                                    {pur.player.name}
                                  </span>
                                  {pur.isRtm && (
                                    <span className="text-[9px] font-extrabold text-[#E2C15A] shrink-0">
                                      RTM
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-zinc-400 font-mono-tabular truncate">
                                  FP {getPlayerFantasyPoints(pur.player)}/100 · Pulse{' '}
                                  {getPlayerFanPulse(pur.player).toFixed(1)}/10
                                  {isPlayerOverseas(pur.player) ? ' · OS' : ''}
                                </div>
                              </div>
                              <span className="font-mono-tabular font-semibold text-[#D4AF37] shrink-0">
                                {formatLakhs(pur.priceLakhs)}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })
                  )}
                </>
              ) : (
                <p className="text-xs text-zinc-400 p-4">Spectating — select a team to view squad.</p>
              )}
            </div>
          )}
        </aside>
      </main>

      {/* STICKY MOBILE BID BAR — STEPPED INCREMENTS ONLY */}
      {myTeam && !isDraftMode && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-t border-zinc-800 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono-tabular text-zinc-400">
            <span>
              <strong className="text-[#D4AF37]">{myTeam.code}</strong> · {formatLakhs(myTeam.purseLakhs)} left
            </span>
            <span>
              {myCounts?.squadCount ?? 0}/{room.settings.maxSquadSize} · OS {myCounts?.overseasCount ?? 0}/{maxOs}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={bidButtonsDisabled}
              onClick={() => submitBid(minNextBid)}
              className="flex-1 py-2.5 px-3 rounded-lg bg-[#F5F2EB] disabled:opacity-40 text-[#09090B] font-extrabold text-xs min-h-[42px] whitespace-nowrap font-mono-tabular"
            >
              {hasCurrentBid
                ? `Raise ${formatLakhs(minNextBid)} (${formatShortStep(stepRules.minStep)})`
                : `Bid ${formatLakhs(minNextBid)}`}
            </button>
            <button
              type="button"
              disabled={
                !isAuctionActiveStatus ||
                isRtmPending ||
                !player ||
                state.highestBidderTeamId === myTeam.id ||
                myTeam.passedCurrentPlayer
              }
              onClick={handlePass}
              className="px-4 py-2.5 rounded-lg bg-[#18181D] border border-zinc-800 disabled:opacity-40 text-zinc-200 text-xs font-semibold min-h-[42px]"
            >
              {myTeam.passedCurrentPlayer ? 'Passed' : 'Pass'}
            </button>
          </div>
        </div>
      )}

      {/* AVAILABLE PLAYERS & TARGETS DRAWER (ACCESSED FROM BIDDING DECK) */}
      {showTargetsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="targets-modal-title"
        >
          <div className="w-full max-w-2xl rounded-2xl bg-[#111114] border border-zinc-800 overflow-hidden max-h-[86vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-zinc-800 bg-[#09090B] flex items-center justify-between gap-3">
              <div>
                <h3 id="targets-modal-title" className="font-display text-lg font-bold text-zinc-100">
                  Available Players &amp; Targets
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Random draw order stays secret — search alphabetically &amp; bookmark targets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTargetsModal(false)}
                aria-label="Close targets list"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 border-b border-zinc-800 bg-[#09090B]/70 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={targetSearch}
                  onChange={(e) => setTargetSearch(e.target.value)}
                  placeholder="Search available player..."
                  className="w-full h-9 rounded-lg bg-[#09090B] border border-zinc-800 pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-500"
                />
              </div>
              <select
                aria-label="Filter available players by role"
                value={targetRoleFilter}
                onChange={(e) => setTargetRoleFilter(e.target.value as 'ALL' | PlayerRole)}
                className="h-9 rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 text-xs text-zinc-200"
              >
                <option value="ALL">All Roles</option>
                <option value="Batter">Batters</option>
                <option value="Wicketkeeper">Keepers</option>
                <option value="All-Rounder">All-Rounders</option>
                <option value="Bowler">Bowlers</option>
              </select>
              <button
                type="button"
                onClick={() => setShowMarkedTargetsOnly((v) => !v)}
                className={`h-9 px-3 rounded-lg text-xs font-bold border shrink-0 transition-colors ${
                  showMarkedTargetsOnly
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                    : 'bg-[#111114] border-zinc-800 text-zinc-300'
                }`}
              >
                Targets ({myTargetIds.size})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {alphabeticalTargetsPool.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-8">
                  {showMarkedTargetsOnly
                    ? 'No target players bookmarked yet.'
                    : 'No matching available players found.'}
                </p>
              ) : (
                alphabeticalTargetsPool.slice(0, 75).map((p) => {
                  const existingTarget = room.autoBidTargets?.find(
                    (a) => a.teamId === myTeam?.id && a.playerId === p.id,
                  );
                  const defaultCeiling = Math.max(p.basePriceLakhs, 250);
                  const currentDraftLakhs =
                    autoBidDrafts[p.id] ?? existingTarget?.maxLakhs ?? defaultCeiling;
                  const fp = getPlayerFantasyPoints(p);
                  const pulse = getPlayerFanPulse(p);
                  const isMarked = myTargetIds.has(p.id);

                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl bg-[#09090B] border p-3 space-y-2 ${
                        isMarked ? 'border-[#D4AF37]/70' : 'border-zinc-800/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <CricketRoleIcon role={p.role} size={14} className="text-[#D4AF37] shrink-0" />
                            <span className="text-xs font-bold text-zinc-100 truncate">
                              {p.name}
                            </span>
                            <span aria-hidden="true">{getCountryFlag(p.country)}</span>
                            {isPlayerOverseas(p) && (
                              <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] font-extrabold text-sky-300">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono-tabular mt-0.5">
                            {p.role} · Base {formatLakhs(p.basePriceLakhs)} · FP {fp}/100 · Pulse{' '}
                            {pulse.toFixed(1)}/10
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-tabular text-xs font-bold text-zinc-300">
                            OVR {p.overallRating}
                          </span>
                          <button
                            type="button"
                            aria-label={
                              isMarked ? `Unmark ${p.name} target` : `Mark ${p.name} as target`
                            }
                            onClick={() => handleToggleTarget(p.id)}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isMarked
                                ? 'bg-[#D4AF37] border-[#D4AF37] text-[#09090B]'
                                : 'bg-[#111114] border-zinc-800 text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${isMarked ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {myTeam && enableAutoBid ? (
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/60 text-xs">
                          <span className="text-[11px] text-zinc-400">Bid for me up to</span>
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center rounded-lg bg-[#111114] border border-zinc-800">
                              <button
                                type="button"
                                aria-label={`Decrease auto-bid ceiling for ${p.name}`}
                                onClick={() =>
                                  setAutoBidDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: Math.max(p.basePriceLakhs, currentDraftLakhs - 50),
                                  }))
                                }
                                className="px-2 py-1 text-zinc-300 hover:text-white font-bold"
                              >
                                −
                              </button>
                              <span className="px-2 font-mono-tabular text-xs font-bold text-zinc-100 min-w-[68px] text-center">
                                {formatLakhs(currentDraftLakhs)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase auto-bid ceiling for ${p.name}`}
                                onClick={() =>
                                  setAutoBidDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: Math.min(2800, currentDraftLakhs + 50),
                                  }))
                                }
                                className="px-2 py-1 text-zinc-300 hover:text-white font-bold"
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                api
                                  .setAutoBid(room.code, myTeam.id, p.id, currentDraftLakhs)
                                  .then((r) => onRoomUpdate(r.room))
                                  .catch(() => soundEngine.playCue('scratch', audioPrefs))
                              }
                              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors ${
                                existingTarget && existingTarget.maxLakhs === currentDraftLakhs
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-[#F5F2EB] text-[#09090B] hover:bg-white'
                              }`}
                            >
                              {existingTarget && existingTarget.maxLakhs === currentDraftLakhs
                                ? 'Saved'
                                : 'Done'}
                            </button>
                            {existingTarget && (
                              <button
                                type="button"
                                onClick={() =>
                                  api.setAutoBid(room.code, myTeam.id, p.id, 0).then((r) => {
                                    setAutoBidDrafts((prev) => {
                                      const copy = { ...prev };
                                      delete copy[p.id];
                                      return copy;
                                    });
                                    onRoomUpdate(r.room);
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-[11px]"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      ) : myTeam && !enableAutoBid ? (
                        <div className="pt-1 border-t border-zinc-800/60 text-[11px] text-zinc-500">
                          Auto-bid ceiling disabled by host.
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TEAM SQUAD INSPECTOR MODAL */}
      {inspectedTeam && inspectedStrength && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-inspect-title"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[#111114] border border-zinc-800 p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <TeamCrest
                  code={inspectedTeam.code}
                  color={inspectedTeam.primaryColor}
                  size={38}
                />
                <div>
                  <h3 id="team-inspect-title" className="font-display text-xl font-semibold text-zinc-100">
                    {inspectedTeam.name}
                  </h3>
                  <p className="text-xs text-zinc-400 font-mono-tabular">
                    Purse Left: {formatLakhs(inspectedTeam.purseLakhs)}
                    {room.settings.enableRtmCards !== false
                      ? ` · RTM ${inspectedTeam.rtmCardsLeft ?? 0}`
                      : ''}{' '}
                    · Avg {inspectedStrength.avgFantasyPoints}/100 FP · Pulse{' '}
                    {inspectedStrength.avgFanPulse.toFixed(1)}/10
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedTeamId(null)}
                aria-label="Close squad inspector"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {inspectedStrength.purchases.length === 0 ? (
                <p className="text-sm text-zinc-400 py-8 text-center">No players signed yet.</p>
              ) : (
                inspectedStrength.purchases.map((pur) => (
                  <div
                    key={pur.id}
                    className="rounded-lg bg-[#09090B] border border-zinc-800 p-3 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <CricketRoleIcon role={pur.player.role} size={14} className="text-[#D4AF37] shrink-0" />
                        <span className="font-semibold text-zinc-100 truncate">{pur.player.name}</span>
                        <span aria-hidden="true">{getCountryFlag(pur.player.country)}</span>
                        {isPlayerOverseas(pur.player) && (
                          <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[9px] font-extrabold text-sky-300">
                            OS
                          </span>
                        )}
                        {pur.isRtm && (
                          <span className="text-[9px] font-extrabold text-[#E2C15A] shrink-0">
                            RTM
                          </span>
                        )}
                      </div>
                      <span className="text-zinc-400 font-mono-tabular">
                        {pur.player.role} · OVR {pur.player.overallRating} · FP{' '}
                        {getPlayerFantasyPoints(pur.player)}/100 · Pulse{' '}
                        {getPlayerFanPulse(pur.player).toFixed(1)}/10
                      </span>
                    </div>
                    <span className="font-mono-tabular font-semibold text-[#D4AF37] shrink-0">
                      {formatLakhs(pur.priceLakhs)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
