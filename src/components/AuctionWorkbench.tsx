import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Gavel,
  MessageSquare,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  AuctionRoom,
  BidRecord,
  PurchaseRecord,
  RoomTeam,
  TeamLineup,
} from '../../shared/types';
import {
  computeTeamWeakness,
  formatLakhs,
  getFormatLimits,
  isPlayerOverseas,
} from '../game/rules';
import { AuctionChatComposer, ChatMessageItem } from './AuctionChatPanel';
import { OverseasFlightIcon, RoleIcon } from './RoleIcon';
import { TeamCrest } from './TeamCrest';

export type WorkbenchTab = 'feed' | 'teams' | 'weakness' | 'my_squad';

interface AuctionWorkbenchProps {
  room: AuctionRoom;
  myTeam: RoomTeam | undefined;
  userId: string;
  isHost: boolean;
  activeTab?: WorkbenchTab;
  onTabChange?: (tab: WorkbenchTab) => void;
  onRoomUpdate: (room: AuctionRoom) => void;
  onInspectTeam: (teamId: string) => void;
  onUpdateLineup?: (lineup: Partial<TeamLineup>) => Promise<void>;
}

type AuctionUpdateItem =
  | { kind: 'bid'; key: string; ts: number; data: BidRecord }
  | { kind: 'sold'; key: string; ts: number; data: PurchaseRecord };

