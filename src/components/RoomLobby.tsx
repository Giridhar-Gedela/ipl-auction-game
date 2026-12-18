import { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Database,
  Play,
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
  BotPersonality,
} from '../../shared/types';
import { BOT_PERSONALITY_META } from '../../shared/teams';
import { formatLakhs } from '../game/rules';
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

const PERSONALITIES: BotPersonality[] = ['taklu_uncle', 'panic_buyer', 'budget_miser', 'fanboy'];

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

  const rule25On = room.settings.enable25CrCap !== false;
  const rule15On = room.settings.enable15CrCap !== false;
  const rule2StarOn = room.settings.enableTwoStarCap !== false;
  const anyRuleOn = rule25On || rule15On || rule2StarOn;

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

  async function handleConfigureBot(
    teamId: string,
    ownerType: 'bot' | 'empty',
    personality?: BotPersonality,
    difficulty?: BotDifficulty,
  ) {
    setError(null);
    try {
      const res = await api.configureTeam(room.code, {
        teamId,
        ownerType,
        personality,
        difficulty,
      });
      onRoomUpdate(res.room);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleRandomizeBots() {
    setError(null);
    setBusy(true);
    try {
      let latestRoom = room;
      for (const team of room.teams) {
        if (team.ownerType !== 'human') {
          const randPers = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
          const res = await api.configureTeam(room.code, {
            teamId: team.id,
            ownerType: 'bot',
            personality: randPers,
            difficulty: team.botProfile?.difficulty ?? 'medium',
          });
          latestRoom = res.room;
        }
      }
      onRoomUpdate(latestRoom);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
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

  const ruleRows: {
    key: 'enable25CrCap' | 'enable15CrCap' | 'enableTwoStarCap';
    limitKey: 'maxPlayers25CrPlus' | 'maxPlayers15CrPlus' | 'maxTwoStarPlayers';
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
      hint: 'Limit marquee signings ≥ ₹25 Cr',
      enabled: rule25On,
      limitValue: room.settings.maxPlayers25CrPlus,
      maxLimit: 10,
    },
    {
      key: 'enable15CrCap',
      limitKey: 'maxPlayers15CrPlus',
      inputId: 'cfg-15cr',
      label: '₹15 Cr+ Core Cap',
      hint: 'Limit premium signings ≥ ₹15 Cr',
      enabled: rule15On,
      limitValue: room.settings.maxPlayers15CrPlus,
      maxLimit: 15,
    },
    {
      key: 'enableTwoStarCap',
      limitKey: 'maxTwoStarPlayers',
      inputId: 'cfg-2star',
      label: '2-Star Player Cap',
      hint: 'Limit 2★ players per squad',
      enabled: rule2StarOn,
      limitValue: room.settings.maxTwoStarPlayers,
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
              Code: <span className="font-mono-tabular text-[#D4AF37] font-semibold">{room.code}</span> ·{' '}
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
            {copied ? 'Copied Link' : 'Invite Link'}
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
            className={`justify-center px-3 py-2 rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/20 text-xs font-medium text-[#FAFAFA] whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
              !isHost ? '' : 'col-span-2 sm:col-span-1'
            }`}
          >
            <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Commentary & Audio
          </button>

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleStartAuction}
              className="col-span-2 sm:col-span-1 justify-center px-5 py-2.5 sm:py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-50 text-[#09090B] font-semibold text-sm whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Auction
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

        {/* Left 8 cols: 10 Franchises Selector */}
        <section className="lg:col-span-8 min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-zinc-100 tracking-tight">
                10 Franchise Seats
              </h2>
            </div>
            {isHost && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRandomizeBots}
                className="px-3.5 py-2 rounded-lg bg-[#141418] border border-zinc-800 hover:border-[#D4AF37]/60 text-xs font-medium text-zinc-200 whitespace-nowrap shrink-0 flex items-center gap-2 transition-colors"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#D4AF37]" />
                Fill & Randomize Bots
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {room.teams.map((team) => {
              const isMine = team.ownerType === 'human' && team.ownerUserId === user.id;
              const isTakenHuman = team.ownerType === 'human' && team.ownerUserId !== user.id;
              const personality = team.botProfile?.personality ?? 'taklu_uncle';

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
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tabular text-[11px] font-semibold tracking-wider text-zinc-400">
                            {team.code}
                          </span>
                          <span className="text-zinc-700">·</span>
                          <span className="font-mono-tabular text-xs font-semibold text-emerald-400">
                            {formatLakhs(team.purseLakhs)}
                          </span>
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
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectTeam(team.id)}
                        disabled={team.ownerType === 'bot' && !isHost}
                        className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 hover:bg-[#D4AF37] hover:text-[#09090B] disabled:opacity-35 text-[#E2C15A] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        Claim Seat
                      </button>
                    )}
                  </div>

                  {/* Seat Controller Footer */}
                  <div className="pt-3 border-t border-zinc-800/75 flex items-center justify-between gap-2 text-xs">
                    {team.ownerType === 'human' ? (
                      <div className="flex items-center justify-between w-full text-zinc-400">
                        <span className="truncate text-zinc-300 font-medium">{team.ownerName}</span>
                        <span className="font-mono-tabular text-[11px] text-emerald-400">
                          {team.connected ? 'Connected' : 'Reconnecting'}
                        </span>
                      </div>
                    ) : isHost ? (
                      <div className="flex items-center gap-2 w-full min-w-0">
                        <select
                          aria-label={`Assign controller for ${team.name}`}
                          value={team.ownerType === 'bot' ? `bot:${personality}` : 'empty'}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'empty') {
                              handleConfigureBot(team.id, 'empty');
                            } else {
                              const pers = val.replace('bot:', '') as BotPersonality;
                              handleConfigureBot(
                                team.id,
                                'bot',
                                pers,
                                team.botProfile?.difficulty ?? 'medium',
                              );
                            }
                          }}
                          className="flex-1 min-w-0 rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-2.5 py-1.5 text-xs text-zinc-200"
                        >
                          <option value="empty">Open for Human</option>
                          {PERSONALITIES.map((p) => (
                            <option key={p} value={`bot:${p}`}>
                              Bot · {BOT_PERSONALITY_META[p].label}
                            </option>
                          ))}
                        </select>

                        {team.ownerType === 'bot' && (
                          <select
                            aria-label={`Difficulty for ${team.name}`}
                            value={team.botProfile?.difficulty ?? 'medium'}
                            onChange={(e) =>
                              handleConfigureBot(
                                team.id,
                                'bot',
                                personality,
                                e.target.value as BotDifficulty,
                              )
                            }
                            className="shrink-0 rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-2.5 py-1.5 text-xs text-zinc-300"
                          >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                          </select>
                        )}
                      </div>
                    ) : (
                      <span className="text-zinc-400 flex items-center gap-1.5">
                        <Bot className="w-3.5 h-3.5 text-zinc-500" />
                        {team.ownerType === 'bot'
                          ? `${BOT_PERSONALITY_META[personality].label} (AI)`
                          : 'Open Seat — Click Claim Seat'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right 4 cols: Connected Owners & Host Rules Panel */}
        <aside className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:top-6">
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#FAFAFA] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#D4AF37]" />
                Connected Owners ({connectedHumans.length})
              </h2>
            </div>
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

          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FAFAFA]">
                  Auction Rules & Timer
                </h2>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {isHost
                    ? 'Toggle caps ON/OFF or tune limits before starting.'
                    : 'Synced live from host settings.'}
                </p>
              </div>

              <button
                type="button"
                disabled={!isHost}
                onClick={() =>
                  handleUpdateSettings({
                    enable25CrCap: !anyRuleOn,
                    enable15CrCap: !anyRuleOn,
                    enableTwoStarCap: !anyRuleOn,
                  })
                }
                aria-label={anyRuleOn ? 'Turn all auction rules off' : 'Turn all auction rules on'}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60 ${
                  anyRuleOn
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A] hover:bg-[#D4AF37]/25'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {anyRuleOn ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <ShieldOff className="w-3.5 h-3.5" />
                )}
                {anyRuleOn ? 'Rules ON' : 'Rules OFF'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="cfg-purse" className="block text-zinc-300 font-medium mb-1.5">
                  Starting Purse
                </label>
                <select
                  id="cfg-purse"
                  disabled={!isHost}
                  value={room.settings.startingPurseLakhs}
                  onChange={(e) =>
                    handleUpdateSettings({ startingPurseLakhs: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value={9000}>₹90 Crore</option>
                  <option value={10000}>₹100 Crore</option>
                  <option value={12000}>₹120 Crore</option>
                  <option value={15000}>₹150 Crore</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-timer" className="block text-zinc-300 font-medium mb-1.5">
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
                  className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-zinc-100 disabled:opacity-60"
                >
                  <option value={5}>5 Seconds</option>
                  <option value={10}>10 Seconds</option>
                  <option value={15}>15 Seconds</option>
                  <option value={30}>30 Seconds</option>
                </select>
              </div>
            </div>

            {/* Individual Host-Toggleable Rules */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300">Squad Restrictions</span>
                <span className="text-[11px] font-mono-tabular text-zinc-500">
                  {[rule25On, rule15On, rule2StarOn].filter(Boolean).length}/3 Active
                </span>
              </div>

              {ruleRows.map((rule) => (
                <div
                  key={rule.key}
                  className={`rounded-lg border p-3 transition-colors ${
                    rule.enabled
                      ? 'bg-[#09090B] border-zinc-800'
                      : 'bg-[#09090B]/50 border-zinc-800/50 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-200">{rule.label}</div>
                      <div className="text-[11px] text-zinc-500">{rule.hint}</div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={rule.enabled}
                      aria-label={`Toggle ${rule.label}`}
                      disabled={!isHost}
                      onClick={() => handleUpdateSettings({ [rule.key]: !rule.enabled })}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${
                        rule.enabled
                          ? 'bg-[#D4AF37] border-[#D4AF37]'
                          : 'bg-zinc-800 border-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                          rule.enabled
                            ? 'translate-x-4 bg-[#09090B]'
                            : 'translate-x-0.5 bg-zinc-400'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2 text-xs">
                    <label htmlFor={rule.inputId} className="text-[11px] text-zinc-400">
                      {rule.enabled ? 'Max allowed per team' : 'Rule disabled (no cap)'}
                    </label>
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
                      className="w-16 rounded-md bg-[#111114] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-2 py-1 text-right text-xs text-zinc-100 font-mono-tabular disabled:opacity-40"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Host-Only Pre-Game Stats Visibility Lock */}
            {(() => {
              const showStats = room.settings.showPlayerStatsDuringBidding !== false;
              const statsLocked = room.auctionState.status !== 'lobby';
              return (
                <div className="rounded-lg border border-zinc-800 bg-[#09090B] p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-200">
                      Show Player Stats During Bidding
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {statsLocked
                        ? 'Locked for this auction · Cannot change mid-game'
                        : 'Career CSV stats on stage · Locks once auction starts'}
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
              );
            })()}

            <div className="pt-1 border-t border-zinc-800/80 text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="cfg-bot-delay" className="text-zinc-300 font-medium">
                  Bot Thinking Pace
                </label>
                <span className="font-mono-tabular text-[11px] text-[#E2C15A]">
                  {room.settings.botThinkingDelayMs} ms
                </span>
              </div>
              <input
                id="cfg-bot-delay"
                type="range"
                min={600}
                max={2800}
                step={100}
                disabled={!isHost}
                value={room.settings.botThinkingDelayMs}
                onChange={(e) =>
                  handleUpdateSettings({ botThinkingDelayMs: Number(e.target.value) })
                }
                className="w-full accent-[#D4AF37] disabled:opacity-60"
              />
              <p className="text-[11px] text-zinc-500 mt-2">
                Set Order: M1 · BA1 · AL1 · WK1 · FA1 · SP1 · UBA–USP (Fresh non-repeating shuffle)
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
