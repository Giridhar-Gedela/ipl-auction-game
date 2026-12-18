import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Database,
  Flag,
  Gavel,
  MessageSquare,
  MessageSquareOff,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuthUser,
  LocalAudioPreferences,
  RoomTeam,
} from '../../shared/types';
import { BOT_PERSONALITY_META } from '../../shared/teams';
import {
  computeTeamStrength,
  formatLakhs,
  getPlayerFanPulse,
  getPlayerFanPulseLabel,
  getPlayerFantasyPoints,
  getTeamRestrictionCounts,
  SET_LABELS,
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
import { PlayerSilhouettePortrait, TeamCrest } from './TeamCrest';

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

function CountdownDisplay({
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
  const totalMs = timerSeconds * 1000;
  const pctLeft = Math.min(100, Math.max(0, (timeLeftMs / Math.max(1, totalMs)) * 100));
  const secondsLeft = (timeLeftMs / 1000).toFixed(1);

  return (
    <div className="flex items-center gap-3">
      <div className="hidden sm:block w-36 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
        <div
          className={`h-full transition-all duration-150 ${
            timeLeftMs <= 2500
              ? 'bg-rose-500'
              : timeLeftMs <= 5000
                ? 'bg-[#D4AF37]'
                : 'bg-zinc-200'
          }`}
          style={{ width: `${pctLeft}%` }}
        />
      </div>
      <div
        aria-live="polite"
        className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border font-mono-tabular text-sm sm:text-xl font-bold min-w-[60px] sm:min-w-[74px] text-center ${
          status === 'paused'
            ? 'bg-zinc-900 border-zinc-700 text-zinc-400'
            : timeLeftMs <= 2500
              ? 'bg-rose-950/70 border-rose-500/80 text-rose-300'
              : 'bg-[#111114] border-[#D4AF37]/50 text-[#E2C15A]'
        }`}
      >
        {status === 'paused' ? 'PAUSE' : `${secondsLeft}s`}
      </div>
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
  const [customIncLakhs, setCustomIncLakhs] = useState(100);
  const [bidError, setBidError] = useState<string | null>(null);
  const [busyBid, setBusyBid] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inspectedTeamId, setInspectedTeamId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'stage' | 'teams' | 'commentary'>('stage');
  const [shakeMode, setShakeMode] = useState<'none' | 'mild' | 'heavy'>('none');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const lastCelebratedSeq = useRef<number>(0);
  const lastSpokenCommentId = useRef<string | null>(null);
  const showCommentary = audioPrefs.showCommentary !== false;

  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const state = room.auctionState;
  const player = state.currentPlayer;
  const showPlayerStats = room.settings.showPlayerStatsDuringBidding !== false;

  useEffect(() => {
    if (room.players.length > 0) {
      preloadActiveSetImages(room.players, state.currentPlayerIndex);
    }
  }, [room.players, state.currentPlayerIndex]);

  // Play Web Audio sound cue from server events
  useEffect(() => {
    if (!latestSoundCue || !room.settings.soundEffectsEnabled) return;
    soundEngine.playCue(latestSoundCue.cue as SoundCueType, audioPrefs);
  }, [latestSoundCue, room.settings.soundEffectsEnabled, audioPrefs]);

  // Trigger high-value shake once per threshold crossing
  useEffect(() => {
    if (!latestFxTier || audioPrefs.reducedMotion) return;
    setShakeMode(latestFxTier.tier === '15cr' ? 'mild' : 'heavy');
    const timer = setTimeout(() => setShakeMode('none'), 550);
    return () => clearTimeout(timer);
  }, [latestFxTier, audioPrefs.reducedMotion]);

  // SOLD celebration confetti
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

  // Optional free browser Web Speech API readout + guest drop-in audio cue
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
  }, [room.commentary, room.settings.commentaryLanguage, room.settings.soundEffectsEnabled, audioPrefs, showCommentary]);

  const hasCurrentBid = state.highestBidderTeamId !== null && state.currentBidLakhs > 0;
  const minNextBid = player ? (hasCurrentBid ? state.currentBidLakhs + 20 : player.basePriceLakhs) : 0;

  async function submitBid(amountLakhs: number) {
    if (!myTeam || !player || busyBid) return;
    setBidError(null);
    setBusyBid(true);
    try {
      const res = await api.placeBid(room.code, myTeam.id, amountLakhs);
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
      soundEngine.playCue('scratch', audioPrefs);
    } finally {
      setBusyBid(false);
    }
  }

  async function handlePass() {
    if (!myTeam) return;
    setBidError(null);
    try {
      const res = await api.passPlayer(room.code);
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
    }
  }

  // Keyboard shortcuts (B = quick bid, P = pass, M = mute)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'm') {
        onToggleMute();
      } else if (e.key.toLowerCase() === 'b' && myTeam && player && state.status === 'live') {
        const nextAmt = hasCurrentBid
          ? state.currentBidLakhs + 50
          : player.basePriceLakhs;
        submitBid(nextAmt);
      } else if (e.key.toLowerCase() === 'p' && myTeam && state.status === 'live') {
        handlePass();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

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
      ? 'border-[#D4AF37] shadow-[0_0_36px_rgba(212,175,55,0.22)]'
      : highValueTier === 'critical'
        ? 'border-rose-500/80 shadow-[0_0_28px_rgba(244,63,94,0.2)]'
        : highValueTier === 'high'
          ? 'border-[#D4AF37]/70 shadow-[0_0_20px_rgba(212,175,55,0.14)]'
          : 'border-zinc-800/90';

  function copyRoomCode() {
    const shareUrl = `${window.location.origin}/?room=${room.code}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  return (
    <div className={`min-h-screen bg-[#09090B] text-zinc-100 flex flex-col ${containerShakeClass}`}>
      {/* TOP HUD */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090B]/95 px-2.5 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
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
              <span className="hidden md:inline font-display text-lg font-extrabold tracking-[-0.03em] text-[#FAFAFA] truncate">
                THE BIDDING ROOM
              </span>
              <button
                type="button"
                onClick={copyRoomCode}
                title="Copy invite link"
                className="px-2 py-0.5 rounded bg-[#111114] border border-zinc-800 font-mono-tabular text-xs text-[#D4AF37] flex items-center gap-1 shrink-0"
              >
                {room.code}
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <p className="text-[11px] text-zinc-400 font-mono-tabular whitespace-nowrap">
              {state.status === 'paused' ? 'PAUSED' : 'LIVE'} ·{' '}
              {Math.min(state.currentPlayerIndex + 1, room.players.length)}/{room.players.length} ·{' '}
              Sold {room.purchases.length}
            </p>
          </div>
        </div>

        {/* Central Countdown Display */}
        <CountdownDisplay
          status={state.status}
          deadlineAt={state.deadlineAt}
          remainingMsWhenPaused={state.remainingMsWhenPaused}
          timerSeconds={room.settings.timerSeconds}
          serverClockOffsetMs={serverClockOffsetMs}
        />

        {/* Right Utilities */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenDatabase}
            aria-label="Open player database"
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <Database className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open commentary and sound settings"
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={audioPrefs.muteAll ? 'Unmute sounds' : 'Mute sounds'}
            className="p-2 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            {audioPrefs.muteAll ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Tab Bar */}
      <div className="lg:hidden grid grid-cols-3 border-b border-zinc-800 bg-[#09090B] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMobileTab('stage')}
          className={`py-2.5 ${mobileTab === 'stage' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-zinc-400'}`}
        >
          Auction Stage
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('teams')}
          className={`py-2.5 ${mobileTab === 'teams' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-zinc-400'}`}
        >
          10 Teams
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('commentary')}
          className={`py-2.5 ${mobileTab === 'commentary' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-zinc-400'}`}
        >
          Commentary & Bids
        </button>
      </div>

      {/* MAIN 3-COLUMN ARENA */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-2.5 sm:p-4 lg:p-5 grid lg:grid-cols-12 gap-3.5 sm:gap-4 pb-24 lg:pb-5">
        {/* LEFT COLUMN: 10 TEAMS PURSES & RESTRICTIONS */}
        <aside
          className={`lg:col-span-3 min-w-0 space-y-2 ${
            mobileTab === 'teams' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between px-1 pb-1">
            <h2 className="font-display text-lg font-semibold text-zinc-100">10 Franchises</h2>
            <span className="text-[11px] text-zinc-500">Click team to inspect squad</span>
          </div>

          <div className="space-y-2 lg:max-h-[calc(100vh-145px)] lg:overflow-y-auto lg:pr-1">
            {room.teams.map((team) => {
              const isLeading = state.highestBidderTeamId === team.id;
              const isMine = myTeam?.id === team.id;
              const counts = getTeamRestrictionCounts(team.id, room.purchases);

              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => setInspectedTeamId(team.id)}
                  className={`w-full text-left rounded-xl p-3 border transition-colors ${
                    isLeading
                      ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                      : isMine
                        ? 'bg-[#16161B] border-zinc-500/80'
                        : 'bg-[#111114] border-zinc-800/90 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest code={team.code} color={team.primaryColor} size={34} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          {team.name} {isMine ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {team.ownerType === 'bot' && team.botProfile
                            ? BOT_PERSONALITY_META[team.botProfile.personality].label
                            : team.ownerName}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-tabular text-xs font-semibold text-emerald-400">
                        {formatLakhs(team.purseLakhs)}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-zinc-500">
                        {counts.squadCount} Players
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-zinc-800/70 flex items-center justify-between text-[10px] font-mono-tabular text-zinc-500">
                    {room.settings.enable25CrCap !== false && (
                      <span>
                        25Cr: {counts.players25CrPlus}/{room.settings.maxPlayers25CrPlus}
                      </span>
                    )}
                    {room.settings.enable15CrCap !== false && (
                      <span>
                        15Cr: {counts.players15CrPlus}/{room.settings.maxPlayers15CrPlus}
                      </span>
                    )}
                    {room.settings.enableTwoStarCap !== false && (
                      <span>
                        2★: {counts.twoStarPlayers}/{room.settings.maxTwoStarPlayers}
                      </span>
                    )}
                    {room.settings.enable25CrCap === false &&
                      room.settings.enable15CrCap === false &&
                      room.settings.enableTwoStarCap === false && (
                        <span className="text-zinc-500">No Squad Caps</span>
                      )}
                    {team.passedCurrentPlayer && (
                      <span className="text-zinc-400 font-semibold">PASSED</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* CENTER COLUMN: PLAYER SPOTLIGHT, PHASE OVERLAYS & BIDDING CONSOLE */}
        <section
          className={`lg:col-span-5 min-w-0 flex flex-col gap-4 ${
            mobileTab === 'stage' ? 'block' : 'hidden lg:flex'
          }`}
        >
          {/* Active Player Card */}
          <div
            className={`relative rounded-xl bg-[#111114] border overflow-hidden transition-all ${stageBorderGlow}`}
          >
            <div
              className="absolute inset-0 bg-cover bg-center opacity-15 grayscale pointer-events-none"
              style={{
                backgroundImage: "url('/src/assets/images/player_card_backdrop_1797498199383.jpg')",
              }}
            />

            <div className="relative p-4 sm:p-5 space-y-3.5 sm:space-y-4">
              {/* High-value warning ribbon */}
              {highValueTier !== 'normal' && (
                <div
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold flex items-center justify-between ${
                    highValueTier === 'superstar'
                      ? 'bg-[#D4AF37]/15 border border-[#D4AF37] text-[#E2C15A]'
                      : 'bg-rose-950/70 border border-rose-700/70 text-rose-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    {highValueTier === 'superstar'
                      ? 'SUPERSTAR ₹25 CR+ ZONE'
                      : highValueTier === 'critical'
                        ? 'CRITICAL ₹20 CR+ BIDDING WAR'
                        : 'HIGH-VALUE ₹15 CR+ ALERT'}
                  </span>
                  <span className="font-mono-tabular">{formatLakhs(state.currentBidLakhs)}</span>
                </div>
              )}

              {player ? (
                (() => {
                  const fantasyPts = getPlayerFantasyPoints(player);
                  const fanPulse = getPlayerFanPulse(player);
                  const fanPulseLabel = getPlayerFanPulseLabel(fanPulse, player.fanPulseLabel);
                  const setTitle =
                    player.setName ||
                    (player.setCode ? SET_LABELS[player.setCode] : player.category);

                  return (
                    <>
                      <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                        <PlayerSilhouettePortrait player={player} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#D4AF37] truncate">
                            {setTitle} · {player.role} · {player.country}
                          </p>
                          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-zinc-50 leading-tight truncate">
                            {player.name}
                          </h1>
                          <p className="text-xs text-zinc-400 mt-1 truncate">
                            {'★'.repeat(player.starRating)} · OVR {player.overallRating}
                            {showPlayerStats && player.position ? ` · ${player.position}` : ''}
                            {showPlayerStats ? ` · ${player.battingStyle} · ${player.bowlingStyle}` : ''}
                          </p>
                        </div>
                      </div>

                      {/* Always-Visible Fantasy Points & Fan Pulse Strip */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 bg-[#09090B]/95 rounded-xl p-3 border border-zinc-800">
                        <div className="flex items-center justify-between sm:block">
                          <span className="text-[11px] text-zinc-400">
                            Fantasy Points (2018–2026)
                          </span>
                          <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#D4AF37] sm:mt-0.5">
                            {fantasyPts.toLocaleString()}{' '}
                            <span className="text-xs font-semibold text-zinc-400">FP</span>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-400">
                              Fan Pulse · <span className="text-rose-300 font-semibold">{fanPulseLabel}</span>
                            </span>
                            <span className="font-mono-tabular font-bold text-zinc-100">
                              {fanPulse}/100
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                fanPulse >= 90
                                  ? 'bg-rose-400'
                                  : fanPulse >= 78
                                    ? 'bg-[#D4AF37]'
                                    : 'bg-emerald-400'
                              }`}
                              style={{ width: `${fanPulse}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Conditional CSV Career Stats (Controlled by Host Pre-Game Lock) */}
                      {showPlayerStats ? (
                        <div
                          data-testid="player-career-stats"
                          className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-[#09090B]/90 rounded-xl p-3 border border-zinc-800 text-center sm:text-left"
                        >
                          <div>
                            <span className="text-[10px] text-zinc-500">Matches</span>
                            <div className="font-mono-tabular text-sm font-bold text-zinc-100">
                              {player.matches ?? '—'}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] text-zinc-500">Runs</span>
                            <div className="font-mono-tabular text-sm font-bold text-[#D4AF37]">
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
                          <div>
                            <span className="text-[10px] text-zinc-500">Wickets</span>
                            <div className="font-mono-tabular text-sm font-bold text-zinc-100">
                              {player.wickets !== undefined ? player.wickets : '—'}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] text-zinc-500">Economy</span>
                            <div className="font-mono-tabular text-sm font-bold text-zinc-300">
                              {player.economy !== undefined && player.economy > 0
                                ? player.economy.toFixed(2)
                                : '—'}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          data-testid="player-career-stats-hidden"
                          className="rounded-xl bg-[#09090B]/80 border border-zinc-800/80 px-3.5 py-2.5 text-xs text-zinc-400"
                        >
                          Career CSV stats hidden by host rules · Fantasy Points &amp; Fan Pulse active
                        </div>
                      )}

                  {/* Base Price & Current Highest Bid */}
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="rounded-xl bg-[#09090B]/90 border border-zinc-800 p-3 sm:p-3.5">
                      <span className="text-xs text-zinc-500">Base Price</span>
                      <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-zinc-200 mt-0.5">
                        {formatLakhs(player.basePriceLakhs)}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#09090B]/95 border border-[#D4AF37]/40 p-3 sm:p-3.5">
                      <span className="text-xs text-[#D4AF37] font-semibold">
                        {hasCurrentBid ? 'Current Highest Bid' : 'Opening Bid'}
                      </span>
                      <div className="font-mono-tabular text-xl sm:text-2xl lg:text-3xl font-bold text-zinc-50 mt-0.5">
                        {hasCurrentBid
                          ? formatLakhs(state.currentBidLakhs)
                          : formatLakhs(player.basePriceLakhs)}
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5 truncate">
                        {hasCurrentBid
                          ? `${state.highestBidderTeamCode} · ${state.highestBidderName}`
                          : 'No bids placed yet'}
                      </div>
                    </div>
                  </div>
                    </>
                  );
                })()
              ) : (
                <div className="py-12 text-center text-zinc-400">
                  Preparing next player...
                </div>
              )}

              {/* GOING ONCE / GOING TWICE / SOLD / UNSOLD STAGE ANNOUNCEMENTS */}
              {state.phase === 'going_once' && (
                <div
                  key={`go1-${state.sequenceId}`}
                  className="animate-slam-in rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37] px-4 py-3 text-center"
                >
                  <p className="font-display text-2xl font-bold tracking-wide text-[#E2C15A]">
                    GOING ONCE! {hasCurrentBid ? `${state.highestBidderTeamCode} · ${formatLakhs(state.currentBidLakhs)}` : 'ANY OPENING BIDS?'}
                  </p>
                </div>
              )}

              {state.phase === 'going_twice' && (
                <div
                  key={`go2-${state.sequenceId}`}
                  className="animate-slam-in rounded-xl bg-rose-950/70 border border-rose-500/80 px-4 py-3 text-center"
                >
                  <p className="font-display text-2xl font-bold tracking-wide text-rose-200">
                    GOING TWICE! FINAL CALL
                  </p>
                </div>
              )}

              {state.phase === 'sold' && (
                <div
                  key={`sold-${state.sequenceId}`}
                  className="animate-slam-in rounded-xl bg-emerald-950/60 border border-emerald-500/70 px-4 py-4 text-center"
                >
                  <p className="font-display text-3xl font-bold text-emerald-300">
                    SOLD TO {state.highestBidderTeamCode} FOR {formatLakhs(state.currentBidLakhs)}
                  </p>
                  <p className="text-xs text-emerald-200/80 mt-1">
                    {player?.name} joins {state.highestBidderName}
                  </p>
                </div>
              )}

              {state.phase === 'unsold' && (
                <div
                  key={`unsold-${state.sequenceId}`}
                  className="animate-slam-in rounded-xl bg-rose-950/60 border border-rose-700 px-4 py-4 text-center"
                >
                  <p className="font-display text-3xl font-bold text-rose-300">UNSOLD</p>
                  <p className="text-xs text-rose-200/80 mt-1">
                    No franchise placed a bid for {player?.name}.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Bid Error Banner */}
          {bidError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-950/70 border border-rose-700 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2"
            >
              <span>{bidError}</span>
              <button type="button" onClick={() => setBidError(null)} aria-label="Dismiss error">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* DESKTOP BIDDING CONSOLE */}
          <div className="rounded-xl bg-[#111114] border border-zinc-800/90 p-4 space-y-3">
            {myTeam ? (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-100">
                    Bidding as <span className="text-[#D4AF37]">{myTeam.name}</span>
                  </span>
                  <span className="font-mono-tabular text-emerald-400">
                    Purse: {formatLakhs(myTeam.purseLakhs)}
                  </span>
                </div>

                <div className="hidden lg:grid grid-cols-4 gap-2">
                  {!hasCurrentBid ? (
                    <button
                      type="button"
                      disabled={busyBid || state.status !== 'live' || state.phase === 'sold' || state.phase === 'unsold'}
                      onClick={() => submitBid(minNextBid)}
                      className="col-span-4 py-2.5 px-4 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <Gavel className="w-4 h-4" />
                      Open Bid at Base ({formatLakhs(minNextBid)})
                    </button>
                  ) : (
                    [20, 50, 100, 200].map((inc) => {
                      const target = state.currentBidLakhs + inc;
                      const disabled =
                        busyBid ||
                        state.status !== 'live' ||
                        state.phase === 'sold' ||
                        state.phase === 'unsold' ||
                        state.highestBidderTeamId === myTeam.id;
                      return (
                        <button
                          key={inc}
                          type="button"
                          disabled={disabled}
                          onClick={() => submitBid(target)}
                          className="py-2.5 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-bold text-xs sm:text-sm font-mono-tabular whitespace-nowrap transition-colors"
                        >
                          +{formatLakhs(inc)}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="number"
                      min={20}
                      step={10}
                      aria-label="Custom bid increment in lakhs"
                      value={customIncLakhs}
                      onChange={(e) => setCustomIncLakhs(Math.max(20, Number(e.target.value)))}
                      className="w-20 sm:w-24 shrink-0 rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-xs font-mono-tabular text-zinc-100"
                    />
                    <button
                      type="button"
                      disabled={
                        busyBid ||
                        state.status !== 'live' ||
                        state.highestBidderTeamId === myTeam.id
                      }
                      onClick={() =>
                        submitBid(
                          hasCurrentBid
                            ? state.currentBidLakhs + customIncLakhs
                            : (player?.basePriceLakhs ?? 20) + customIncLakhs,
                        )
                      }
                      className="flex-1 py-2 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-zinc-700 disabled:opacity-40 text-zinc-100 font-semibold text-xs whitespace-nowrap transition-colors"
                    >
                      Custom (+{formatLakhs(customIncLakhs)})
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={
                      state.status !== 'live' ||
                      state.highestBidderTeamId === myTeam.id ||
                      myTeam.passedCurrentPlayer
                    }
                    onClick={handlePass}
                    className="py-2 px-4 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 disabled:opacity-40 text-zinc-300 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {myTeam.passedCurrentPlayer ? 'Passed' : 'Pass (P)'}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-zinc-400 text-center py-2">
                Spectator mode — all 10 franchises are already assigned.
              </p>
            )}

            {/* HOST CONTROLS */}
            {isHost && (
              <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-zinc-500 mr-1">Host:</span>
                {state.status === 'live' ? (
                  <button
                    type="button"
                    onClick={() => api.pauseAuction(room.code).then((r) => onRoomUpdate(r.room))}
                    className="px-2.5 py-1.5 rounded-md bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 flex items-center gap-1"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => api.resumeAuction(room.code).then((r) => onRoomUpdate(r.room))}
                    className="px-2.5 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-xs font-semibold text-[#09090B] flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => api.skipPlayer(room.code, false).then((r) => onRoomUpdate(r.room))}
                  className="px-2.5 py-1.5 rounded-md bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 flex items-center gap-1"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip
                </button>

                <button
                  type="button"
                  onClick={() => api.skipPlayer(room.code, true).then((r) => onRoomUpdate(r.room))}
                  className="px-2.5 py-1.5 rounded-md bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800/60 text-xs text-rose-200"
                >
                  Mark Unsold
                </button>

                <button
                  type="button"
                  onClick={() => api.finishAuction(room.code).then((r) => onRoomUpdate(r.room))}
                  className="px-2.5 py-1.5 rounded-md bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-xs text-[#E2C15A] flex items-center gap-1"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Finish & Leaderboard
                </button>

                {!confirmRestart ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(true)}
                    className="px-2.5 py-1.5 rounded-md bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-400 flex items-center gap-1"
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
                      className="px-2.5 py-1.5 rounded-md bg-rose-600 text-xs font-semibold text-white"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRestart(false)}
                      className="px-2 py-1.5 rounded-md bg-zinc-800 text-xs text-zinc-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: COMMENTARY & LIVE BIDDING HISTORY */}
        <aside
          className={`lg:col-span-4 min-w-0 flex flex-col gap-4 ${
            mobileTab === 'commentary' ? 'block' : 'hidden lg:flex'
          }`}
        >
          {/* Live Commentary Box */}
          {(() => {
            const lang = normalizeLanguage(room.settings.commentaryLanguage);
            const intensity = normalizeIntensity(room.settings.commentaryIntensity, lang);
            const booth = getCommentaryBoothConfig(lang, intensity);
            const langLabel =
              lang === 'indian_english' ? 'English' : lang === 'hindi' ? 'Hindi' : 'Teluglish';
            const modeLabel = intensity === 'censored' ? 'Censored' : 'Uncensored';

            return (
              <div
                className={`rounded-xl bg-[#111114] border border-zinc-800/90 flex flex-col overflow-hidden ${
                  showCommentary ? 'h-[300px] lg:h-[340px]' : ''
                }`}
              >
                <div className="px-4 py-3 border-b border-zinc-800 bg-[#09090B] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-semibold text-zinc-100 truncate">
                      {booth.title}
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      {modeLabel} · {langLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleCommentary}
                      aria-pressed={showCommentary}
                      aria-label={showCommentary ? 'Turn off live commentary' : 'Turn on live commentary'}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                        showCommentary
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A]'
                          : 'bg-[#18181D] border-zinc-700 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {showCommentary ? (
                        <MessageSquare className="w-3 h-3" />
                      ) : (
                        <MessageSquareOff className="w-3 h-3" />
                      )}
                      {showCommentary ? 'On' : 'Off'}
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="text-xs text-[#D4AF37] hover:underline font-medium"
                      >
                        Settings
                      </button>
                    )}
                  </div>
                </div>

                {!showCommentary ? (
                  <p className="text-xs text-zinc-400 px-4 py-3">
                    Commentary is turned off on your screen. Click On anytime to resume.
                  </p>
                ) : (
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                    {room.commentary.length === 0 ? (
                      <p className="text-xs text-zinc-400 text-center py-8">
                        Waiting for the next auction call to start live commentary!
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
                            className={`rounded-xl p-3 border flex items-start gap-2.5 ${
                              isGuest
                                ? 'bg-rose-950/20 border-rose-500/35'
                                : isLead
                                  ? 'bg-[#D4AF37]/[0.07] border-[#D4AF37]/30'
                                  : 'bg-[#18181C] border-zinc-800'
                            }`}
                          >
                            <div
                              aria-hidden="true"
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-display text-xs font-bold border ${
                                isGuest
                                  ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                                  : isLead
                                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A]'
                                    : 'bg-[#09090B] border-zinc-700 text-zinc-200'
                              }`}
                            >
                              {initials}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-semibold truncate flex items-center gap-1.5 ${
                                    isGuest
                                      ? 'text-rose-300'
                                      : isLead
                                        ? 'text-[#E2C15A]'
                                        : 'text-zinc-200'
                                  }`}
                                >
                                  {displayName}
                                  {isGuest && (
                                    <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/40 text-[9px] font-bold tracking-wider uppercase text-rose-200">
                                      Guest
                                    </span>
                                  )}
                                  {line.speakerRole && !isGuest ? (
                                    <span className="text-[10px] font-normal text-zinc-500">
                                      · {line.speakerRole}
                                    </span>
                                  ) : null}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-mono-tabular shrink-0">
                                  {new Date(line.createdAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="text-xs sm:text-[13px] text-zinc-200 mt-1 leading-snug">
                                {line.text}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Live Bidding History */}
          <div className="rounded-xl bg-[#111114] border border-zinc-800/90 flex flex-col overflow-hidden flex-1 min-h-[200px] lg:max-h-[260px]">
            <div className="px-4 py-2.5 border-b border-zinc-800 bg-[#09090B] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-zinc-100">Live Bid History</h2>
              <span className="text-[11px] font-mono-tabular text-zinc-400">
                {room.bids.length} Bids
              </span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
              {room.bids.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-6">No bids placed yet.</p>
              ) : (
                room.bids.slice(0, 40).map((b) => (
                  <div
                    key={b.id}
                    className="px-4 py-2 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-zinc-100">{b.teamCode}</span>{' '}
                      <span className="text-zinc-400">
                        ({b.isBot ? 'Bot' : b.bidderName}) · {b.playerName}
                      </span>
                    </div>
                    <span className="font-mono-tabular font-semibold text-[#D4AF37] shrink-0">
                      {formatLakhs(b.amountLakhs)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* STICKY MOBILE BID BAR */}
      {myTeam && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#09090B]/95 border-t border-zinc-800 px-3 py-2 flex items-center gap-2">
          {!hasCurrentBid ? (
            <button
              type="button"
              disabled={busyBid || state.status !== 'live' || state.phase === 'sold' || state.phase === 'unsold'}
              onClick={() => submitBid(minNextBid)}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#D4AF37] text-[#09090B] font-bold text-xs min-h-[44px]"
            >
              Bid {formatLakhs(minNextBid)}
            </button>
          ) : (
            <>
              {[20, 50, 100].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  disabled={
                    busyBid ||
                    state.status !== 'live' ||
                    state.highestBidderTeamId === myTeam.id
                  }
                  onClick={() => submitBid(state.currentBidLakhs + inc)}
                  className="flex-1 py-2.5 px-2 rounded-lg bg-[#D4AF37] disabled:opacity-40 text-[#09090B] font-bold text-xs font-mono-tabular min-h-[44px]"
                >
                  +{formatLakhs(inc)}
                </button>
              ))}
              <button
                type="button"
                disabled={state.status !== 'live' || state.highestBidderTeamId === myTeam.id}
                onClick={handlePass}
                className="px-3 py-2.5 rounded-lg bg-[#18181D] border border-zinc-800 disabled:opacity-40 text-zinc-200 text-xs font-semibold min-h-[44px]"
              >
                Pass
              </button>
            </>
          )}
        </div>
      )}

      {/* TEAM SQUAD INSPECTOR DRAWER MODAL */}
      {inspectedTeam && inspectedStrength && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="team-inspect-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-[#111114] border border-zinc-800 p-5 space-y-4 max-h-[85vh] flex flex-col">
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
                    Purse Left: {formatLakhs(inspectedTeam.purseLakhs)} ·{' '}
                    {inspectedStrength.totalFantasyPoints.toLocaleString()} FP · Pulse{' '}
                    {inspectedStrength.avgFanPulse}/100
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedTeamId(null)}
                aria-label="Close squad inspector"
                className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {inspectedStrength.purchases.length === 0 ? (
                <p className="text-sm text-zinc-400 py-6 text-center">
                  No players bought yet.
                </p>
              ) : (
                inspectedStrength.purchases.map((pur) => (
                  <div
                    key={pur.id}
                    className="rounded-lg bg-[#09090B] border border-zinc-800 px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-100 truncate">{pur.player.name}</p>
                      <p className="text-zinc-400 font-mono-tabular">
                        {pur.player.setCode ?? pur.player.category} · {pur.player.role} ·{' '}
                        {getPlayerFantasyPoints(pur.player).toLocaleString()} FP · Pulse{' '}
                        {getPlayerFanPulse(pur.player)}
                      </p>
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