function PlayerHeadJerseyIcon({
  color,
  filled = false,
  size = 28,
}: {
  color: string;
  filled?: boolean;
  size?: number;
}) {
  const stroke = filled ? color : '#71717A';
  const fillBody = filled ? `${color}38` : `${color}12`;
  const fillHead = filled ? '#E4E4E7' : 'none';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 34"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Player Head */}
      <circle
        cx="16"
        cy="7.5"
        r="4.2"
        fill={fillHead}
        stroke={stroke}
        strokeWidth="1.4"
      />
      {/* Jersey Shirt */}
      <path
        d="M11.2 13L14 14.8H18L20.8 13L26 16.5L23.6 20.4L21.5 19.2V30.5H10.5V19.2L8.4 20.4L6 16.5L11.2 13Z"
        fill={fillBody}
        stroke={stroke}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Collar detail */}
      <path
        d="M13.6 14.6L16 17L18.4 14.6"
        stroke={stroke}
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function JerseyEmptySlot({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <div className="rounded-xl bg-[#09090B] border border-dashed border-white/[0.12] p-2.5 flex items-center gap-2.5">
      <PlayerHeadJerseyIcon color={color} filled={false} size={30} />
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-[#FAFAFA] truncate">{label}</div>
        <div className="text-[10px] text-zinc-500">Empty slot</div>
      </div>
    </div>
  );
}

export function AuctionWorkbench({
  room,
  myTeam,
  activeTab,
  onTabChange,
  onRoomUpdate,
  onInspectTeam,
}: AuctionWorkbenchProps) {
  const [internalTab, setInternalTab] = useState<WorkbenchTab>('feed');
  const tab = activeTab ?? internalTab;
  const setTab = (next: WorkbenchTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };

  // Separated into two clean views: Auction Updates (bids + sold in ONE area) vs Room Chat
  const [feedSection, setFeedSection] = useState<'updates' | 'chat'>('updates');
  const updatesEndRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const teamById = useMemo(() => {
    const map = new Map<string, RoomTeam>();
    for (const t of room.teams) map.set(t.id, t);
    return map;
  }, [room.teams]);

  const orderedTeams = useMemo(() => {
    const list = [...room.teams];
    if (!myTeam) return list;
    return list.sort((a, b) => (a.id === myTeam.id ? -1 : b.id === myTeam.id ? 1 : 0));
  }, [room.teams, myTeam]);

  // Unified Bids + Sold timeline (no separate Bids vs Sold filters)
  const auctionUpdates = useMemo<AuctionUpdateItem[]>(() => {
    const items: AuctionUpdateItem[] = [];
    for (const b of room.bids.slice(0, 45)) {
      items.push({ kind: 'bid', key: `bid-${b.id}`, ts: b.createdAt, data: b });
    }
    for (const p of room.purchases.slice(-30)) {
      items.push({ kind: 'sold', key: `sold-${p.id}`, ts: p.purchasedAt, data: p });
    }
    items.sort((a, b) => a.ts - b.ts);
    return items.slice(-70);
  }, [room.bids, room.purchases]);

  const chatMessages = useMemo(
    () => (room.chatMessages ?? []).slice(-80),
    [room.chatMessages],
  );

  useEffect(() => {
    if (tab !== 'feed') return;
    if (feedSection === 'updates') {
      updatesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [auctionUpdates.length, chatMessages.length, feedSection, tab]);

  const myPurchases = useMemo(
    () => (myTeam ? room.purchases.filter((p) => p.teamId === myTeam.id) : []),
    [room.purchases, myTeam],
  );

  const myWeakness = useMemo(
    () => (myTeam ? computeTeamWeakness(myTeam.id, room.purchases) : null),
    [myTeam, room.purchases],
  );

  const activeLotDropouts = useMemo(() => {
    const activeId = room.auctionState.currentPlayer?.id;
    return (room.auctionState.dropoutFeed ?? []).filter(
      (entry) => !activeId || entry.playerId === activeId,
    );
  }, [room.auctionState.dropoutFeed, room.auctionState.currentPlayer?.id]);

  const chatCount = chatMessages.length;

  return (
    <aside className="rounded-2xl bg-[#111114] border border-white/[0.08] flex flex-col overflow-hidden h-[calc(100dvh-165px)] min-h-[440px] max-h-[760px] lg:h-[calc(100dvh-88px)] lg:max-h-[840px]">
      {/* Clean 4-Tab Workbench Bar (Pool moved to top header icon symbol) */}
      <div
        role="tablist"
        aria-label="Auction workbench views"
        className="grid grid-cols-4 border-b border-white/[0.08] bg-[#0B0B0E] p-1 gap-1 shrink-0"
      >
        {(
          [
            { id: 'feed', label: 'Feed', icon: MessageSquare, badge: chatCount > 0 ? chatCount : undefined },
            { id: 'my_squad', label: 'Squad', icon: Briefcase, badge: myPurchases.length > 0 ? myPurchases.length : undefined },
            { id: 'teams', label: 'Teams', icon: Users },
            { id: 'weakness', label: 'Balance', icon: ShieldCheck },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[#D4AF37]/18 text-[#F2D578] border border-[#D4AF37]/45'
                  : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {'badge' in item && item.badge !== undefined && (
                <span className="hidden sm:inline font-mono-tabular text-[10px] opacity-80">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* FEED TAB: Cleanly Separated into Live Updates (Bids + Sold in ONE area) & Room Chat */}
      {tab === 'feed' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Minimal 2-Way Toggle — No Settings button, No separate Bids/Sold buttons */}
          <div className="px-3 py-2 border-b border-white/[0.06] bg-[#0D0D11] shrink-0">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#09090B] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setFeedSection('updates')}
                className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  feedSection === 'updates'
                    ? 'bg-[#F5F2EB] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>Updates</span>
                <span className="font-mono-tabular text-[10px] opacity-70">
                  {room.purchases.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFeedSection('chat')}
                className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  feedSection === 'chat'
                    ? 'bg-[#F5F2EB] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat</span>
                {chatCount > 0 && (
                  <span className="font-mono-tabular text-[10px] opacity-75">
                    {chatCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {feedSection === 'updates' ? (
            <>
              {/* Active Lot Status Strip */}
              {room.auctionState.lastEventMessage && (
                <div className="px-3.5 py-1.5 border-b border-white/[0.06] bg-[#09090B] text-[11px] text-[#E2C15A] font-medium flex items-center gap-2 shrink-0">
                  <Gavel className="w-3 h-3 shrink-0" />
                  <span className="truncate">{room.auctionState.lastEventMessage}</span>
                </div>
              )}

              {/* Franchise Exit Tags for Active Lot */}
              {activeLotDropouts.length > 0 && (
                <div
                  data-testid="auction-dropout-feed"
                  className="border-b border-white/[0.06] bg-[#0B0B0E]/80 px-3 py-1.5 shrink-0 flex flex-wrap items-center gap-1.5"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mr-0.5">
                    Exits
                  </span>
                  {activeLotDropouts.slice(0, 8).map((entry) => (
                    <span
                      key={entry.id}
                      className="inline-flex items-center gap-1 rounded border border-white/[0.07] bg-[#141418] px-1.5 py-0.5 text-[10px] text-[#A1A1AA]"
                    >
                      <span className="font-mono-tabular font-bold text-[#FAFAFA]">
                        {entry.teamCode}
                      </span>
                      <span aria-hidden="true" className="text-zinc-600">·</span>
                      <span>{entry.tag}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Combined Bids + SOLD Celebration Stream */}
              <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2 min-h-0">
                {auctionUpdates.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-1.5">
                    <Gavel className="w-6 h-6 text-zinc-600" />
                    <p className="text-xs font-medium text-zinc-300">
                      Live bids and sold hammers appear together here.
                    </p>
                  </div>
                ) : (
                  auctionUpdates.map((item) => {
                    if (item.kind === 'bid') {
                      const b = item.data;
                      const bidTeam = teamById.get(b.teamId);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg bg-[#0B0B0F]/60 border border-white/[0.04]"
                        >
                          <Gavel className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span
                            style={{ backgroundColor: bidTeam?.primaryColor ?? '#3F3F46' }}
                            className="w-4 h-4 rounded text-[9px] font-extrabold text-white flex items-center justify-center shrink-0"
                          >
                            {b.teamCode.slice(0, 1)}
                          </span>
                          <span className="min-w-0 truncate text-zinc-300">
                            <span className="font-bold text-[#FAFAFA]">{b.teamCode}</span>{' '}
                            bid{' '}
                            <span className="font-mono-tabular font-bold text-[#E2C15A]">
                              {formatLakhs(b.amountLakhs)}
                            </span>{' '}
                            for <span className="text-zinc-100 font-medium">{b.playerName}</span>
                          </span>
                        </div>
                      );
                    }

                    const pur = item.data;
                    const soldTeam = teamById.get(pur.teamId);
                    return (
                      <div
                        key={item.key}
                        className="rounded-xl bg-[#0D1210] border border-emerald-500/25 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <TeamCrest
                              code={pur.teamCode}
                              color={soldTeam?.primaryColor ?? '#10B981'}
                              size={32}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#FAFAFA] truncate">
                                  {soldTeam?.name ?? pur.teamCode}
                                </span>
                                <span
                                  style={{ backgroundColor: `${soldTeam?.primaryColor ?? '#10B981'}CC` }}
                                  className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shrink-0"
                                >
                                  {pur.teamCode}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-xs mt-0.5 min-w-0">
                                <RoleIcon role={pur.player.role} size={13} />
                                <span className="font-semibold text-zinc-100 truncate">
                                  {pur.player.name}
                                </span>
                                {isPlayerOverseas(pur.player) && <OverseasFlightIcon size={11} />}
                                <span aria-hidden="true" className="text-zinc-600">→</span>
                                <span className="font-mono-tabular font-extrabold text-emerald-400 shrink-0">
                                  {formatLakhs(pur.priceLakhs)}
                                </span>
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300 uppercase shrink-0">
                            <Trophy className="w-3 h-3" />
                            Sold
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={updatesEndRef} />
              </div>
            </>
          ) : (
            <>
              {/* Dedicated Room Chat Stream */}
              <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1.5 min-h-0">
                {chatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-1.5">
                    <MessageSquare className="w-6 h-6 text-zinc-600" />
                    <p className="text-xs font-medium text-zinc-300">
                      Start the room banter with text, emojis, GIFs, or photos.
                    </p>
                  </div>
                ) : (
                  chatMessages.map((msg) => <ChatMessageItem key={msg.id} msg={msg} />)
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Docked Chat Composer (Only visible in Chat view) */}
              <AuctionChatComposer roomCode={room.code} onRoomUpdate={onRoomUpdate} />
            </>
          )}
        </div>
      )}

      {/* TEAMS TAB */}
      {tab === 'teams' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {orderedTeams.map((team) => {
            const isMine = myTeam?.id === team.id;
            const isLeading = room.auctionState.highestBidderTeamId === team.id;
            const teamPurchases = room.purchases.filter((p) => p.teamId === team.id);
            const overseas = teamPurchases.filter((p) => isPlayerOverseas(p.player)).length;
            const limits = getFormatLimits(room.settings);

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
                      <div className="text-xs font-bold text-[#FAFAFA] truncate">
                        {team.code} · {team.name} {isMine ? '(You)' : ''}
                      </div>
                      <div className="text-[11px] text-[#A1A1AA] truncate">
                        {team.passedCurrentPlayer ? 'Passed current lot' : team.city}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular text-xs font-bold text-emerald-400">
                      {formatLakhs(team.purseLakhs)}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#A1A1AA]">
                      {teamPurchases.length}/{limits.maxSquadSize} · {overseas}/{limits.maxOverseas} OS
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* BALANCE TAB (formerly Needs) — Player Head + Shirt Cards, No text summary underneath */}
      {tab === 'weakness' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {orderedTeams.map((team) => {
            const report = computeTeamWeakness(team.id, room.purchases);
            const squadCount = room.purchases.filter((p) => p.teamId === team.id).length;
            const isMine = myTeam?.id === team.id;

            return (
              <div
                key={team.id}
                className={`rounded-xl border p-3 space-y-2.5 ${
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

                <div className="grid grid-cols-4 gap-1.5">
                  {report.buckets.map((bucket) => {
                    const isFilled = bucket.status === 'filled';
                    const isPartial = bucket.status === 'partial';
                    const boxStyle = isFilled
                      ? 'bg-emerald-950/75 border-emerald-500/40 text-emerald-200'
                      : isPartial
                        ? 'bg-[#F5F2EB] border-[#F5F2EB] text-[#09090B]'
                        : 'bg-rose-950/65 border-rose-500/40 text-rose-200';
                    const jerseyColor = isFilled
                      ? '#34D399'
                      : isPartial
                        ? team.primaryColor
                        : '#FB7185';
                    return (
                      <div
                        key={bucket.key}
                        className={`rounded-lg border px-1.5 py-2 flex flex-col items-center text-center gap-1 ${boxStyle}`}
                      >
                        <PlayerHeadJerseyIcon
                          color={jerseyColor}
                          filled={bucket.have > 0}
                          size={22}
                        />
                        <div className="text-[10px] font-semibold leading-tight truncate max-w-full">
                          {bucket.label}
                        </div>
                        <div className="font-mono-tabular text-[11px] font-extrabold leading-none">
                          {bucket.have}/{bucket.target}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MY SQUAD TAB */}
      {tab === 'my_squad' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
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

              {myWeakness && myWeakness.needs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#A1A1AA]">
                    Open Role Slots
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
                          <div className="font-semibold text-[#FAFAFA] truncate flex items-center gap-1.5">
                            <span className="truncate">{pur.player.name}</span>
                            {isPlayerOverseas(pur.player) && <OverseasFlightIcon size={12} />}
                          </div>
                          <div className="text-[11px] text-[#A1A1AA] truncate flex items-center gap-1.5">
                            <RoleIcon role={pur.player.role} size={14} />
                            <span>{pur.player.role}</span>
                            <span aria-hidden="true" className="text-zinc-600">·</span>
                            <span>{pur.player.country}</span>
                            <span aria-hidden="true" className="text-zinc-600">·</span>
                            <span>OVR {pur.player.overallRating}</span>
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
