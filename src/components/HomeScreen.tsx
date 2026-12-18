import { useEffect, useRef, useState } from 'react';
import {
  Database,
  LogIn,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AuctionSettings,
  AuthUser,
  BotDifficulty,
  CommentaryIntensity,
  CommentaryLanguage,
} from '../../shared/types';
import { normalizeIntensity, normalizeLanguage } from '../game/commentaryEngine';
import { api } from '../utils/apiClient';
import { BrandLogo } from './BrandLogo';

interface HomeScreenProps {
  user: AuthUser | null;
  muted: boolean;
  draftSettings: AuctionSettings;
  onUpdateDraftSettings: (partial: Partial<AuctionSettings>) => void;
  onToggleMute: () => void;
  onOpenAuth: () => void;
  onOpenDatabase: () => void;
  onOpenSettings: () => void;
  onQuickSoloStart: (opts: {
    ownerName: string;
    botCount: number;
    botDifficulty: BotDifficulty;
    randomPersonalities: boolean;
  }) => Promise<void>;
  onCreateMultiplayer: (
    ownerName: string,
    roomName: string,
    privacy: 'private' | 'public',
  ) => Promise<void>;
  onJoinByCode: (ownerName: string, code: string) => Promise<void>;
  busy: boolean;
  errorMsg: string | null;
}

const TIMER_OPTIONS: (5 | 10 | 15 | 30)[] = [5, 10, 15, 30];

