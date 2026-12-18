import { useEffect, useRef, useState } from 'react';
import {
  Database,
  LogIn,
  SlidersHorizontal,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  GameFormat,
} from '../../shared/types';
import { applyFormatPresetToSettings, GAME_FORMAT_PRESETS } from '../game/rules';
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
  onQuickSoloStart: (opts: { ownerName: string }) => Promise<void>;
  onCreateMultiplayer: (
    ownerName: string,
    roomName: string,
    privacy: 'private' | 'public',
  ) => Promise<void>;
  onJoinByCode: (ownerName: string, code: string) => Promise<void>;
  onImportSavedGame: (ownerName: string, snapshot: AuctionRoom) => Promise<void>;
  busy: boolean;
  errorMsg: string | null;
}

const FORMAT_LIST: GameFormat[] = ['mega_auction', 'impact_squad', 'quick_auction', 'playing_xi'];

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
  onImportSavedGame,
  busy,
  errorMsg,
}: HomeScreenProps) {
  const [ownerName, setOwnerName] = useState(user?.username ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private');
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    void onQuickSoloStart({ ownerName: validName });
  }

  function handleCreateAction() {
    const validName = requireValidOwnerName();
    if (!validName) return;
    void onCreateMultiplayer(
      validName,
      roomName.trim() || 'The Bidding Room',
      privacy,
    );
  }

  function handleJoinAction(code: string) {
    const validName = requireValidOwnerName();
    if (!validName) return;
    void onJoinByCode(validName, code);
  }

  async function handleFileLoad(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as AuctionRoom | { room?: AuctionRoom };
      const snapshot = 'teams' in parsed ? parsed : parsed.room;
      if (!snapshot || !Array.isArray(snapshot.teams)) {
        throw new Error('Invalid saved game JSON file.');
      }
      const validName = ownerName.trim().length >= 2 ? ownerName.trim() : snapshot.hostUsername || 'Owner';
      await onImportSavedGame(validName, snapshot);
    } catch (err) {
      setLocalError((err as Error).message);
    }
  }

  const activeFormat: GameFormat = draftSettings.gameFormat ?? 'mega_auction';

  function handleFormatChange(fmt: GameFormat) {
    const next = applyFormatPresetToSettings(draftSettings, fmt);
    onUpdateDraftSettings(next);
  }

  const activeFormatPreset = GAME_FORMAT_PRESETS[activeFormat];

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
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-6 lg:py-10">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              {activeFormatPreset.tagline}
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
              Outbid friends and rival franchise owners. Draft your XI, trade squads, and battle through a full IPL season.
            </p>

            {(errorMsg || localError) && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-500/30 px-4 py-3 text-sm text-rose-200 max-w-lg">
                {errorMsg || localError}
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

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileLoad}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/50 text-[#FAFAFA] font-medium text-xs sm:text-sm whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                Load Saved Game (.json)
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-[240px] sm:h-[300px] lg:h-[320px] w-full overflow-hidden rounded-2xl bg-[#09090B] flex justify-end select-none">
              <div className="relative h-full aspect-[459/650] max-w-full overflow-hidden">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-12-17_at_8.25.15_PM_e5a95c20.jpeg"
                  alt="Gold chess king outmaneuvering silver king representing auction strategy"
                  className="w-full h-auto -translate-y-[3%] opacity-90"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_14%_14%,#09090B_34%,transparent_64%)]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/65 via-30% to-transparent"
                />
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

      {/* Setup Card Below Hero */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-12 flex-1">
        <section className="rounded-[16px] bg-[#111114] border border-white/[0.08] p-5 sm:p-8 space-y-7">
          {/* Owner Name + Utility Actions */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-white/[0.08]">
            <div className="flex-1 max-w-md space-y-2">
              <label
                htmlFor="home-owner-name"
                className="text-sm font-semibold text-[#FAFAFA] flex items-center gap-1.5"
              >
                Franchise Owner Name
                <span className="text-[#D4AF37]">*</span>
              </label>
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
                  Enter your name to create or join a room, then choose your franchise inside.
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
                Settings
              </button>
            </div>
          </div>

          {/* Format & Online Multiplayer */}
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-5">
              {/* Game Format Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#A1A1AA]">Format</span>
                  <span className="text-[11px] font-mono-tabular text-[#D4AF37]">
                    {activeFormatPreset.tagline}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {FORMAT_LIST.map((fmt) => {
                    const preset = GAME_FORMAT_PRESETS[fmt];
                    const active = activeFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleFormatChange(fmt)}
                        className={`rounded-xl p-2.5 border text-left transition-colors ${
                          active
                            ? 'bg-[#D4AF37]/12 border-[#D4AF37] text-[#FAFAFA]'
                            : 'bg-[#09090B] border-white/[0.08] hover:border-white/20 text-[#A1A1AA]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#FAFAFA] whitespace-nowrap">
                          {preset.label}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#A1A1AA] mt-0.5">
                          ₹{preset.startingPurseLakhs / 100}Cr · {preset.maxSquadSize} ply
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-[#09090B] border border-white/[0.08] px-4 py-3.5 text-xs text-[#A1A1AA] leading-relaxed">
                Franchise selection, Pick Mode, Bid Timer, Commentary, Player Stats, and AI Opponents are configured inside the Auction Room Lobby before kickoff.
              </div>
            </div>

            {/* Right: Online Multiplayer */}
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
                          {r.code} · {r.humanCount}/10 Joined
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

      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 text-center text-xs text-[#A1A1AA]">
        Made with ❤️ · &ldquo;Purse khali ayina parledu, rival team purse bokka padithe chalu!&rdquo;
      </footer>
    </div>
  );
}
