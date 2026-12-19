import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Lock,
  Play,
  Settings,
  Users,
} from 'lucide-react';
import type {
  AuctionFormat,
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  PlayMode,
} from '../../shared/types';
import {
  AUCTION_FORMAT_PRESETS,
  formatLakhs,
  getFormatLimits,
  PRIMARY_AUCTION_FORMATS,
} from '../game/rules';
import { api } from '../utils/apiClient';
import { TeamCrest } from './TeamCrest';

interface RoomLobbyProps {
  room: AuctionRoom;
  user: AuthUser;
  onRoomUpdate: (room: AuctionRoom) => void;
  onLeaveRoom: () => void;
  onOpenSettings: () => void;
  onOpenDatabase: () => void;
}

const FORMAT_LIST: AuctionFormat[] = PRIMARY_AUCTION_FORMATS;
const TRADE_DURATION_OPTIONS: (2 | 5 | 10)[] = [2, 5, 10];

export function RoomLobby({
  room,
  user,
  onRoomUpdate,
  onLeaveRoom,
  onOpenSettings,
  onOpenDatabase,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isHost = room.hostUserId === user.id;
  const shareUrl = `${window.location.origin}/?room=${room.code}`;

  const activeFormat: AuctionFormat = room.settings.auctionFormat ?? 'mega';
  const limits = getFormatLimits(room.settings);
  const activePlayMode: PlayMode = limits.playMode;
  const activePreset = AUCTION_FORMAT_PRESETS[activeFormat] ?? AUCTION_FORMAT_PRESETS.mega;
  const tradeMinutes = room.settings.tradeWindowMinutes ?? 5;
  const showStats = room.settings.showPlayerStatsDuringBidding !== false;
  const statsLocked = room.auctionState.status !== 'lobby';

  function handleCopyLink() {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSelectTeam(teamId: string) {
    setError(null);
    try {
      const res = await api.selectTeam(room.code, teamId);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleUpdateSettings(partial: Partial<AuctionSettings>) {
    setError(null);
    try {
      const res = await api.updateSettings(room.code, partial);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleStartAuction() {
    setError(null);
    setBusy(true);
    try {
      const res = await api.startAuction(room.code);
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const connectedHumans = room.members.filter((m) => m.connected);
  const claimedCount = room.teams.filter((t) => t.ownerType === 'human').length;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <header className="border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] flex items-center justify-center shrink-0 transition-colors"
              aria-label="Leave room lobby"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-xl font-extrabold tracking-[-0.03em] text-[#FAFAFA] leading-tight truncate">
                {room.name}
              </h1>
              <p className="text-[11px] text-[#A1A1AA] mt-0.5 truncate">
                Room <span className="font-mono-tabular text-[#D4AF37] font-semibold">{room.code}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono-tabular">{room.players.length}</span> Players
                <span className="hidden sm:inline">
                  <span aria-hidden="true"> · </span>
                  {activePreset.label}
                  <span aria-hidden="true"> · </span>
                  {activePlayMode === 'draft' ? 'Squad Draft' : 'Auction Mode'}
                </span>
              </p>
            </div>
          </div>

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartAuction}
              className="lg:hidden min-h-[40px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:pb-0">
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[38px] justify-center px-3 py-1.5 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/60 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />}
            {copied ? 'Copied' : 'Invite Link'}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={onOpenDatabase}
              className="min-h-[38px] justify-center px-3 py-1.5 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            >
              <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
              Player Pool
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[38px] justify-center px-3 py-1.5 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Audio
          </button>

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartAuction}
              className="hidden lg:flex min-h-[40px] justify-center px-5 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-bold text-sm whitespace-nowrap shrink-0 items-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {activePlayMode === 'draft' ? 'Start Squad Draft' : 'Start Auction'}
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 space-y-4">
        {error && (
          <div className="rounded-lg bg-rose-950/60 border border-rose-800/70 px-4 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Compact Connected Owners Strip */}
        <section className="rounded-xl bg-[#111114] border border-white/[0.08] px-3.5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-zinc-300 shrink-0">
            <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
            Owners ({connectedHumans.length})
          </span>
          <span aria-hidden="true" className="text-zinc-700 hidden sm:inline">|</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            {room.members.map((m) => {
              const team = room.teams.find((t) => t.id === m.teamId);
              return (
                <span key={m.userId} className="inline-flex items-center gap-1.5 text-zinc-200">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      m.connected ? 'bg-emerald-400' : 'bg-zinc-600'
                    }`}
                  />
                  <span className="font-medium truncate max-w-[140px]">{m.username}</span>
                  {m.isHost && <span className="text-[10px] text-[#E2C15A]">Host</span>}
                  {team && <span className="font-mono-tabular text-[10px] text-zinc-500">{team.code}</span>}
                </span>
              );
            })}
          </div>
        </section>

        <div className="grid lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Left 8 cols: Redesigned Clean Franchise Cards */}
          <section className="lg:col-span-8 min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h2 className="font-display text-lg font-bold text-zinc-100 tracking-tight">
                Select Your Franchise
              </h2>
              <span className="font-mono-tabular text-xs text-zinc-400">
                {claimedCount}/10 selected
              </span>
            </div>

            {/* Mobile 5×2 Compact Circular Franchise Grid */}
            <div className="grid grid-cols-5 gap-2 sm:hidden">
              {room.teams.map((team) => {
                const isMine = team.ownerType === 'human' && team.ownerUserId === user.id;
                const isTakenHuman = team.ownerType === 'human' && team.ownerUserId !== user.id;
                const shortCity = team.city.split(' ')[0];

                return (
                  <button
                    key={team.id}
                    type="button"
                    disabled={isTakenHuman || isMine}
                    onClick={() => handleSelectTeam(team.id)}
                    aria-label={`${team.name}${isMine ? ' (selected)' : isTakenHuman ? ' (taken)' : ''}`}
                    className={`rounded-xl py-2.5 px-1 border flex flex-col items-center justify-center gap-1.5 transition-all min-h-[78px] ${
                      isMine
                        ? 'bg-[#17171D] border-[#D4AF37] shadow-[0_0_0_1px_rgba(212,175,55,0.4)]'
                        : isTakenHuman
                          ? 'bg-[#0E0E12] border-white/[0.05] opacity-45 cursor-not-allowed'
                          : 'bg-[#111114] border-white/[0.08] active:bg-[#191920]'
                    }`}
                  >
                    <TeamCrest code={team.code} color={team.primaryColor} size={34} />
                    <span
                      className={`text-[10px] font-semibold leading-none truncate max-w-full ${
                        isMine ? 'text-[#E2C15A]' : 'text-zinc-200'
                      }`}
                    >
                      {shortCity}
                    </span>
                    {isTakenHuman && (
                      <span className="text-[9px] text-zinc-500 leading-none">Taken</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Desktop Clean Franchise Card Grid */}
            <div className="hidden sm:grid sm:grid-cols-2 gap-3">
              {room.teams.map((team) => {
                const isMine = team.ownerType === 'human' && team.ownerUserId === user.id;
                const isTakenHuman = team.ownerType === 'human' && team.ownerUserId !== user.id;

                return (
                  <button
                    key={team.id}
                    type="button"
                    disabled={isTakenHuman || isMine}
                    onClick={() => handleSelectTeam(team.id)}
                    style={{
                      borderLeftColor: isMine ? '#D4AF37' : team.primaryColor,
                    }}
                    className={`group text-left min-w-0 rounded-xl px-3.5 py-3 border border-l-[3px] transition-all flex items-center justify-between gap-3 ${
                      isMine
                        ? 'bg-[#17171D] border-[#D4AF37]/50 cursor-default'
                        : isTakenHuman
                          ? 'bg-[#0F0F13] border-white/[0.06] opacity-70 cursor-not-allowed'
                          : 'bg-[#111114] border-white/[0.08] hover:border-white/[0.22] hover:bg-[#15151A]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TeamCrest code={team.code} color={team.primaryColor} size={40} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[11px] font-bold tracking-wider text-zinc-300">
                            {team.code}
                          </span>
                          {activePlayMode === 'auction' && (
                            <>
                              <span aria-hidden="true" className="text-zinc-700">·</span>
                              <span className="font-mono-tabular text-[11px] font-semibold text-emerald-400">
                                {formatLakhs(activePreset.startingPurseLakhs)}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display font-semibold text-sm leading-tight text-zinc-100 truncate mt-0.5">
                          {team.name}
                        </h3>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isMine ? (
                        <span className="text-[11px] font-bold text-[#E2C15A] tracking-wide">
                          Yours
                        </span>
                      ) : isTakenHuman ? (
                        <span className="text-[11px] font-medium text-zinc-500">
                          Taken
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-zinc-300 group-hover:text-[#E2C15A] transition-colors">
                          Select
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right 4 cols: Compact Redesigned Settings */}
          <aside className="lg:col-span-4 min-w-0 lg:sticky lg:top-4">
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
                <h2 className="font-display text-sm font-bold text-[#FAFAFA]">
                  Room Settings
                </h2>
                <span className="text-[11px] text-zinc-500">
                  {isHost ? 'Host Controls' : 'Synced'}
                </span>
              </div>

              {/* Format Compact Segmented List */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-zinc-400">Format</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {FORMAT_LIST.map((fmtId) => {
                    const preset = AUCTION_FORMAT_PRESETS[fmtId];
                    const selected = activeFormat === fmtId;
                    const shortLabel =
                      fmtId === 'mega' ? 'Mega' : fmtId === 'playing_xi' ? 'Playing XI' : '16-Squad';
                    return (
                      <button
                        key={fmtId}
                        type="button"
                        disabled={!isHost}
                        onClick={() =>
                          handleUpdateSettings({
                            auctionFormat: fmtId,
                            playMode: preset.allowDraft ? activePlayMode : 'auction',
                          })
                        }
                        className={`rounded-lg py-2 px-2 border text-center transition-colors disabled:opacity-60 ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                            : 'bg-[#09090B] border-zinc-800 hover:border-zinc-700 text-zinc-400'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-none">{shortLabel}</div>
                        <div className="text-[10px] font-mono-tabular text-zinc-500 mt-1">
                          {preset.maxSquadSize}P · {preset.maxOverseas}OS
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-zinc-500">{activePreset.subtitle}</p>
              </div>

              {/* Play Mode Compact Toggle */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-400">Mode</span>
                  {!activePreset.allowDraft && (
                    <span className="text-[10px] text-zinc-500">Auction only in Mega</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleUpdateSettings({ playMode: 'auction' })}
                    className={`rounded-lg py-2 px-2.5 border text-xs font-semibold transition-colors disabled:opacity-60 ${
                      activePlayMode === 'auction'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                        : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    Auction Mode
                  </button>
                  <button
                    type="button"
                    disabled={!isHost || !activePreset.allowDraft}
                    onClick={() => handleUpdateSettings({ playMode: 'draft' })}
                    className={`rounded-lg py-2 px-2.5 border text-xs font-semibold transition-colors disabled:opacity-40 ${
                      activePlayMode === 'draft'
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                        : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    Squad Draft
                  </button>
                </div>
              </div>

              {/* Compact Auction-Only Controls (Format-Locked Purse + Editable Bid Timer) */}
              {activePlayMode === 'auction' && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium mb-1">
                      <span>Starting Purse</span>
                      <Lock className="w-3 h-3 text-zinc-500" aria-hidden="true" />
                    </div>
                    <div
                      data-testid="format-locked-purse"
                      className="rounded-lg bg-[#09090B] border border-zinc-800/80 px-2.5 py-1.5 flex items-center justify-between gap-1"
                    >
                      <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                        {formatLakhs(activePreset.startingPurseLakhs)}
                      </span>
                      <span className="text-[10px] text-zinc-500 truncate">Format</span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="cfg-timer" className="block text-[11px] text-zinc-400 font-medium mb-1">
                      Bid Timer
                    </label>
                    <select
                      id="cfg-timer"
                      disabled={!isHost}
                      value={room.settings.timerSeconds}
                      onChange={(e) =>
                        handleUpdateSettings({
                          timerSeconds: Number(e.target.value) as 5 | 10 | 15 | 30,
                        })
                      }
                      className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-2.5 py-1.5 text-xs text-zinc-100 disabled:opacity-60"
                    >
                      <option value={5}>5s</option>
                      <option value={10}>10s</option>
                      <option value={15}>15s</option>
                      <option value={30}>30s</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Post-Auction Trade Window Duration */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-zinc-400">
                  Trade Window Limit
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TRADE_DURATION_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      disabled={!isHost}
                      onClick={() => handleUpdateSettings({ tradeWindowMinutes: mins })}
                      className={`rounded-lg py-1.5 border text-xs font-mono-tabular font-semibold transition-colors disabled:opacity-60 ${
                        tradeMinutes === mins
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FAFAFA]'
                          : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-zinc-500">
                  Max 2 partner teams · 1-1 / 1-2 / 2-1 swaps{activePlayMode === 'auction' ? ' + leftover purse' : ''}
                </p>
              </div>

              {/* Compact Player Stats Toggle */}
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-200">Show Player Stats</div>
                  <div className="text-[10px] text-zinc-500">
                    {statsLocked ? 'Locked mid-game' : 'Locks once game starts'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showStats}
                  aria-label="Show Player Stats During Bidding"
                  disabled={!isHost || statsLocked}
                  onClick={() =>
                    handleUpdateSettings({ showPlayerStatsDuringBidding: !showStats })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
                    showStats
                      ? 'bg-[#D4AF37] border-[#D4AF37]'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                      showStats ? 'translate-x-4 bg-[#09090B]' : 'translate-x-0.5 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>

              <div className="text-[10px] text-zinc-500 pt-1.5 border-t border-white/[0.06] leading-relaxed">
                {activePlayMode === 'auction'
                  ? 'Mixed marquee & role-balanced sets · Former-team RTM enabled'
                  : 'Snake draft order · No bids, purse, or RTM'}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