export function HomeScreen({
  user,
  muted,
  draftSettings,
  onUpdateDraftSettings,
  onToggleMute,
  onOpenAuth,
  onOpenDatabase,
  onOpenSettings,
  onQuickSoloStart,
  onCreateMultiplayer,
  onJoinByCode,
  busy,
  errorMsg,
}: HomeScreenProps) {
  const [ownerName, setOwnerName] = useState(user?.username ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private');
  const [botCount, setBotCount] = useState(9);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [randomPersonalities, setRandomPersonalities] = useState(false);
  const [publicRooms, setPublicRooms] = useState<
    {
      code: string;
      name: string;
      hostUsername: string;
      status: string;
      humanCount: number;
      botCount: number;
    }[]
  >([]);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (user?.username) {
      setOwnerName(user.username);
      setNameError(null);
    }
  }, [user?.username]);

  useEffect(() => {
    api
      .getPublicRooms()
      .then((res) => setPublicRooms(res.rooms))
      .catch(() => {});
  }, []);

  function requireValidOwnerName(): string | null {
    const clean = ownerName.trim();
    if (clean.length < 2) {
      setNameError('Enter your owner name (at least 2 characters) before starting.');
      nameInputRef.current?.focus();
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return null;
    }
    setNameError(null);
    return clean;
  }

  function handleSoloAction() {
    const validName = requireValidOwnerName();
    if (!validName) return;
    void onQuickSoloStart({
      ownerName: validName,
      botCount,
      botDifficulty,
      randomPersonalities,
    });
  }

  function handleCreateAction() {
    const validName = requireValidOwnerName();
    if (!validName) return;
    void onCreateMultiplayer(validName, roomName.trim() || 'The Bidding Room', privacy);
  }

  function handleJoinAction(code: string) {
    const validName = requireValidOwnerName();
    if (!validName) return;
    void onJoinByCode(validName, code);
  }

  const activeLanguage = normalizeLanguage(draftSettings.commentaryLanguage);
  const activeIntensity = normalizeIntensity(draftSettings.commentaryIntensity, activeLanguage);

  function handleLanguageChange(lang: CommentaryLanguage) {
    onUpdateDraftSettings({
      commentaryLanguage: lang,
      commentaryIntensity: normalizeIntensity(activeIntensity, lang),
      commentaryCharacter: 'all',
    });
  }

  function handleIntensityChange(mode: CommentaryIntensity) {
    onUpdateDraftSettings({
      commentaryIntensity: normalizeIntensity(mode, activeLanguage),
      commentaryCharacter: 'all',
    });
  }

  const showStats = draftSettings.showPlayerStatsDuringBidding !== false;

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      {/* Minimal Single-Row Header */}
      <header className="border-b border-white/[0.08] bg-[#09090B]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <BrandLogo />

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute all sounds' : 'Mute all sounds'}
              className="w-10 h-10 rounded-xl bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/20 flex items-center justify-center transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenAuth}
              className="h-10 px-3.5 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/50 text-xs sm:text-sm font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4 text-[#D4AF37]" />
              <span>{user ? user.username : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Spacious 2-Column Hero */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 lg:py-14">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Minimal Typographic Proposition */}
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              10 FRANCHISES · ₹120 CR PURSE
            </p>

            <div className="space-y-2">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-[-0.03em] text-[#FAFAFA] leading-[1.03] text-balance">
                THE BIDDING ROOM
              </h1>
              <p className="text-sm sm:text-base font-medium text-[#D4AF37]">
                Make the smart move.
              </p>
            </div>

            <p className="text-sm sm:text-base text-[#A1A1AA] max-w-lg leading-relaxed">
              Outbid friends or AI owners. Build the smartest XI.
            </p>

            {errorMsg && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-500/30 px-4 py-3 text-sm text-rose-200 max-w-lg">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                disabled={busy}
                onClick={handleSoloAction}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
              >
                {busy ? 'Starting...' : 'Start Solo'}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleCreateAction}
                className="min-h-[44px] px-6 py-2.5 rounded-xl border border-white/[0.14] hover:border-white/30 bg-transparent disabled:opacity-50 text-[#FAFAFA] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
              >
                Create Room
              </button>
            </div>
          </div>

          {/* Right: Chess-Piece Strategy Visual Seamlessly Blended into #09090B */}
          <div className="lg:col-span-5">
            <div className="relative h-[280px] sm:h-[330px] lg:h-[360px] w-full overflow-hidden rounded-2xl bg-[#09090B] flex justify-end select-none">
              <div className="relative h-full aspect-[459/650] max-w-full overflow-hidden">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-12-17_at_8.25.15_PM_e5a95c20.jpeg"
                  alt="Gold chess king outmaneuvering silver king representing auction strategy"
                  className="w-full h-auto -translate-y-[3%] opacity-90"
                />
                {/* Top-left radial mask hiding original corner emblem completely */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_14%_14%,#09090B_34%,transparent_64%)]"
                />
                {/* Left-to-right seamless obsidian blend */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/65 via-30% to-transparent"
                />
                {/* Top & bottom fades keeping only chess pieces and chessboard */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent via-25% to-[#09090B]/40"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#09090B] to-transparent"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Single Clean Setup & Lobby Card Below Hero */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-12 flex-1">
        <section className="rounded-[16px] bg-[#111114] border border-white/[0.08] p-6 sm:p-8 space-y-7">
          {/* Owner Name + Utility Actions Row */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-7 border-b border-white/[0.08]">
            <div className="flex-1 max-w-md space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="home-owner-name"
                  className="text-sm font-semibold text-[#FAFAFA] flex items-center gap-1.5"
                >
                  Franchise Owner Name
                  <span className="text-[#D4AF37]">*</span>
                </label>
              </div>
              <input
                ref={nameInputRef}
                id="home-owner-name"
                type="text"
                maxLength={28}
                required
                disabled={Boolean(user && !user.isGuest)}
                value={ownerName}
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  if (nameError && e.target.value.trim().length >= 2) {
                    setNameError(null);
                  }
                }}
                placeholder="Enter your owner name..."
                className={`w-full h-11 rounded-xl bg-[#09090B] border px-3.5 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/60 focus:outline-none transition-colors ${
                  nameError
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-white/[0.08] focus:border-[#D4AF37]'
                } disabled:opacity-70`}
              />
              {nameError ? (
                <p role="alert" className="text-xs text-rose-400">
                  {nameError}
                </p>
              ) : (
                <p className="text-xs text-[#A1A1AA]">
                  Enter your name first before picking your IPL franchise.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenDatabase}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#09090B] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
                Player Pool
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#09090B] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Audio &amp; Voices
              </button>
            </div>
          </div>

          {/* Unified 2-Column Lobby Settings & Multiplayer Controls */}
          <div className="grid lg:grid-cols-12 gap-8">
            {/* Left: Lobby Settings & Solo AI Controls */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                  Lobby Settings
                </h2>
                <span className="text-xs font-mono-tabular text-[#D4AF37]">
                  {botCount + 1} Franchises Active
                </span>
              </div>

              {/* Timer, Mode & Language */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#A1A1AA]">Bid Timer</span>
                  <div
                    role="group"
                    aria-label="Bid Timer"
                    className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]"
                  >
                    {TIMER_OPTIONS.map((sec) => {
                      const active = draftSettings.timerSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onUpdateDraftSettings({ timerSeconds: sec })}
                          className={`min-h-[36px] rounded-lg text-xs font-mono-tabular font-semibold transition-colors ${
                            active
                              ? 'bg-[#D4AF37] text-[#09090B]'
                              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#A1A1AA]">Commentary Mode</span>
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <select
                      aria-label="Commentary Language"
                      value={activeLanguage}
                      onChange={(e) => handleLanguageChange(e.target.value as CommentaryLanguage)}
                      className="h-[44px] min-w-0 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-xs font-medium text-[#FAFAFA]"
                    >
                      <option value="telugu">Telugu</option>
                      <option value="hindi">Hindi</option>
                      <option value="indian_english">English</option>
                    </select>

                    <div
                      role="group"
                      aria-label="Commentary Mode"
                      className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]"
                    >
                      {(['censored', 'uncensored'] as CommentaryIntensity[]).map((mode) => {
                        const disabled =
                          mode === 'uncensored' && activeLanguage === 'indian_english';
                        const active = activeIntensity === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={disabled}
                            aria-pressed={active}
                            onClick={() => handleIntensityChange(mode)}
                            className={`px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors disabled:opacity-35 ${
                              active
                                ? 'bg-[#1A1A20] text-[#D4AF37] border border-[#D4AF37]/40'
                                : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                            }`}
                          >
                            {mode === 'censored' ? 'Censored' : 'Uncensored'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pre-Game Stats Toggle */}
              <button
                type="button"
                role="switch"
                aria-checked={showStats}
                onClick={() =>
                  onUpdateDraftSettings({ showPlayerStatsDuringBidding: !showStats })
                }
                className="w-full min-h-[48px] rounded-xl bg-[#09090B] border border-white/[0.08] hover:border-white/20 px-4 py-2.5 flex items-center justify-between gap-4 text-left transition-colors"
              >
                <div>
                  <div className="text-xs font-medium text-[#FAFAFA]">
                    Show Player Stats During Bidding
                  </div>
                  <div className="text-[11px] text-[#A1A1AA]">
                    Career stats on auction card (locks once auction starts)
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    showStats ? 'bg-[#D4AF37]' : 'bg-zinc-800'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full transition-transform ${
                      showStats ? 'translate-x-4 bg-[#09090B]' : 'translate-x-0 bg-zinc-400'
                    }`}
                  />
                </span>
              </button>

              {/* Solo AI Opponents */}
              <div className="pt-2 border-t border-white/[0.08] space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#A1A1AA]">Solo AI Opponents</span>
                    <span className="font-mono-tabular font-semibold text-[#D4AF37]">
                      {botCount} {botCount === 1 ? 'Bot' : 'Bots'}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Number of AI Bot Teams"
                    className="grid grid-cols-9 gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((count) => {
                      const active = botCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          aria-label={`${count} AI bot ${count === 1 ? 'team' : 'teams'}`}
                          aria-pressed={active}
                          onClick={() => setBotCount(count)}
                          className={`min-h-[38px] rounded-lg text-xs font-mono-tabular font-semibold transition-colors ${
                            active
                              ? 'bg-[#D4AF37] text-[#09090B]'
                              : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                          }`}
                        >
                          {count}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 items-center">
                  <div
                    role="group"
                    aria-label="Bot Difficulty"
                    className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08]"
                  >
                    {(['easy', 'medium', 'hard'] as const).map((level) => {
                      const active = botDifficulty === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setBotDifficulty(level)}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold capitalize transition-colors ${
                            active
                              ? 'bg-[#1A1A20] text-[#D4AF37] border border-[#D4AF37]/40'
                              : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={randomPersonalities}
                    onClick={() => setRandomPersonalities((prev) => !prev)}
                    className="min-h-[46px] rounded-xl bg-[#09090B] border border-white/[0.08] hover:border-white/20 px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <span className="text-xs font-medium text-[#FAFAFA]">
                      Random AI Traits
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        randomPersonalities ? 'bg-[#D4AF37]' : 'bg-zinc-800'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full transition-transform ${
                          randomPersonalities ? 'translate-x-4 bg-[#09090B]' : 'translate-x-0 bg-zinc-400'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Online Multiplayer Room Setup & Join */}
            <div className="lg:col-span-5 lg:border-l lg:border-white/[0.08] lg:pl-8 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                  Online Multiplayer
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Host a 10-team room or join with an invite code.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="mp-room-name"
                    className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                  >
                    Room Name
                  </label>
                  <input
                    id="mp-room-name"
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Night Mega Auction"
                    className="w-full h-10 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="mp-privacy"
                    className="block text-xs font-medium text-[#A1A1AA] mb-1.5"
                  >
                    Visibility
                  </label>
                  <select
                    id="mp-privacy"
                    value={privacy}
                    onChange={(e) => setPrivacy(e.target.value as 'private' | 'public')}
                    className="w-full h-10 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-sm text-[#FAFAFA]"
                  >
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleCreateAction}
                className="w-full min-h-[42px] rounded-xl border border-white/[0.14] hover:border-[#D4AF37]/60 bg-[#09090B] disabled:opacity-50 text-[#FAFAFA] font-semibold text-sm transition-colors"
              >
                Create Multiplayer Room
              </button>

              <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                <label htmlFor="join-room-code" className="block text-xs font-medium text-[#A1A1AA]">
                  Join Existing Room
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim()) handleJoinAction(joinCode.trim());
                  }}
                  className="flex gap-2"
                >
                  <input
                    id="join-room-code"
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Code (e.g. IPL92X)"
                    className="flex-1 min-w-0 h-10 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-sm font-mono-tabular uppercase tracking-wider text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                  />
                  <button
                    type="submit"
                    disabled={busy || !joinCode.trim()}
                    className="h-10 px-5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-white/[0.08] disabled:opacity-45 text-[#FAFAFA] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
                  >
                    Join
                  </button>
                </form>
              </div>

              {publicRooms.length > 0 && (
                <div className="pt-3 border-t border-white/[0.08] space-y-2">
                  <p className="text-xs font-medium text-[#A1A1AA]">Active Public Rooms</p>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {publicRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => handleJoinAction(r.code)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-[#09090B] hover:bg-[#18181D] border border-white/[0.08] flex items-center justify-between text-xs transition-colors"
                      >
                        <span className="font-medium text-[#FAFAFA] truncate">{r.name}</span>
                        <span className="font-mono-tabular text-[#D4AF37] shrink-0 ml-2">
                          {r.code} · {r.humanCount}H/{r.botCount}B
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Creative Telugu Footer */}
      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 text-center text-xs text-[#A1A1AA]">
        Made with ❤️ · &ldquo;Purse khali ayina parledu, rival team purse bokka padithe chalu!&rdquo;
      </footer>
    </div>
  );
}
