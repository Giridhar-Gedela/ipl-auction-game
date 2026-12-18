import { useEffect, useRef, useState } from 'react';
import { LogIn, Volume2, VolumeX } from 'lucide-react';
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
      setNameError('Enter your owner name (at least 2 characters) before continuing.');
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

      {/* Redesigned Streamlined Room Entry Layout */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pb-12 flex-1">
        <section className="rounded-[16px] bg-[#111114] border border-white/[0.08] p-6 sm:p-8 space-y-8">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/50 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {/* Step 01: Owner Identity */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-7 border-b border-white/[0.08]">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                01. Franchise Owner
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Enter your display name to launch a solo room, host multiplayer, or join by invite code.
              </p>
            </div>

            <div className="w-full lg:max-w-sm space-y-1.5">
              <label htmlFor="home-owner-name" className="sr-only">
                Franchise Owner Name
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
                className={`w-full h-11 rounded-xl bg-[#09090B] border px-4 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/60 focus:outline-none transition-colors ${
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
          </div>

          {/* Step 02 & 03: Solo vs Online Multiplayer */}
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Solo Table */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                  02. Solo Room
                </h2>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Open a private auction room against AI franchise owners. Configure your bid timer, commentary, rival difficulty, and player pool inside the lobby.
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[#A1A1AA] pt-1">
                  <span>10 Franchises</span>
                  <span aria-hidden="true">·</span>
                  <span>₹120 Cr Purse</span>
                  <span aria-hidden="true">·</span>
                  <span>In-Room Setup</span>
                </div>
              </div>

              <button
                type="button"
                data-start="true"
                disabled={busy}
                onClick={handleSoloAction}
                className="w-full sm:w-auto self-start min-h-[44px] px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
              >
                {busy ? 'Opening Room...' : 'Enter Solo Lobby'}
              </button>
            </div>

            {/* Online Multiplayer: Host or Join */}
            <div className="lg:col-span-7 lg:border-l lg:border-white/[0.08] lg:pl-8 space-y-6">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                  03. Online Multiplayer
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Host a live 10-team room for friends or join an active room with an invite code.
                </p>
              </div>

              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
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
                    className="w-full h-11 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3.5 text-sm text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                  />
                </div>

                <div className="sm:col-span-3">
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
                    className="w-full h-11 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-sm text-[#FAFAFA]"
                  >
                    <option value="private">Private</option>
                    <option value="public">Public</option>
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreateAction}
                    className="w-full h-11 px-4 rounded-xl border border-white/[0.14] hover:border-[#D4AF37]/70 bg-[#09090B] disabled:opacity-50 text-[#FAFAFA] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
                  >
                    Host Room
                  </button>
                </div>
              </div>

              <div className="pt-5 border-t border-white/[0.08] space-y-2.5">
                <label htmlFor="join-room-code" className="block text-xs font-medium text-[#A1A1AA]">
                  Join by Invite Code
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinCode.trim()) handleJoinAction(joinCode.trim());
                  }}
                  className="flex gap-2.5"
                >
                  <input
                    id="join-room-code"
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Enter room code (e.g. IPL92X)"
                    className="flex-1 min-w-0 h-11 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3.5 text-sm font-mono-tabular uppercase tracking-wider text-[#FAFAFA] placeholder:text-[#A1A1AA]/50"
                  />
                  <button
                    type="submit"
                    disabled={busy || !joinCode.trim()}
                    className="h-11 px-6 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-white/[0.08] disabled:opacity-45 text-[#FAFAFA] font-semibold text-sm whitespace-nowrap shrink-0 transition-colors"
                  >
                    Join
                  </button>
                </form>
              </div>

              {publicRooms.length > 0 && (
                <div className="pt-4 border-t border-white/[0.08] space-y-2">
                  <p className="text-xs font-medium text-[#A1A1AA]">Active Public Rooms</p>
                  <div className="divide-y divide-white/[0.06] max-h-32 overflow-y-auto">
                    {publicRooms.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => handleJoinAction(r.code)}
                        className="w-full text-left py-2.5 px-2 hover:bg-white/[0.03] rounded-lg flex items-center justify-between text-xs transition-colors"
                      >
                        <span className="font-medium text-[#FAFAFA] truncate">{r.name}</span>
                        <span className="font-mono-tabular text-[#D4AF37] shrink-0 ml-3 whitespace-nowrap">
                          {r.code} · {r.humanCount}H / {r.botCount}B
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

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 text-center text-xs text-[#A1A1AA]">
        Made with ❤️ · &ldquo;Purse khali ayina parledu, rival team purse bokka padithe chalu!&rdquo;
      </footer>
    </div>
  );
}
