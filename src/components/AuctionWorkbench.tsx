import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquare,
  MessageSquareOff,
  Minus,
  Plus,
  Search,
  Settings,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AuctionRoom,
  CommentarySpeakerId,
  RoomTeam,
  TeamLineup,
} from '../../shared/types';
import {
  computeTeamWeakness,
  formatLakhs,
  getFormatLimits,
  getPlayerPhaseSummary,
  isPlayerOverseas,
  SET_LABELS,
} from '../game/rules';
import {
  getCommentaryBoothConfig,
  normalizeIntensity,
  normalizeLanguage,
  SPEAKER_META,
} from '../game/commentaryEngine';
import { VOICE_CLONE_BOTS } from '../config/characterVoices';
import { soundEngine } from '../utils/soundEngine';
import { TeamCrest } from './TeamCrest';

export type WorkbenchTab = 'feed' | 'teams' | 'weakness' | 'up_next' | 'my_squad';

interface AuctionWorkbenchProps {
  room: AuctionRoom;
  myTeam: RoomTeam | undefined;
  userId: string;
  isHost: boolean;
  showCommentary: boolean;
  selectedVoiceBot: CommentarySpeakerId | 'auto';
  commentaryVolume: number;
  onSelectVoiceBot: (bot: CommentarySpeakerId | 'auto') => void;
  onToggleCommentary: () => void;
  onOpenSettings: () => void;
  onInspectTeam: (teamId: string) => void;
  onToggleTarget: (playerId: string) => void;
  onSaveAutoBidCap: (capLakhs: number | null) => Promise<void>;
  onUpdateLineup?: (lineup: Partial<TeamLineup>) => Promise<void>;
}

