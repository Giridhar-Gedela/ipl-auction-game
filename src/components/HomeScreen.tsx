import { useEffect, useRef, useState } from 'react';
import { ArrowRight, LogIn, Users, Volume2, VolumeX } from 'lucide-react';
import type { AuthUser } from '../../shared/types';
import { api } from '../utils/apiClient';
import { BrandLogo } from './BrandLogo';

interface HomeScreenProps {
  user: AuthUser | null;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAuth: () => void;
  onQuickSoloStart: (ownerName: string) => Promise<void>;
  onCreateMultiplayer: (
    ownerName: string,
    roomName: string,
    privacy: 'private' | 'public',
  ) => Promise<void>;
  onJoinByCode: (ownerName: string, code: string) => Promise<void>;
  busy: boolean;
  errorMsg: string | null;
}

type EntryMode = 'solo' | 'host' | 'join';

export function HomeScreen({
  user,
  muted,
  onToggleMute,
  onOpenAuth,
  onQuickSoloStart,
  onCreateMultiplayer,
  onJoinByCode,
  busy,
  errorMsg,
}: HomeScreenProps) {
  const [mode, setMode] = useState<EntryMode>('solo');
  const [ownerName, setOwnerName] = useState(user?.username ?? '');
  const [nameError, setNameError] = useState<string | null>(null);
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
      setNameError('Enter your display name (at least 2 characters) to continue.');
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
    void onQuickSoloStart(validName);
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

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col">
      {/* Minimal Single-Row Header */}
      <header className="border-b border-white/[0.08] bg-[#09090B]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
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
              className="h-10 px-4 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/50 text-xs sm:text-sm font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4 text-[#D4AF37]" />
              <span>{user ? user.username : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Editorial 2-Column Hero */}
      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-6 lg:py-10">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#D4AF37]">
              10 Franchises · ₹120 Cr Purse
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
              Outbid friends or rival franchise owners in a live 10-team auction. Configure match rules, rivals, and squads inside the room.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-[240px] sm:h-[290px] lg:h-[310px] w-full overflow-hidden rounded-2xl bg-[#09090B] flex justify-end select-none">
              <div className="relative h-full aspect-[459/650] max-w-full overflow-hidden">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-12-17_at_8.25.15_PM_e5a95c20.jpeg"
                  alt="Gold chess king outmaneuvering silver king representing auction strategy"
                  referrerPolicy="no-referrer"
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

      {/* Modern Unified Room Launcher */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-12 flex-1">
        <section className="rounded-2xl bg-[#111114] border border-white/[0.08] p-6 sm:p-8 space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/50 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Top Bar: Display Name + Mode Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-white/[0.08]">
            <div className="w-full lg:max-w-sm space-y-1.5">
              <label
                htmlFor="home-owner-name"
                className="block text-xs font-medium text-[#A1A1AA]"
              >
                Franchise Manager Name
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
                placeholder="Enter your name (e.g. Virat)"
                className={`w-full h-11 rounded-xl bg-[#09090B] border px-4 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/55 focus:outline-none transition-colors ${
                  nameError
                    ? 'border-rose-500 focus:border-rose-400'
                    : 'border-white/[0.08] focus:border-[#D4AF37]'
                } disabled:opacity-70`}
              />
              {nameError && (
                <p role="alert" className="text-xs text-rose-400">
                  {nameError}
                </p>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Auction room mode"
              className="grid grid-cols-3 p-1 rounded-xl bg-[#09090B] border border-white/[0.08] gap-1 shrink-0"
            >
              {(
                [
                  { id: 'solo', label: 'Solo Arena' },
                  { id: 'host', label: 'Host Room' },
                  { id: 'join', label: 'Join Room' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMode(tab.id)}
                    className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#F5F2EB] text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Mode Content */}
          {mode === 'solo' && (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pt-1">
              <div className="space-y-2 max-w-xl">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FAFAFA] tracking-tight">
                  Compete against 9 AI franchise tables
                </h2>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  Pick your franchise in the lobby, tune squad rules and bid pace, then battle for 300 IPL players on a live clock.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#D4AF37] pt-1">
                  <span>10 Franchises</span>
                  <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                  <span>₹120 Cr Purse</span>
                  <span aria-hidden="true" className="text-[#A1A1AA]">·</span>
                  <span>Real IPL Valuations</span>
                </div>
              </div>

              <button
                type="button"
                data-start="true"
                disabled={busy}
                onClick={handleSoloAction}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-sm whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{busy ? 'Opening Room...' : 'Enter Solo Lobby'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {mode === 'host' && (
            <div className="space-y-5 pt-1">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-[#FAFAFA] tracking-tight">
                  Create a live multiplayer auction
                </h2>
                <p className="text-sm text-[#A1A1AA]">
                  Share the generated room code with friends—empty tables are seamlessly managed on start.
                </p>
              </div>

              <div className="grid sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-5 space-y-1.5">
                  <label htmlFor="mp-room-name" className="block text-xs font-medium text-[#A1A1AA]">
                    Room Title
                  </label>
                  <input
                    id="mp-room-name"
                    type="text"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Friday Mega Auction"
                    className="w-full h-11 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3.5 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1.5">
                  <span className="block text-xs font-medium text-[#A1A1AA]">Room Privacy</span>
                  <div className="grid grid-cols-2 p-1 rounded-xl bg-[#09090B] border border-white/[0.08] gap-1 h-11">
                    {(['private', 'public'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPrivacy(opt)}
                        className={`rounded-lg text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                          privacy === opt
                            ? 'bg-[#1D1D22] text-[#FAFAFA] border border-white/[0.12]'
                            : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreateAction}
                    className="w-full min-h-[44px] h-11 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-sm whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>{busy ? 'Creating...' : 'Host Room'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {mode === 'join' && (
            <div className="space-y-6 pt-1">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-[#FAFAFA] tracking-tight">
                  Join an active room
                </h2>
                <p className="text-sm text-[#A1A1AA]">
                  Enter a 6-character invite code or select an open public table below.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim()) handleJoinAction(joinCode.trim());
                }}
                className="flex flex-col sm:flex-row gap-3 max-w-xl"
              >
                <label htmlFor="join-room-code" className="sr-only">
                  Invite Code
                </label>
                <input
                  id="join-room-code"
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter invite code (e.g. CUZQEG)"
                  className="flex-1 min-w-0 h-11 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-4 text-sm font-mono-tabular uppercase tracking-wider text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                />
                <button
                  type="submit"
                  disabled={busy || !joinCode.trim()}
                  className="min-h-[44px] h-11 px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-45 text-[#09090B] font-bold text-sm whitespace-nowrap shrink-0 transition-colors"
                >
                  Join Table
                </button>
              </form>

              <div className="pt-5 border-t border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span className="font-medium inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Public Rooms
                  </span>
                  <span className="font-mono-tabular">{publicRooms.length} open</span>
                </div>

                {publicRooms.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA]/80 py-2">
                    No public rooms listed right now. Ask your host for a code or create a public room.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] max-h-40 overflow-y-auto">
                    {publicRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => handleJoinAction(r.code)}
                        className="w-full text-left py-3 px-3 hover:bg-white/[0.03] rounded-lg flex items-center justify-between text-xs transition-colors"
                      >
                        <span className="font-medium text-[#FAFAFA] truncate">{r.name}</span>
                        <span className="font-mono-tabular text-[#D4AF37] shrink-0 ml-3 whitespace-nowrap">
                          {r.code} · {r.humanCount} Players
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 text-center text-xs text-[#A1A1AA]">
        THE BIDDING ROOM · Every crore counts when the gavel falls.
      </footer>
    </div>
  );
}
