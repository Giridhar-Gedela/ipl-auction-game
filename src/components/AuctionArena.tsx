import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Flag,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuthUser,
  CommentarySpeakerId,
  LocalAudioPreferences,
  RoomTeam,
  TeamLineup,
} from '../../shared/types';
import {
  AUCTION_FORMAT_PRESETS,
  computeTeamStrength,
  formatLakhs,
  getFormatLimits,
  getMinBidIncrementLakhs,
  getNextSteppedBidLakhs,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getTeamRestrictionCounts,
  isPlayerOverseas,
} from '../game/rules';
import { api } from '../utils/apiClient';
import {
  normalizeLanguage,
  SPEAKER_META,
} from '../game/commentaryEngine';
import { preloadActiveSetImages } from '../utils/playerImages';
import { soundEngine, type SoundCueType } from '../utils/soundEngine';
import { TeamCrest } from './TeamCrest';
import { AuctionStageCard } from './AuctionStageCard';
import { AuctionWorkbench } from './AuctionWorkbench';

interface AuctionArenaProps {
  room: AuctionRoom;
  serverClockOffsetMs: number;
  user: AuthUser;
  audioPrefs: LocalAudioPreferences;
  latestSoundCue: { cue: string; seq: number } | null;
  latestFxTier: { tier: '15cr' | '20cr' | '25cr'; seq: number } | null;
  onToggleMute: () => void;
  onToggleCommentary: () => void;
  onSelectVoiceBot: (bot: CommentarySpeakerId | 'auto') => void;
  onOpenSettings: () => void;
  onOpenDatabase: () => void;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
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
  onSelectVoiceBot,
  onOpenSettings,
  onOpenDatabase,
  onRoomUpdate,
  onLeaveRoom,
}: AuctionArenaProps) {
  const [bidError, setBidError] = useState<string | null>(null);
  const [busyBid, setBusyBid] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inspectedTeamId, setInspectedTeamId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'stage' | 'workbench'>('stage');
  const [shakeMode, setShakeMode] = useState<'none' | 'mild' | 'heavy'>('none');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastCelebratedSeq = useRef<number>(0);
  const lastSpokenCommentId = useRef<string | null>(null);
  const showCommentary = audioPrefs.showCommentary !== false;

  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
  const state = room.auctionState;
  const player = state.currentPlayer;
  const showPlayerStats = room.settings.showPlayerStatsDuringBidding !== false;
  const formatLimits = getFormatLimits(room.settings);
  const formatLabel =
    AUCTION_FORMAT_PRESETS[formatLimits.format]?.label ?? 'Mega Auction';

  useEffect(() => {
    if (room.players.length > 0) {
      preloadActiveSetImages(room.players, state.currentPlayerIndex);
    }
  }, [room.players, state.currentPlayerIndex]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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

  // Optional browser Web Speech readout + guest cue
  useEffect(() => {
    if (!showCommentary) {
      soundEngine.stopCommentarySpeech();
      return;
    }
    const topLine = room.commentary[0];
    if (!topLine || topLine.id === lastSpokenCommentId.current) return;
    lastSpokenCommentId.current = topLine.id;

    const lang = normalizeLanguage(room.settings.commentaryLanguage);
    const activeSpeaker: CommentarySpeakerId =
      audioPrefs.selectedVoiceBot && audioPrefs.selectedVoiceBot !== 'auto'
        ? audioPrefs.selectedVoiceBot
        : topLine.speaker;

    soundEngine.speakCommentary(
      topLine.id,
      topLine.text,
      activeSpeaker,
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

  const hasCurrentBid = state.highestBidderTeamId !== null && state.currentBidLakhs > 0;
  const nextSteppedBid = player
    ? getNextSteppedBidLakhs(state.currentBidLakhs, player.basePriceLakhs, hasCurrentBid)
    : 0;
  const activeStepIncrement = player
    ? getMinBidIncrementLakhs(
        hasCurrentBid ? state.currentBidLakhs : player.basePriceLakhs,
        player.basePriceLakhs,
      )
    : 5;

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

  async function handleToggleTarget(playerId: string) {
    try {
      const res = await api.updateTargets(room.code, { togglePlayerId: playerId });
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
    }
  }

  async function handleSaveAutoBidCap(capLakhs: number | null) {
    try {
      const res = await api.updateTargets(room.code, { autoBidCapLakhs: capLakhs });
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
    }
  }

  async function handleUpdateLineup(lineup: Partial<TeamLineup>) {
    try {
      const res = await api.updateLineup(room.code, lineup);
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
    }
  }

  // Keyboard shortcuts (B or Space = stepped bid, P = pass, M = mute)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (e.key.toLowerCase() === 'm') {
        onToggleMute();
      } else if (
        (e.key.toLowerCase() === 'b' || e.code === 'Space') &&
        myTeam &&
        player &&
        state.status === 'live' &&
        state.phase !== 'sold' &&
        state.phase !== 'unsold'
      ) {
        if (e.code === 'Space') e.preventDefault();
        if (state.highestBidderTeamId !== myTeam.id) {
          void submitBid(nextSteppedBid);
        }
      } else if (e.key.toLowerCase() === 'p' && myTeam && state.status === 'live') {
        void handlePass();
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

  const myCounts = useMemo(
    () => (myTeam ? getTeamRestrictionCounts(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );

  const myOverseasCount = useMemo(
    () =>
      myTeam
        ? room.purchases.filter((p) => p.teamId === myTeam.id && isPlayerOverseas(p.player)).length
        : 0,
    [myTeam, room.purchases],
  );

  const userTargets = useMemo(
    () => new Set(room.targetPlayerIdsByUser?.[user.id] ?? []),
    [room.targetPlayerIdsByUser, user.id],
  );
  const autoBidCapLakhs = room.autoBidCapLakhsByUser?.[user.id] ?? null;

  const containerShakeClass =
    shakeMode === 'heavy'
      ? 'animate-shake-heavy'
      : shakeMode === 'mild'
        ? 'animate-shake-mild'
        : '';

  function copyRoomCode() {
    const shareUrl = `${window.location.origin}/?room=${room.code}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  const bidButtonDisabled =
    !myTeam ||
    !player ||
    busyBid ||
    state.status !== 'live' ||
    state.phase === 'sold' ||
    state.phase === 'unsold' ||
    state.phase === 'rtm' ||
    state.highestBidderTeamId === myTeam.id;

  const isMyRtmEligible = Boolean(
    myTeam &&
      state.phase === 'rtm' &&
      state.rtmPending?.eligibleTeamIds.includes(myTeam.id),
  );

  async function handleRtmDecision(useRtm: boolean) {
    setBidError(null);
    setBusyBid(true);
    try {
      const res = await api.useRtm(room.code, useRtm);
      onRoomUpdate(res.room);
    } catch (err) {
      setBidError((err as Error).message);
    } finally {
      setBusyBid(false);
    }
  }

  return (
    <div className={`min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col ${containerShakeClass}`}>
      {/* BROADCAST TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-4">
        {/* Left: Exit + Room Code + Live Lot Readout */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Exit arena"
            className="p-2 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={copyRoomCode}
            title="Copy room invite link"
            className="px-2.5 py-1.5 rounded-lg bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/50 font-mono-tabular text-xs text-[#FAFAFA] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <span className="text-[#A1A1AA]">Room</span>
            <span className="font-bold text-[#D4AF37]">{room.code}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
            )}
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs font-mono-tabular whitespace-nowrap">
            <span
              className={`px-2 py-0.5 rounded font-semibold ${
                state.status === 'paused'
                  ? 'bg-zinc-800 text-zinc-300'
                  : 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              {state.status === 'paused' ? 'Paused' : 'Live'}
            </span>
            <span className="text-[#A1A1AA]">
              {formatLabel} · Lot {Math.min(state.currentPlayerIndex + 1, room.players.length)} of{' '}
              {room.players.length} · {room.purchases.length} sold
            </span>
          </div>
        </div>

        {/* Right: Single-Line Host & Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto">
          {isHost && (
            <>
              {state.status === 'live' ? (
                <button
                  type="button"
                  onClick={() => api.pauseAuction(room.code).then((r) => onRoomUpdate(r.room))}
                  aria-label="Pause auction"
                  className="h-9 px-3 rounded-lg bg-[#111114] hover:bg-[#1B1B20] border border-white/[0.08] text-xs font-semibold text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Pause</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => api.resumeAuction(room.code).then((r) => onRoomUpdate(r.room))}
                  aria-label="Resume auction"
                  className="h-9 px-3 rounded-lg bg-[#F5F2EB] hover:bg-white text-xs font-bold text-[#09090B] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span className="hidden md:inline">Resume</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => api.finishAuction(room.code).then((r) => onRoomUpdate(r.room))}
                aria-label="Open post-auction trade window"
                className="h-9 px-3 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/35 text-xs font-semibold text-rose-200 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Trade / End</span>
              </button>

              {!confirmRestart ? (
                <button
                  type="button"
                  onClick={() => setConfirmRestart(true)}
                  aria-label="Restart auction"
                  className="h-9 px-2.5 rounded-lg bg-[#111114] hover:bg-[#1B1B20] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 flex items-center gap-1 text-xs transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRestart(false);
                      api.restartAuction(room.code).then((r) => onRoomUpdate(r.room));
                    }}
                    className="h-9 px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="h-9 px-2 rounded-lg bg-zinc-800 text-xs text-zinc-300 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onOpenDatabase}
            aria-label="Open player database"
            className="h-9 px-2.5 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Pool</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={audioPrefs.muteAll ? 'Unmute sounds' : 'Mute sounds'}
            className="h-9 px-2.5 rounded-lg bg-[#111114] border border-white/[0.08] text-[#FAFAFA] shrink-0 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors"
          >
            {audioPrefs.muteAll ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" />
            )}
            <span className="hidden lg:inline">
              {audioPrefs.muteAll ? 'Sound: Off' : 'Sound: On'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open audio and commentary settings"
            className="h-9 px-2.5 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 flex items-center transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden sm:flex h-9 px-2.5 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 items-center transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden grid grid-cols-2 border-b border-white/[0.08] bg-[#09090B] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMobileTab('stage')}
          className={`py-2.5 ${
            mobileTab === 'stage' ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]' : 'text-[#A1A1AA]'
          }`}
        >
          Auction Stage
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('workbench')}
          className={`py-2.5 ${
            mobileTab === 'workbench'
              ? 'text-[#D4AF37] border-b-2 border-[#D4AF37]'
              : 'text-[#A1A1AA]'
          }`}
        >
          Feed · Teams · Targets
        </button>
      </div>

      {/* MAIN 2-COLUMN BROADCAST ARENA */}
      <main className="flex-1 max-w-[1520px] w-full mx-auto p-3 sm:p-5 grid lg:grid-cols-12 gap-4 lg:gap-5 pb-20 lg:pb-6 items-start">
        {/* LEFT COLUMN: VISUAL STAGE + NEXT TICKER + BIDDING CONSOLE */}
        <section
          className={`lg:col-span-7 min-w-0 flex flex-col gap-3.5 ${
            mobileTab === 'stage' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <AuctionStageCard
            room={room}
            player={player}
            serverClockOffsetMs={serverClockOffsetMs}
            showPlayerStats={showPlayerStats}
            isStarred={Boolean(player && userTargets.has(player.id))}
            autoBidCapLakhs={autoBidCapLakhs}
            onToggleStar={handleToggleTarget}
          />

          {/* BIDDING CONSOLE */}
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 sm:p-5 space-y-3.5">
            {bidError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-950/75 border border-rose-500/40 px-3.5 py-2 text-xs text-rose-200 flex items-center justify-between gap-2"
              >
                <span>{bidError}</span>
                <button type="button" onClick={() => setBidError(null)} aria-label="Dismiss error">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {isMyRtmEligible && state.rtmPending && (
              <div className="rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-bold text-[#F5E199]">
                    Right to Match (RTM) · {myTeam?.rtmRemaining ?? 0} Card(s) Left
                  </div>
                  <div className="text-[#FAFAFA] mt-0.5">
                    Match <span className="font-mono-tabular font-bold">{formatLakhs(state.rtmPending.amountLakhs)}</span> to sign {player?.name}?
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyBid}
                    onClick={() => handleRtmDecision(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] text-xs font-bold whitespace-nowrap"
                  >
                    Use RTM ({formatLakhs(state.rtmPending.amountLakhs)})
                  </button>
                  <button
                    type="button"
                    disabled={busyBid}
                    onClick={() => handleRtmDecision(false)}
                    className="px-3.5 py-2 rounded-lg bg-[#09090B] border border-white/[0.15] text-xs font-semibold text-zinc-200 whitespace-nowrap"
                  >
                    Skip
                  </button>
                </div>
              </div>
            )}

            {myTeam ? (
              <div className="grid sm:grid-cols-12 gap-4 items-center">
                {/* Left Franchise Telemetry + Step Rule + Pass */}
                <div className="sm:col-span-6 space-y-3 min-w-0">
                  <div className="rounded-xl bg-[#09090B] border border-[#D4AF37]/35 px-3.5 py-2.5 flex items-center gap-3">
                    <TeamCrest code={myTeam.code} color={myTeam.primaryColor} size={36} />
                    <div className="grid grid-cols-4 gap-2 flex-1 min-w-0 text-xs">
                      <div>
                        <div className="text-[10px] text-[#A1A1AA]">Purse</div>
                        <div className="font-mono-tabular font-bold text-[#FAFAFA]">
                          {formatLakhs(myTeam.purseLakhs)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#A1A1AA]">Squad</div>
                        <div className="font-mono-tabular font-bold text-[#FAFAFA]">
                          {myCounts?.squadCount ?? 0}/{formatLimits.maxSquadSize}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#A1A1AA]">OS</div>
                        <div className="font-mono-tabular font-bold text-[#FAFAFA]">
                          {myOverseasCount}/{formatLimits.maxOverseas}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#A1A1AA]">RTM</div>
                        <div className="font-mono-tabular font-bold text-[#E2C15A]">
                          {myTeam.rtmRemaining ?? formatLimits.rtmCards}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={
                        state.status !== 'live' ||
                        state.highestBidderTeamId === myTeam.id ||
                        myTeam.passedCurrentPlayer
                      }
                      onClick={handlePass}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#09090B] hover:bg-[#1B1B20] border border-white/[0.1] disabled:opacity-40 text-xs font-semibold text-[#FAFAFA] flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {myTeam.passedCurrentPlayer ? 'Passed' : 'Pass'}
                    </button>

                    <div className="rounded-lg bg-[#09090B] border border-white/[0.08] px-3 py-2 text-[11px] font-mono-tabular text-[#A1A1AA] whitespace-nowrap">
                      Step{' '}
                      <span className="font-bold text-[#E2C15A]">
                        +{formatLakhs(activeStepIncrement)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Primary Stepped Bid CTA */}
                <div className="sm:col-span-6 flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={bidButtonDisabled}
                    onClick={() => submitBid(nextSteppedBid)}
                    className="w-full min-h-[78px] px-6 py-3.5 rounded-xl bg-[#F5F2EB] hover:bg-white disabled:opacity-40 text-[#09090B] flex flex-col items-center justify-center transition-colors"
                  >
                    <span className="text-[11px] font-bold tracking-[0.14em] uppercase">
                      {state.highestBidderTeamId === myTeam.id
                        ? 'HOLDING HIGHEST BID'
                        : hasCurrentBid
                          ? `RAISE PADDLE (+${formatLakhs(activeStepIncrement)})`
                          : 'OPEN BID'}
                    </span>
                    <span className="font-mono-tabular text-2xl sm:text-[1.7rem] font-extrabold leading-tight mt-0.5">
                      {formatLakhs(nextSteppedBid)}
                    </span>
                  </button>
                  <p className="text-[11px] text-[#A1A1AA] text-center">
                    Press B or Space to bid · P to pass
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#A1A1AA] text-center py-3">
                Spectator mode — all 10 franchises are assigned.
              </p>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: 5-TAB STRATEGY WORKBENCH */}
        <div
          className={`lg:col-span-5 min-w-0 ${
            mobileTab === 'workbench' ? 'block' : 'hidden lg:block'
          }`}
        >
          <AuctionWorkbench
            room={room}
            myTeam={myTeam}
            userId={user.id}
            isHost={isHost}
            showCommentary={showCommentary}
            selectedVoiceBot={audioPrefs.selectedVoiceBot ?? 'kaushik'}
            commentaryVolume={audioPrefs.commentaryVolume}
            onSelectVoiceBot={onSelectVoiceBot}
            onToggleCommentary={onToggleCommentary}
            onOpenSettings={onOpenSettings}
            onInspectTeam={(tid) => setInspectedTeamId(tid)}
            onToggleTarget={handleToggleTarget}
            onSaveAutoBidCap={handleSaveAutoBidCap}
            onUpdateLineup={handleUpdateLineup}
          />
        </div>
      </main>

      {/* SLIM STICKY MOBILE BID BAR */}
      {myTeam && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#09090B]/95 border-t border-white/[0.1] px-3 py-2 flex items-center gap-2">
          <button
            type="button"
            disabled={bidButtonDisabled}
            onClick={() => submitBid(nextSteppedBid)}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#F5F2EB] disabled:opacity-40 text-[#09090B] font-extrabold text-sm font-mono-tabular whitespace-nowrap"
          >
            {state.highestBidderTeamId === myTeam.id
              ? `Leading (${formatLakhs(state.currentBidLakhs)})`
              : `${hasCurrentBid ? 'Raise Paddle' : 'Open Bid'} · ${formatLakhs(nextSteppedBid)}`}
          </button>

          <button
            type="button"
            disabled={
              state.status !== 'live' ||
              state.highestBidderTeamId === myTeam.id ||
              myTeam.passedCurrentPlayer
            }
            onClick={handlePass}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111114] border border-white/[0.1] disabled:opacity-40 text-[#FAFAFA] text-xs font-semibold whitespace-nowrap"
          >
            Pass
          </button>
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
          <div className="w-full max-w-lg rounded-2xl bg-[#111114] border border-white/[0.1] p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-3">
                <TeamCrest
                  code={inspectedTeam.code}
                  color={inspectedTeam.primaryColor}
                  size={38}
                />
                <div>
                  <h3 id="team-inspect-title" className="font-display text-xl font-bold text-[#FAFAFA]">
                    {inspectedTeam.name}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] font-mono-tabular">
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
                className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {inspectedStrength.purchases.length === 0 ? (
                <p className="text-sm text-[#A1A1AA] py-6 text-center">
                  No players bought yet.
                </p>
              ) : (
                inspectedStrength.purchases.map((pur) => (
                  <div
                    key={pur.id}
                    className="rounded-xl bg-[#09090B] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#FAFAFA] truncate">{pur.player.name}</p>
                      <p className="text-[#A1A1AA] font-mono-tabular">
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
