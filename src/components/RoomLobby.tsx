import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Database,
  Download,
  MessageSquare,
  Play,
  Send,
  Settings,
  ShieldCheck,
  ShieldOff,
  Shuffle,
  Users,
} from 'lucide-react';
import type {
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  BotDifficulty,
  CommentaryIntensity,
  CommentaryLanguage,
  GameFormat,
  PickMode,
} from '../../shared/types';
import {
  getCommentaryBoothConfig,
  normalizeIntensity,
  normalizeLanguage,
} from '../game/commentaryEngine';
import { formatLakhs, GAME_FORMAT_PRESETS } from '../game/rules';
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

const DIFFICULTIES: BotDifficulty[] = ['easy', 'medium', 'hard', 'master'];
const FORMATS: GameFormat[] = ['mega_auction', 'impact_squad', 'quick_auction', 'playing_xi'];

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
  const [chatText, setChatText] = useState('');

  const isHost = room.hostUserId === user.id;
  const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id) ?? null;
  const shareUrl = `${window.location.origin}/?room=${room.code}`;

  const rule25On = room.settings.enable25CrCap === true;
  const rule15On = room.settings.enable15CrCap === true;
  const anyRuleOn = rule25On || rule15On;

  const activeBotDifficulty: BotDifficulty =
    room.settings.aiDifficulty ??
    room.teams.find((t) => t.botProfile)?.botProfile?.difficulty ??
    'medium';
  const activeLanguage = normalizeLanguage(room.settings.commentaryLanguage);
  const activeIntensity = normalizeIntensity(room.settings.commentaryIntensity, activeLanguage);
  const booth = getCommentaryBoothConfig(activeLanguage, activeIntensity);
  const showPlayerStats = room.settings.showPlayerStatsDuringBidding !== false;
  const soloBotCount = Math.min(9, Math.max(1, room.settings.soloBotCount ?? 9));

  function handleCopyLink() {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSaveRoomJson() {
    const blob = new Blob([JSON.stringify(room, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bidding_room_${room.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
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

  async function handleClaimRandomTeam() {
    const claimable = room.teams.filter(
      (t) => t.ownerType === 'empty' || (t.ownerType === 'bot' && isHost),
    );
    if (claimable.length === 0) {
      setError('No open franchise seats remaining.');
      return;
    }
    const pick = claimable[Math.floor(Math.random() * claimable.length)];
    await handleSelectTeam(pick.id);
  }

  async function handleSetRoomDifficulty(diff: BotDifficulty) {
    setError(null);
    try {
      const res = await api.setBotDifficulty(room.code, diff);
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
    if (!myTeam) {
      setError('Pick a franchise seat below (or click Random Team) before starting.');
      return;
    }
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

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    setError(null);
    try {
      const res = await api.sendChat(room.code, chatText.trim());
      setChatText('');
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const connectedHumans = room.members.filter((m) => m.connected);

  const ruleRows: {
    key: 'enable25CrCap' | 'enable15CrCap';
    limitKey: 'maxPlayers25CrPlus' | 'maxPlayers15CrPlus';
    inputId: string;
    label: string;
    hint: string;
    enabled: boolean;
    limitValue: number;
    maxLimit: number;
  }[] = [
    {
      key: 'enable25CrCap',
      limitKey: 'maxPlayers25CrPlus',
      inputId: 'cfg-25cr',
      label: '₹25 Cr+ Marquee Cap',
      hint: 'Optional limit on signings ≥ ₹25 Cr',
      enabled: rule25On,
      limitValue: room.settings.maxPlayers25CrPlus,
      maxLimit: 10,
    },
    {
      key: 'enable15CrCap',
      limitKey: 'maxPlayers15CrPlus',
      inputId: 'cfg-15cr',
      label: '₹15 Cr+ Core Cap',
      hint: 'Optional limit on signings ≥ ₹15 Cr',
      enabled: rule15On,
      limitValue: room.settings.maxPlayers15CrPlus,
      maxLimit: 15,
    },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <header className="border-b border-white/[0.08] bg-[#09090B]/95 px-3 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="p-2 rounded-xl bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] shrink-0 transition-colors"
            aria-label="Leave room lobby"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-[-0.03em] text-[#FAFAFA] leading-tight truncate">
              {room.name}
            </h1>
            <p className="text-[11px] sm:text-xs text-[#A1A1AA] mt-0.5 truncate">
              ROOM CODE: <span className="font-mono-tabular text-[#D4AF37] font-semibold">{room.code}</span> ·{' '}
              Owner: {user.username} · <span className="font-mono-tabular">{room.players.length}</span> Players
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={handleCopyLink}
            className="justify-center px-3 py-2 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/60 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />}
            {copied ? 'Copied Link' : 'Copy Link'}
          </button>

          <button
            type="button"
            onClick={handleSaveRoomJson}
            className="justify-center px-3 py-2 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Save .json
          </button>

          {isHost && (
            <button
              type="button"
              onClick={onOpenDatabase}
              className="justify-center px-3 py-2 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            >
              <Database className="w-3.5 h-3.5 text-[#D4AF37]" />
              Player Pool
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="justify-center px-3 py-2 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Settings
          </button>

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartAuction}
              className="col-span-2 sm:col-span-1 justify-center px-5 py-2.5 sm:py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-semibold text-sm whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              {room.settings.pickMode === 'draft' ? 'Start Draft' : 'Start Auction'}
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 lg:py-6 grid lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {error && (
          <div className="lg:col-span-12 rounded-lg bg-rose-950/60 border border-rose-800/70 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Left 8 cols: Toughness + 10 Franchises Selector */}
        <section className="lg:col-span-8 min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
                10 Franchise Seats
              </h2>
              <p className="text-xs text-zinc-400">
                {myTeam
                  ? `You own ${myTeam.name} (${myTeam.code}). Unclaimed seats auto-fill when the auction starts.`
                  : 'Choose your franchise below or click Random Team before starting.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClaimRandomTeam}
                className="px-3 py-1.5 rounded-xl bg-[#111114] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/15 text-xs font-semibold text-[#E2C15A] flex items-center gap-1.5 transition-colors"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Random Team
              </button>

              {isHost && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08]">
                  <span className="text-[11px] text-zinc-400 px-2">Room Toughness</span>
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleSetRoomDifficulty(d)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                        activeBotDifficulty === d
                          ? 'bg-[#D4AF37] text-[#09090B]'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {!myTeam && (
            <div className="rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/35 px-4 py-2.5 text-xs text-[#E2C15A] flex items-center justify-between gap-3">
              <span>No franchise selected yet. Claim any open seat or pick randomly.</span>
              <button
                type="button"
                onClick={handleClaimRandomTeam}
                className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#09090B] font-semibold whitespace-nowrap shrink-0"
              >
                Pick Random
              </button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {room.teams.map((team) => {
              const isMine = team.ownerType === 'human' && team.ownerUserId === user.id;
              const isTakenHuman = team.ownerType === 'human' && team.ownerUserId !== user.id;
              const canClaim = team.ownerType === 'empty' || (team.ownerType === 'bot' && isHost);

              return (
                <div
                  key={team.id}
                  style={{
                    borderTopColor: isMine ? '#D4AF37' : `${team.primaryColor}85`,
                  }}
                  className={`min-w-0 rounded-2xl p-4 border border-t-2 transition-all flex flex-col justify-between gap-3.5 ${
                    isMine
                      ? 'bg-[#15151A] border-white/[0.14]'
                      : 'bg-[#111114] border-white/[0.08] hover:border-white/[0.14]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <TeamCrest code={team.code} color={team.primaryColor} size={46} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tabular text-[11px] font-semibold tracking-wider text-zinc-400">
                            {team.code}
                          </span>
                          <span className="text-zinc-700">·</span>
                          <span className="font-mono-tabular text-xs font-semibold text-emerald-400">
                            {formatLakhs(team.purseLakhs)}
                          </span>
                          {room.settings.enableRtmCards !== false && (
                            <>
                              <span className="text-zinc-700">·</span>
                              <span className="font-mono-tabular text-[11px] font-semibold text-[#E2C15A]">
                                RTM {team.rtmCardsLeft ?? room.settings.rtmCardsPerTeam ?? 2}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display font-semibold text-sm leading-snug text-zinc-100 truncate mt-0.5">
                          {team.name}
                        </h3>
                      </div>
                    </div>

                    {isMine ? (
                      <span className="px-2 py-1 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[11px] font-semibold text-[#E2C15A] shrink-0">
                        Your Seat
                      </span>
                    ) : isTakenHuman ? (
                      <span className="text-xs font-medium text-zinc-300 flex items-center gap-1.5 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {team.ownerName}
                      </span>
                    ) : canClaim ? (
                      <button
                        type="button"
                        onClick={() => handleSelectTeam(team.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 hover:bg-[#D4AF37] hover:text-[#09090B] text-[#E2C15A] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        Claim Seat
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-zinc-400 shrink-0">
                        {team.ownerName}
                      </span>
                    )}
                  </div>

                  <div className="pt-3 border-t border-zinc-800/75 flex items-center justify-between gap-2 text-xs">
                    {team.ownerType === 'human' ? (
                      <div className="flex items-center justify-between w-full text-zinc-400">
                        <span className="truncate text-zinc-300 font-medium">{team.ownerName}</span>
                        <span className="font-mono-tabular text-[11px] text-emerald-400">
                          {team.connected ? 'Connected' : 'Reconnecting'}
                        </span>
                      </div>
                    ) : team.ownerType === 'bot' ? (
                      <div className="flex items-center justify-between w-full text-zinc-400">
                        <span className="truncate text-zinc-300 font-medium">{team.ownerName}</span>
                        <span className="font-mono-tabular text-[11px] text-emerald-400">
                          Ready
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between w-full text-zinc-400">
                        <span className="truncate">Available Franchise</span>
                        <span className="font-mono-tabular text-[11px] text-zinc-500">
                          Open Seat
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right 4 cols: In The Room, Room Rules, Chatter */}
        <aside className="lg:col-span-4 min-w-0 space-y-5">
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#FAFAFA] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              In The Room ({connectedHumans.length})
            </h2>
            <ul className="space-y-1.5">
              {room.members.map((m) => {
                const team = room.teams.find((t) => t.id === m.teamId);
                return (
                  <li
                    key={m.userId}
                    className="flex items-center justify-between text-xs py-2 border-b border-white/[0.06] last:border-0"
                  >
                    <span className="text-[#FAFAFA] font-medium truncate pr-2">
                      {m.username}{' '}
                      {m.isHost && <span className="text-[#E2C15A] text-[11px]">(Host)</span>}
                    </span>
                    <span className="text-[#A1A1AA] font-mono-tabular shrink-0">
                      {team ? team.code : 'Spectating'} ·{' '}
                      <span className={m.connected ? 'text-emerald-400' : 'text-zinc-500'}>
                        {m.connected ? 'Online' : 'Offline'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">Room Rules</h2>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {isHost ? 'Configure format, caps, trade window & timer.' : 'Synced live from host.'}
                </p>
              </div>

              <button
                type="button"
                disabled={!isHost}
                onClick={() =>
                  handleUpdateSettings({
                    enable25CrCap: !anyRuleOn,
                    enable15CrCap: !anyRuleOn,
                    enableFiveStarCap: false,
                    enableTwoStarCap: false,
                  })
                }
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60 ${
                  anyRuleOn
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A]'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                }`}
              >
                {anyRuleOn ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
                {anyRuleOn ? 'Caps ON' : 'Caps OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="cfg-format" className="block text-zinc-300 font-medium mb-1">
                  Format
                </label>
                <select
                  id="cfg-format"
                  disabled={!isHost}
                  value={room.settings.gameFormat ?? 'mega_auction'}
                  onChange={(e) => handleUpdateSettings({ gameFormat: e.target.value as GameFormat })}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  {FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {GAME_FORMAT_PRESETS[f].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="cfg-pickmode" className="block text-zinc-300 font-medium mb-1">
                  Pick Mode
                </label>
                <select
                  id="cfg-pickmode"
                  disabled={!isHost}
                  value={room.settings.pickMode ?? 'auction'}
                  onChange={(e) => handleUpdateSettings({ pickMode: e.target.value as PickMode })}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value="auction">Auction</option>
                  <option value="draft">Snake Draft</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-timer" className="block text-zinc-300 font-medium mb-1">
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
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value={5}>5 Seconds</option>
                  <option value={10}>10 Seconds</option>
                  <option value={15}>15 Seconds</option>
                  <option value={30}>30 Seconds</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-trade" className="block text-zinc-300 font-medium mb-1">
                  Trade Window
                </label>
                <select
                  id="cfg-trade"
                  disabled={!isHost}
                  value={room.settings.tradeWindowMinutes ?? 2}
                  onChange={(e) =>
                    handleUpdateSettings({
                      tradeWindowMinutes: Number(e.target.value) as 0 | 2 | 5 | 10,
                    })
                  }
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value={0}>Off</option>
                  <option value={2}>2 Minutes</option>
                  <option value={5}>5 Minutes</option>
                  <option value={10}>10 Minutes</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="cfg-lang" className="block text-zinc-300 font-medium mb-1">
                  Commentary
                </label>
                <select
                  id="cfg-lang"
                  disabled={!isHost}
                  value={activeLanguage}
                  onChange={(e) => {
                    const nextLang = e.target.value as CommentaryLanguage;
                    handleUpdateSettings({
                      commentaryLanguage: nextLang,
                      commentaryIntensity: normalizeIntensity(activeIntensity, nextLang),
                      commentaryCharacter: 'all',
                    });
                  }}
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value="telugu">Telugu</option>
                  <option value="hindi">Hindi</option>
                  <option value="indian_english">English</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-cmt-mode" className="block text-zinc-300 font-medium mb-1">
                  Commentary Mode
                </label>
                <select
                  id="cfg-cmt-mode"
                  disabled={!isHost}
                  value={activeIntensity}
                  onChange={(e) =>
                    handleUpdateSettings({
                      commentaryIntensity: normalizeIntensity(
                        e.target.value as CommentaryIntensity,
                        activeLanguage,
                      ),
                      commentaryCharacter: 'all',
                    })
                  }
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 px-2.5 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value="censored">Censored</option>
                  <option value="uncensored" disabled={!booth.supportsUncensored}>
                    Uncensored
                  </option>
                </select>
              </div>
            </div>

            {room.mode === 'solo' && (
              <div className="rounded-lg border border-zinc-800 bg-[#09090B] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200">Solo Opponents</span>
                  <span className="font-mono-tabular font-semibold text-[#D4AF37]">
                    {soloBotCount} {soloBotCount === 1 ? 'Opponent' : 'Opponents'}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Number of Opponent Franchises"
                  className="grid grid-cols-9 gap-1"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((count) => {
                    const active = soloBotCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        disabled={!isHost}
                        aria-label={`${count} opponent ${count === 1 ? 'franchise' : 'franchises'}`}
                        aria-pressed={active}
                        onClick={() => handleUpdateSettings({ soloBotCount: count })}
                        className={`min-h-[30px] rounded-md text-xs font-mono-tabular font-semibold transition-colors disabled:opacity-60 ${
                          active
                            ? 'bg-[#D4AF37] text-[#09090B]'
                            : 'bg-[#111114] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {count}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#09090B] p-3 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-zinc-200">Show Player Stats During Bidding</div>
                <div className="text-[11px] text-zinc-500">Career stats &amp; vs Spin/Pace splits on stage</div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={showPlayerStats}
                onChange={(e) => handleUpdateSettings({ showPlayerStatsDuringBidding: e.target.checked })}
                className="accent-[#D4AF37] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#09090B] p-3 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-zinc-200">Auto-Bid Ceiling</div>
                <div className="text-[11px] text-zinc-500">Allow managers to set max auto-bid limits</div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.settings.enableAutoBid !== false}
                onChange={(e) => handleUpdateSettings({ enableAutoBid: e.target.checked })}
                className="accent-[#D4AF37] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#09090B] p-3 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-zinc-200">Squad Weakness Assist</div>
                <div className="text-[11px] text-zinc-500">Show role coverage tracker during auction</div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.settings.enableWeaknessAssist !== false}
                onChange={(e) => handleUpdateSettings({ enableWeaknessAssist: e.target.checked })}
                className="accent-[#D4AF37] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#09090B] p-3 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-zinc-200">Unclaimed Seat Managers</div>
                <div className="text-[11px] text-zinc-500">Allow unclaimed franchises to contest live lots</div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={room.settings.aiManagersBid !== false}
                onChange={(e) => handleUpdateSettings({ aiManagersBid: e.target.checked })}
                className="accent-[#D4AF37] w-4 h-4"
              />
            </label>

            <div className="rounded-lg border border-zinc-800 bg-[#09090B] p-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-zinc-200">Right to Match (RTM) Cards</div>
                <div className="text-[10px] text-zinc-500">
                  Former franchise can match winning bids (with 1 final raise)
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id="cfg-rtm-cards"
                  aria-label="RTM cards per team"
                  type="number"
                  min={1}
                  max={5}
                  disabled={!isHost || room.settings.enableRtmCards === false}
                  value={room.settings.rtmCardsPerTeam ?? 2}
                  onChange={(e) =>
                    handleUpdateSettings({
                      rtmCardsPerTeam: Math.min(5, Math.max(1, Number(e.target.value) || 2)),
                    })
                  }
                  className="w-12 rounded bg-[#111114] border border-zinc-800 px-1.5 py-1 text-right font-mono-tabular text-xs disabled:opacity-40"
                />
                <button
                  type="button"
                  role="switch"
                  aria-label="Toggle Right to Match cards"
                  aria-checked={room.settings.enableRtmCards !== false}
                  disabled={!isHost}
                  onClick={() =>
                    handleUpdateSettings({
                      enableRtmCards: room.settings.enableRtmCards === false,
                    })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
                    room.settings.enableRtmCards !== false
                      ? 'bg-[#D4AF37] border-[#D4AF37]'
                      : 'bg-zinc-800 border-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                      room.settings.enableRtmCards !== false
                        ? 'translate-x-4 bg-[#09090B]'
                        : 'translate-x-0.5 bg-zinc-400'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {ruleRows.map((rule) => (
                <div
                  key={rule.key}
                  className="rounded-lg border border-zinc-800 bg-[#09090B] p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-zinc-200">{rule.label}</div>
                    <div className="text-[10px] text-zinc-500">{rule.hint}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      id={rule.inputId}
                      type="number"
                      min={0}
                      max={rule.maxLimit}
                      disabled={!isHost || !rule.enabled}
                      value={rule.limitValue}
                      onChange={(e) =>
                        handleUpdateSettings({
                          [rule.limitKey]: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-12 rounded bg-[#111114] border border-zinc-800 px-1.5 py-1 text-right font-mono-tabular text-xs disabled:opacity-40"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rule.enabled}
                      disabled={!isHost}
                      onClick={() => handleUpdateSettings({ [rule.key]: !rule.enabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
                        rule.enabled ? 'bg-[#D4AF37] border-[#D4AF37]' : 'bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                          rule.enabled ? 'translate-x-4 bg-[#09090B]' : 'translate-x-0.5 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Lobby Chatter */}
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#FAFAFA] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#D4AF37]" />
              Chatter
            </h2>

            <div className="h-36 overflow-y-auto rounded-xl bg-[#09090B] border border-white/[0.06] p-3 space-y-2 text-xs">
              {(room.chatMessages?.length ?? 0) === 0 ? (
                <p className="text-zinc-500 text-center py-8">
                  War room chat quiet. Drop a message to rivals...
                </p>
              ) : (
                room.chatMessages!.map((m) => (
                  <div key={m.id} className="leading-snug">
                    <span className="font-semibold text-[#D4AF37]">
                      {m.teamCode ? `[${m.teamCode}] ` : ''}
                      {m.username}:
                    </span>{' '}
                    <span className="text-zinc-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                maxLength={200}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Send message to room..."
                className="flex-1 min-w-0 h-9 rounded-xl bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none px-3 text-xs text-zinc-100"
              />
              <button
                type="submit"
                disabled={!chatText.trim()}
                aria-label="Send chat message"
                className="h-9 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-40 text-[#09090B] font-semibold text-xs flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </aside>
      </main>
    </div>
  );
}