function JerseyEmptySlot({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <div className="rounded-xl bg-[#09090B] border border-dashed border-white/[0.1] p-2.5 flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0 opacity-75">
        <path
          d="M11 6L14 8H18L21 6L26 10L23.5 14L21.5 12.8V26H10.5V12.8L8.5 14L6 10L11 6Z"
          fill={`${color}24`}
          stroke={color}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-[#A1A1AA] truncate">{label}</div>
        <div className="text-[10px] text-zinc-500">Empty slot</div>
      </div>
    </div>
  );
}

export function AuctionWorkbench({
  room,
  myTeam,
  userId,
  isHost,
  showCommentary,
  selectedVoiceBot,
  commentaryVolume,
  onSelectVoiceBot,
  onToggleCommentary,
  onOpenSettings,
  onInspectTeam,
  onToggleTarget,
  onSaveAutoBidCap,
}: AuctionWorkbenchProps) {
  const [tab, setTab] = useState<WorkbenchTab>('feed');
  const [upNextQuery, setUpNextQuery] = useState('');
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  useEffect(() => {
    return soundEngine.subscribeVoiceError((err) => {
      setVoiceError(err);
    });
  }, []);

  const activeTestBot: CommentarySpeakerId =
    selectedVoiceBot === 'auto' ? 'kaushik' : selectedVoiceBot;

  async function handleTestVoice() {
    if (testingVoice) return;
    setTestingVoice(true);
    setVoiceNotice(null);
    soundEngine.clearVoiceError();
    const botLabel =
      VOICE_CLONE_BOTS.find((b) => b.id === activeTestBot)?.label ?? activeTestBot;
    const result = await soundEngine.testVoice(activeTestBot, commentaryVolume);
    setTestingVoice(false);
    if (result.ok) {
      setVoiceNotice(`Played ${botLabel} cloned voice (HTTP ${result.status ?? 200})`);
    } else if (result.error) {
      setVoiceError(result.error);
    }
  }

  const serverCapLakhs = room.autoBidCapLakhsByUser?.[userId] ?? null;
  const [draftCapLakhs, setDraftCapLakhs] = useState<number>(serverCapLakhs ?? 250);
  const [savingCap, setSavingCap] = useState(false);

  const targetIds = useMemo(
    () => new Set(room.targetPlayerIdsByUser?.[userId] ?? []),
    [room.targetPlayerIdsByUser, userId],
  );

  // Ordered teams with user's team first
  const orderedTeams = useMemo(() => {
    const list = [...room.teams];
    if (!myTeam) return list;
    return list.sort((a, b) => (a.id === myTeam.id ? -1 : b.id === myTeam.id ? 1 : 0));
  }, [room.teams, myTeam]);

  // Unified activity feed combining recent bids, purchases, and commentary
  const lang = normalizeLanguage(room.settings.commentaryLanguage);
  const intensity = normalizeIntensity(room.settings.commentaryIntensity, lang);
  const booth = getCommentaryBoothConfig(lang, intensity);

  // Remaining players after current index for UP NEXT
  const upcomingPlayers = useMemo(() => {
    const start = room.auctionState.currentPlayerIndex + 1;
    const slice = room.players.slice(start);
    const q = upNextQuery.trim().toLowerCase();
    if (!q) return slice;
    return slice.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        (p.setName ?? '').toLowerCase().includes(q),
    );
  }, [room.players, room.auctionState.currentPlayerIndex, upNextQuery]);

  const myPurchases = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [room.purchases, myTeam],
  );

  const myWeakness = useMemo(
    () => (myTeam ? computeTeamWeakness(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );

  async function handleCommitCap(value: number | null) {
    setSavingCap(true);
    try {
      await onSaveAutoBidCap(value);
    } finally {
      setSavingCap(false);
    }
  }

  return (
    <aside className="rounded-2xl bg-[#111114] border border-white/[0.08] flex flex-col overflow-hidden h-[560px] lg:h-[676px]">
      {/* Tab Header */}
      <div
        role="tablist"
        aria-label="Auction workbench views"
        className="grid grid-cols-5 border-b border-white/[0.08] bg-[#0B0B0E] p-1.5 gap-1 shrink-0"
      >
        {(
          [
            { id: 'feed', label: 'FEED' },
            { id: 'teams', label: 'TEAMS' },
            { id: 'weakness', label: 'WEAKNESS' },
            { id: 'up_next', label: 'UP NEXT' },
            { id: 'my_squad', label: 'MY SQUAD' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-1.5 py-2 rounded-lg text-[11px] font-bold tracking-wide whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#F5F2EB] text-[#09090B]'
                  : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* FEED TAB */}
      {tab === 'feed' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-[#FAFAFA] truncate block">
                {selectedVoiceBot === 'auto'
                  ? booth.title
                  : selectedVoiceBot === 'kaushik'
                    ? 'Kaushik & Hanuma Vihari'
                    : SPEAKER_META[selectedVoiceBot]?.name ?? booth.title}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleCommentary}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                  showCommentary
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#E2C15A]'
                    : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA]'
                }`}
              >
                {showCommentary ? (
                  <MessageSquare className="w-3 h-3" />
                ) : (
                  <MessageSquareOff className="w-3 h-3" />
                )}
                {showCommentary ? 'Commentary On' : 'Muted'}
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Open commentary settings"
                  className="p-1.5 rounded-lg bg-[#09090B] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA]"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Commentator Voice Bot Selector + Test Voice Control */}
          <div className="px-4 py-2.5 border-b border-white/[0.06] bg-[#0B0B0E] space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#A1A1AA]">
                Commentator Voice Bot
              </span>
              <button
                type="button"
                disabled={testingVoice}
                onClick={handleTestVoice}
                className="px-2.5 py-1 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] disabled:opacity-60 text-[#09090B] text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {testingVoice ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Volume2 className="w-3 h-3" />
                )}
                {testingVoice ? 'Testing...' : 'Test Voice'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Select commentator voice bot">
              {VOICE_CLONE_BOTS.map((bot) => {
                const isSelected = selectedVoiceBot === bot.id;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setVoiceNotice(null);
                      onSelectVoiceBot(bot.id);
                    }}
                    title={`Select ${bot.label} (${bot.shortTag})`}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5E199]'
                        : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/20'
                    }`}
                  >
                    {bot.label}
                  </button>
                );
              })}
              <button
                type="button"
                role="radio"
                aria-checked={selectedVoiceBot === 'auto'}
                onClick={() => {
                  setVoiceNotice(null);
                  onSelectVoiceBot('auto');
                }}
                title="Match booth speaker automatically"
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  selectedVoiceBot === 'auto'
                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F5E199]'
                    : 'bg-[#09090B] border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/20'
                }`}
              >
                Auto
              </button>
            </div>

            {voiceNotice && !voiceError && (
              <p className="text-[11px] text-emerald-400">{voiceNotice}</p>
            )}

            {voiceError && (
              <div
                role="alert"
                className="rounded-lg bg-rose-950/75 border border-rose-500/40 px-2.5 py-1.5 text-[11px] text-rose-200 flex items-start justify-between gap-2"
              >
                <span className="flex items-start gap-1.5 min-w-0 break-words">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{voiceError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => soundEngine.clearVoiceError()}
                  aria-label="Dismiss voice error"
                  className="text-rose-300 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Latest Bids Ribbon */}
          <div className="border-b border-white/[0.06] bg-[#09090B]/60 px-4 py-2.5 shrink-0">
            <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mb-1.5">
              <span className="font-semibold text-[#FAFAFA]">Recent Bids</span>
              <span className="font-mono-tabular">{room.bids.length} total</span>
            </div>
            {room.bids.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]/75 py-1">No bids placed yet on this lot.</p>
            ) : (
              <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                {room.bids.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs gap-2 py-0.5"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-[#FAFAFA]">{b.teamCode}</span>
                      <span className="text-[#A1A1AA]"> · {b.playerName}</span>
                    </div>
                    <span className="font-mono-tabular font-semibold text-[#D4AF37] shrink-0">
                      {formatLakhs(b.amountLakhs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Feed & Commentary Stream */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {!showCommentary ? (
              <p className="text-xs text-[#A1A1AA] py-4 text-center">
                Live commentary is muted. Bids still appear above in real time.
              </p>
            ) : room.commentary.length === 0 ? (
              <p className="text-xs text-[#A1A1AA] py-8 text-center">
                Waiting for the next call to kick off commentary.
              </p>
            ) : (
              room.commentary.map((line) => {
                const effectiveSpeaker =
                  selectedVoiceBot !== 'auto' ? selectedVoiceBot : line.speaker;
                const meta = SPEAKER_META[effectiveSpeaker];
                const displayName =
                  selectedVoiceBot !== 'auto'
                    ? meta?.name || line.speakerName || 'Booth'
                    : line.speakerName || meta?.name || 'Booth';
                const initials = meta?.initials || displayName.slice(0, 2).toUpperCase();
                return (
                  <div
                    key={line.id}
                    className="rounded-xl bg-[#09090B]/90 border border-white/[0.06] p-3 flex items-start gap-2.5"
                  >
                    <div
                      aria-hidden="true"
                      className="w-7 h-7 rounded-lg bg-[#18181D] border border-white/[0.08] flex items-center justify-center shrink-0 font-display text-[11px] font-bold text-[#D4AF37]"
                    >
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#FAFAFA] truncate">{displayName}</span>
                        <span className="font-mono-tabular text-zinc-500 shrink-0">
                          {new Date(line.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1 leading-snug">{line.text}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TEAMS TAB */}
      {tab === 'teams' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {orderedTeams.map((team) => {
            const isMine = myTeam?.id === team.id;
            const isLeading = room.auctionState.highestBidderTeamId === team.id;
            const teamPurchases = room.purchases.filter((p) => p.teamId === team.id);
            const overseas = teamPurchases.filter((p) => isPlayerOverseas(p.player)).length;

            return (
              <button
                key={team.id}
                type="button"
                onClick={() => onInspectTeam(team.id)}
                className={`w-full text-left rounded-xl p-3 border transition-colors ${
                  isLeading
                    ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                    : isMine
                      ? 'bg-[#17171D] border-white/[0.16]'
                      : 'bg-[#09090B] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamCrest code={team.code} color={team.primaryColor} size={34} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#FAFAFA] truncate flex items-center gap-1">
                        <span>
                          {team.code} · {team.name} {isMine ? '(You)' : ''}
                        </span>
                        {team.ownerType === 'human' && team.connected && !team.isBotTakeover && (
                          <span className="text-[#D4AF37]" title="Active player">*</span>
                        )}
                        {(team.ownerType === 'bot' || team.isBotTakeover) && (
                          <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#A1A1AA] truncate">
                        {team.ownerType === 'human'
                          ? team.isBotTakeover
                            ? `${team.ownerName} (Bot)`
                            : team.ownerName
                          : `${team.code} Management`}
                        {team.passedCurrentPlayer ? ' · Passed' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-xs font-bold text-emerald-400">
                      {formatLakhs(team.purseLakhs)}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                      {teamPurchases.length}/{getFormatLimits(room.settings).maxSquadSize} · {overseas}/{getFormatLimits(room.settings).maxOverseas} OS
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* WEAKNESS TAB */}
      {tab === 'weakness' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {orderedTeams.map((team) => {
            const report = computeTeamWeakness(team.id, room.purchases);
            const squadCount = room.purchases.filter((p) => p.teamId === team.id).length;
            const isMine = myTeam?.id === team.id;

            return (
              <div
                key={team.id}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  isMine
                    ? 'bg-[#17171D] border-[#D4AF37]/45'
                    : 'bg-[#09090B] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TeamCrest code={team.code} color={team.primaryColor} size={26} />
                    <span className="text-xs font-bold text-[#FAFAFA] truncate">
                      {team.code}
                      {isMine ? ' (You)' : ''}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-xs text-[#A1A1AA] shrink-0">
                    {formatLakhs(team.purseLakhs)} · {squadCount}/{room.settings.maxSquadSize}
                  </span>
                </div>

                {/* 7-Bucket Grid matching reference screenshot */}
                <div className="grid grid-cols-4 gap-1.5">
                  {report.buckets.map((bucket) => {
                    const boxStyle =
                      bucket.status === 'filled'
                        ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                        : bucket.status === 'partial'
                          ? 'bg-[#F5F2EB] border-[#F5F2EB] text-[#09090B]'
                          : 'bg-rose-950/75 border-rose-500/40 text-rose-200';
                    return (
                      <div
                        key={bucket.key}
                        className={`rounded-md border px-2 py-1.5 ${boxStyle}`}
                      >
                        <div className="text-[10px] font-medium leading-tight truncate">
                          {bucket.label}
                        </div>
                        <div className="font-mono-tabular text-[11px] font-bold leading-tight mt-0.5">
                          {bucket.have}/{bucket.target}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[11px] text-[#A1A1AA] leading-snug">
                  {report.needs.length > 0
                    ? `Needs: ${report.needs.join(', ')}`
                    : 'Core positional balance covered'}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* UP NEXT TAB */}
      {tab === 'up_next' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Auto-Bid Limit Control Bar matching Biding_targets reference */}
          <div className="p-3 border-b border-white/[0.08] bg-[#0B0B0E] space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#A1A1AA] whitespace-nowrap">Bid for me up to</span>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-lg bg-[#09090B] border border-white/[0.1] overflow-hidden">
                  <button
                    type="button"
                    aria-label="Decrease auto-bid limit"
                    onClick={() => setDraftCapLakhs((prev) => Math.max(50, prev - 50))}
                    className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 font-mono-tabular text-xs font-bold text-[#FAFAFA] min-w-[64px] text-center">
                    {formatLakhs(draftCapLakhs)}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase auto-bid limit"
                    onClick={() => setDraftCapLakhs((prev) => Math.min(3000, prev + 50))}
                    className="h-8 w-8 flex items-center justify-center text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.04]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={savingCap}
                  onClick={() => handleCommitCap(draftCapLakhs)}
                  className="h-8 px-3 rounded-lg bg-[#F5F2EB] hover:bg-white text-[#09090B] text-xs font-bold whitespace-nowrap transition-colors"
                >
                  {serverCapLakhs === draftCapLakhs ? 'Saved' : 'Done'}
                </button>

                {serverCapLakhs !== null && (
                  <button
                    type="button"
                    disabled={savingCap}
                    onClick={() => handleCommitCap(null)}
                    className="h-8 px-2.5 rounded-lg bg-[#18181D] border border-white/[0.08] text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] whitespace-nowrap"
                  >
                    Off
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={upNextQuery}
                onChange={(e) => setUpNextQuery(e.target.value)}
                placeholder="Search upcoming lots or roles..."
                className="w-full h-9 rounded-lg bg-[#09090B] border border-white/[0.08] focus:border-[#D4AF37] focus:outline-none pl-8 pr-3 text-xs text-[#FAFAFA] placeholder:text-[#A1A1AA]/55"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
            {upcomingPlayers.length === 0 ? (
              <p className="text-xs text-[#A1A1AA] text-center py-8">
                No matching upcoming players remaining.
              </p>
            ) : (
              upcomingPlayers.slice(0, 60).map((pl, idx) => {
                const prevPl = idx > 0 ? upcomingPlayers[idx - 1] : null;
                const showSetHeader =
                  idx === 0 || (pl.setCode && pl.setCode !== prevPl?.setCode);
                const isStarred = targetIds.has(pl.id);
                const lotIndex = room.players.findIndex((p) => p.id === pl.id) + 1;

                return (
                  <div key={pl.id}>
                    {showSetHeader && pl.setCode && (
                      <div className="px-3.5 py-1.5 bg-[#0B0B0E] text-[10px] font-bold tracking-wider uppercase text-[#A1A1AA] border-b border-white/[0.06]">
                        {SET_LABELS[pl.setCode] ?? pl.category}
                      </div>
                    )}
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:bg-white/[0.02]">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-[11px] text-zinc-500 pt-0.5 w-6 shrink-0">
                          {lotIndex}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#FAFAFA] truncate">
                            {pl.name}
                          </div>
                          <div className="text-[11px] text-[#A1A1AA] truncate">
                            {getPlayerPhaseSummary(pl)} · {pl.role}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono-tabular text-[11px] text-[#A1A1AA]">
                          {pl.role === 'All-Rounder' ? (
                            <span>
                              Bat {pl.battingRating} · Bowl {pl.bowlingRating} ·{' '}
                              <span className="text-[#FAFAFA] font-bold">OVR {pl.overallRating}</span>
                            </span>
                          ) : (
                            <span className="text-[#FAFAFA] font-bold">OVR {pl.overallRating}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleTarget(pl.id)}
                          aria-label={isStarred ? `Unstar ${pl.name}` : `Star ${pl.name} as target`}
                          className={`p-1.5 rounded-lg border transition-colors ${
                            isStarred
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E2C15A]'
                              : 'border-white/[0.08] text-zinc-500 hover:text-[#FAFAFA]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MY SQUAD TAB */}
      {tab === 'my_squad' && (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {!myTeam ? (
            <p className="text-xs text-[#A1A1AA] text-center py-8">
              Spectator mode — claim a franchise in the lobby to manage a squad.
            </p>
          ) : (
            <>
              <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamCrest code={myTeam.code} color={myTeam.primaryColor} size={36} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#FAFAFA] truncate">{myTeam.name}</div>
                    <div className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                      {myPurchases.length}/{room.settings.maxSquadSize} Players ·{' '}
                      {myWeakness?.overseasCount ?? 0} Overseas
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-[#A1A1AA]">Purse Left</div>
                  <div className="font-mono-tabular text-sm font-bold text-emerald-400">
                    {formatLakhs(myTeam.purseLakhs)}
                  </div>
                </div>
              </div>

              {/* Empty Role Jersey Slots for Needs */}
              {myWeakness && myWeakness.needs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#A1A1AA]">
                    Open Tactical Slots
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {myWeakness.buckets
                      .filter((b) => b.have < b.target)
                      .map((b) => (
                        <JerseyEmptySlot
                          key={b.key}
                          color={myTeam.primaryColor}
                          label={`${b.label} (${b.have}/${b.target})`}
                        />
                      ))}
                  </div>
                </div>
              )}

              {/* Signed Players */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#A1A1AA]">
                  Signed Squad ({myPurchases.length})
                </div>
                {myPurchases.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA] py-4 text-center rounded-xl bg-[#09090B] border border-white/[0.06]">
                    No players signed yet. Raise your paddle on the stage!
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] rounded-xl bg-[#09090B] border border-white/[0.08] overflow-hidden">
                    {myPurchases.map((pur) => (
                      <div
                        key={pur.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#FAFAFA] truncate">
                            {pur.player.name}
                          </div>
                          <div className="text-[11px] text-[#A1A1AA] truncate">
                            {pur.player.role} · {pur.player.country} · OVR {pur.player.overallRating}
                          </div>
                        </div>
                        <span className="font-mono-tabular font-bold text-[#D4AF37] shrink-0">
                          {formatLakhs(pur.priceLakhs)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
