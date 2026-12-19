import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import type {
  AuctionFormat,
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  BidRecord,
  BotDifficulty,
  BotPersonality,
  CommentaryEventType,
  CommentaryLine,
  DraftState,
  Player,
  PlayMode,
  PurchaseRecord,
  RoomChatMessage,
  RoomMode,
  RoomPrivacy,
  TeamLineup,
  TradeProposal,
} from '../shared/types';
import { createInitialTeams, getFranchiseOwnerName } from '../shared/teams';
import { decideBotBid } from '../src/game/botEngine';
import {
  CommentaryEngine,
  normalizeIntensity,
  normalizeLanguage,
} from '../src/game/commentaryEngine';
import {
  AUCTION_FORMAT_PRESETS,
  buildNonRepeatingAuctionSequence,
  computeFinalAwards,
  DEFAULT_AUCTION_SETTINGS,
  formatLakhs,
  getFormatLimits,
  getNextSteppedBidLakhs,
  getPlayerFormerTeamCode,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  sanitizeTeamLineup,
  validateBid,
  validateDraftPick,
  validateTradeSwap,
} from '../src/game/rules';
import { store } from './store';
import {
  syncAuctionResultToSupabase,
  syncPurchaseToSupabase,
} from './supabaseServer';

interface ClientConnection {
  ws: WebSocket;
  userId: string;
  roomCode: string | null;
}

const BOT_PERSONALITIES: BotPersonality[] = [
  'taklu_uncle',
  'panic_buyer',
  'budget_miser',
  'fanboy',
];

const NATIONALITIES = ['India', 'Australia', 'England', 'South Africa', 'New Zealand', 'West Indies'];

function selectFormatPool(rawPool: Player[], format?: AuctionFormat): Player[] {
  const preset = format ? AUCTION_FORMAT_PRESETS[format] : undefined;
  if (!preset?.poolLimit || rawPool.length <= preset.poolLimit) {
    return [...rawPool];
  }
  const bySet = new Map<string, Player[]>();
  for (const p of rawPool) {
    const key = p.setCode ?? 'OTHER';
    const arr = bySet.get(key) ?? [];
    arr.push(p);
    bySet.set(key, arr);
  }
  for (const arr of bySet.values()) {
    arr.sort((a, b) => b.overallRating - a.overallRating);
  }
  const picked: Player[] = [];
  const sets = Array.from(bySet.values());
  let idx = 0;
  while (picked.length < preset.poolLimit) {
    let addedInRound = false;
    for (const arr of sets) {
      if (idx < arr.length) {
        picked.push(arr[idx]);
        addedInRound = true;
        if (picked.length >= preset.poolLimit) break;
      }
    }
    if (!addedInRound) break;
    idx += 1;
  }
  return picked;
}

export class AuctionManager {
  private clients = new Set<ClientConnection>();
  private commentaryEngines = new Map<string, CommentaryEngine>();
  private lastBotTickByRoom = new Map<string, number>();
  private nextBotDelayByRoom = new Map<string, number>();
  private lastDraftBotPickByRoom = new Map<string, number>();
  private lastIdleBanterByRoom = new Map<string, number>();
  private roomLocks = new Set<string>();

  constructor() {
    // Recover any rooms that were live if server restarted: pause safely so players can resume
    for (const room of store.getRooms()) {
      if (room.auctionState.status === 'live') {
        room.auctionState.status = 'paused';
        room.auctionState.remainingMsWhenPaused = Math.max(
          3000,
          room.auctionState.deadlineAt - Date.now(),
        );
        room.auctionState.lastEventMessage = 'Server resumed — auction safely paused until host resumes.';
      }
    }

    // Authoritative 250ms tick loop for countdowns, Going Once/Twice/Sold/Unsold, and Server-Side Bots
    const tickTimer = setInterval(() => {
      this.tickAllRooms();
    }, 250);
    tickTimer.unref?.();
  }

  private getCommentaryEngine(roomId: string): CommentaryEngine {
    let eng = this.commentaryEngines.get(roomId);
    if (!eng) {
      eng = new CommentaryEngine();
      this.commentaryEngines.set(roomId, eng);
    }
    return eng;
  }

  public registerClient(ws: WebSocket, userId: string): ClientConnection {
    const conn: ClientConnection = { ws, userId, roomCode: null };
    this.clients.add(conn);
    return conn;
  }

  public unregisterClient(conn: ClientConnection) {
    this.clients.delete(conn);
    if (conn.roomCode) {
      const room = store.getRoomByCode(conn.roomCode);
      if (room) {
        const stillConnected = Array.from(this.clients).some(
          (c) => c.roomCode === conn.roomCode && c.userId === conn.userId,
        );
        if (!stillConnected) {
          const member = room.members.find((m) => m.userId === conn.userId);
          if (member) member.connected = false;
          for (const t of room.teams) {
            if (t.ownerUserId === conn.userId) {
              t.connected = false;
              if (
                t.ownerType === 'human' &&
                room.auctionState.status !== 'lobby' &&
                room.auctionState.status !== 'finished'
              ) {
                t.isBotTakeover = true;
              }
            }
          }
          this.broadcastRoomState(room);
        }
      }
    }
  }

  public joinClientToRoom(conn: ClientConnection, roomCode: string) {
    const upper = roomCode.trim().toUpperCase();
    conn.roomCode = upper;
    const room = store.getRoomByCode(upper);
    if (!room) return;
    const member = room.members.find((m) => m.userId === conn.userId);
    if (member) member.connected = true;
    for (const t of room.teams) {
      if (t.ownerUserId === conn.userId) {
        t.connected = true;
        t.isBotTakeover = false;
      }
    }
    this.broadcastRoomState(room);
  }

  private broadcast(roomCode: string, payload: unknown) {
    const raw = JSON.stringify(payload);
    for (const c of this.clients) {
      if (c.roomCode === roomCode && c.ws.readyState === 1) {
        c.ws.send(raw);
      }
    }
  }

  public broadcastRoomState(room: AuctionRoom, soundCue?: string, fxTier?: '15cr' | '20cr' | '25cr') {
    room.updatedAt = Date.now();
    store.saveRoom(room);
    this.broadcast(room.code, {
      type: 'room:state',
      room,
      serverNow: Date.now(),
      soundCue,
      fxTier,
    });
  }

  private appendCommentary(
    room: AuctionRoom,
    eventType: CommentaryEventType,
    ctx: {
      playerName?: string;
      teamName?: string;
      teamCode?: string;
      bidAmountCr?: string;
      basePriceCr?: string;
      remainingBudgetCr?: string;
      outbidByCr?: string;
      bidderName?: string;
      previousBidderName?: string;
      squadCount?: number;
      isBot?: boolean;
    },
  ): { hasGuest: boolean } {
    const engine = this.getCommentaryEngine(room.id);
    const lines: CommentaryLine[] = engine.generateLines({
      eventType,
      context: ctx,
      characterMode: 'all',
      language: room.settings.commentaryLanguage,
      intensity: room.settings.commentaryIntensity,
    });
    if (lines.length === 0) return { hasGuest: false };

    room.commentary.unshift(...lines.reverse());
    if (room.commentary.length > 120) {
      room.commentary = room.commentary.slice(0, 120);
    }
    return { hasGuest: lines.some((l) => Boolean(l.isGuest)) };
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (store.getRoomByCode(code)) return this.generateRoomCode();
    return code;
  }

  public createRoom(params: {
    user: AuthUser;
    name: string;
    mode: RoomMode;
    privacy: RoomPrivacy;
    botCount?: number;
    botDifficulty?: BotDifficulty;
    randomBotPersonalities?: boolean;
    settings?: Partial<AuctionSettings>;
    players?: Player[];
    previousSequenceHash?: string;
  }): AuctionRoom {
    const format: AuctionFormat =
      params.settings?.auctionFormat && AUCTION_FORMAT_PRESETS[params.settings.auctionFormat]
        ? params.settings.auctionFormat
        : DEFAULT_AUCTION_SETTINGS.auctionFormat ?? 'mega';
    const formatPreset = AUCTION_FORMAT_PRESETS[format];
    const requestedPlayMode: PlayMode =
      params.settings?.playMode === 'draft' && formatPreset.allowDraft ? 'draft' : 'auction';

    const mergedSettings: AuctionSettings = {
      ...DEFAULT_AUCTION_SETTINGS,
      startingPurseLakhs: formatPreset.startingPurseLakhs,
      maxSquadSize: formatPreset.maxSquadSize,
      maxOverseasPlayers: formatPreset.maxOverseas,
      maxIndianPlayers: formatPreset.maxIndian,
      rtmCardsPerTeam: requestedPlayMode === 'draft' ? 0 : formatPreset.rtmCards,
      ...(params.settings ?? {}),
      auctionFormat: format,
      playMode: requestedPlayMode,
      enableTwoStarCap: false,
      enable25CrCap: false,
      enable15CrCap: false,
      tradeWindowMinutes:
        params.settings?.tradeWindowMinutes === 2 ||
        params.settings?.tradeWindowMinutes === 5 ||
        params.settings?.tradeWindowMinutes === 10
          ? params.settings.tradeWindowMinutes
          : 5,
    };
    const limits = getFormatLimits(mergedSettings);
    mergedSettings.maxOverseasPlayers = limits.maxOverseas;
    mergedSettings.maxIndianPlayers = limits.maxIndian;
    mergedSettings.rtmCardsPerTeam = limits.rtmCards;
    mergedSettings.playMode = limits.playMode;
    mergedSettings.maxSquadSize = limits.maxSquadSize;

    const normLang = normalizeLanguage(mergedSettings.commentaryLanguage);
    const normIntensity = normalizeIntensity(mergedSettings.commentaryIntensity, normLang);
    const settings: AuctionSettings = {
      ...mergedSettings,
      commentaryLanguage: normLang,
      commentaryIntensity: normIntensity,
      commentaryCharacter: 'all',
    };

    const teams = createInitialTeams(settings.startingPurseLakhs);
    for (const t of teams) {
      t.rtmRemaining = limits.rtmCards;
      t.isBotTakeover = false;
    }
    // Assign host to Team 0 immediately
    teams[0].ownerType = 'human';
    teams[0].ownerUserId = params.user.id;
    teams[0].ownerName = params.user.username;
    teams[0].connected = true;

    const botCount =
      params.mode === 'solo'
        ? Math.min(9, Math.max(1, params.botCount ?? 9))
        : Math.min(9, Math.max(0, params.botCount ?? 0));

    const difficulty: BotDifficulty = params.botDifficulty ?? 'medium';

    for (let i = 1; i <= botCount && i < teams.length; i++) {
      const personality = params.randomBotPersonalities
        ? BOT_PERSONALITIES[Math.floor(Math.random() * BOT_PERSONALITIES.length)]
        : BOT_PERSONALITIES[(i - 1) % BOT_PERSONALITIES.length];

      teams[i].ownerType = 'bot';
      teams[i].ownerUserId = `mgr_${teams[i].code.toLowerCase()}`;
      teams[i].ownerName = getFranchiseOwnerName(teams[i].code);
      teams[i].connected = true;
      teams[i].botProfile = {
        personality,
        difficulty,
        thinkingDelayMs: settings.botThinkingDelayMs,
        favoriteNationality: NATIONALITIES[(i - 1) % NATIONALITIES.length],
      };
    }

    const basePool =
      params.players && params.players.length > 0
        ? [...params.players]
        : [...store.getCustomPlayerPool()];
    const rawPool = selectFormatPool(basePool, format);

    const blockedHashes = [
      ...store.getRecentSequenceHashes(),
      ...(params.previousSequenceHash ? [params.previousSequenceHash] : []),
    ];
    const sequenced = buildNonRepeatingAuctionSequence(rawPool, blockedHashes);
    const pool = sequenced.players;
    store.recordSequenceHash(sequenced.sequenceHash);

    const now = Date.now();
    const room: AuctionRoom = {
      id: `rm_${crypto.randomUUID()}`,
      code: this.generateRoomCode(),
      name: params.name.trim() || `${params.user.username}'s Mega Auction`,
      mode: params.mode,
      privacy: params.privacy,
      hostUserId: params.user.id,
      hostUsername: params.user.username,
      settings,
      teams,
      players: pool,
      sequenceHash: sequenced.sequenceHash,
      members: [
        {
          userId: params.user.id,
          username: params.user.username,
          teamId: teams[0].id,
          connected: true,
          isHost: true,
          joinedAt: now,
        },
      ],
      auctionState: {
        status: 'lobby',
        phase: 'bidding',
        currentPlayerIndex: 0,
        currentPlayer: pool[0] ?? null,
        currentBidLakhs: 0,
        highestBidderTeamId: null,
        highestBidderTeamCode: null,
        highestBidderName: null,
        bidCountOnCurrentPlayer: 0,
        distinctBiddersOnCurrentPlayer: [],
        phaseStartedAt: now,
        deadlineAt: now + settings.timerSeconds * 1000,
        remainingMsWhenPaused: null,
        unsoldPlayerIds: [],
        lastEventMessage: 'Room created. Waiting for host to start the Mega Auction.',
        sequenceId: 1,
        rtmPending: null,
      },
      bids: [],
      purchases: [],
      commentary: [],
      targetPlayerIdsByUser: {},
      autoBidCapLakhsByUser: {},
      lineupsByTeamId: {},
      draftState: null,
      trades: [],
      createdAt: now,
      updatedAt: now,
    };

    store.saveRoom(room);
    return room;
  }

  public joinRoom(code: string, user: AuthUser): AuctionRoom {
    const room = store.getRoomByCode(code);
    if (!room) {
      throw new Error('Room not found. Double-check the 6-character room code.');
    }
    const existing = room.members.find((m) => m.userId === user.id);
    if (!existing) {
      room.members.push({
        userId: user.id,
        username: user.username,
        teamId: null,
        connected: true,
        isHost: room.hostUserId === user.id,
        joinedAt: Date.now(),
      });
    } else {
      existing.connected = true;
      existing.username = user.username;
      for (const t of room.teams) {
        if (t.ownerUserId === user.id) {
          t.connected = true;
          t.isBotTakeover = false;
        }
      }
    }
    this.broadcastRoomState(room);
    return room;
  }

  public selectHumanTeam(roomCode: string, user: AuthUser, teamId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');

    const targetTeam = room.teams.find((t) => t.id === teamId);
    if (!targetTeam) throw new Error('Team not found.');

    if (targetTeam.ownerType === 'human' && targetTeam.ownerUserId !== user.id) {
      throw new Error(`${targetTeam.name} is already controlled by ${targetTeam.ownerName}.`);
    }
    if (
      targetTeam.ownerType === 'bot' &&
      room.auctionState.status !== 'lobby' &&
      room.hostUserId !== user.id
    ) {
      throw new Error(`${targetTeam.name} seat is already filled for this live auction.`);
    }

    // Release user's previous team if switching in lobby
    for (const t of room.teams) {
      if (t.ownerUserId === user.id && t.id !== teamId) {
        t.ownerType = 'empty';
        t.ownerUserId = null;
        t.ownerName = 'Open Franchise';
        t.connected = false;
      }
    }

    targetTeam.ownerType = 'human';
    targetTeam.ownerUserId = user.id;
    targetTeam.ownerName = user.username;
    targetTeam.botProfile = null;
    targetTeam.connected = true;

    const member = room.members.find((m) => m.userId === user.id);
    if (member) member.teamId = targetTeam.id;

    this.broadcastRoomState(room);
    return room;
  }

  public configureTeamSlot(
    roomCode: string,
    hostUserId: string,
    teamId: string,
    payload: {
      ownerType: 'bot' | 'empty';
      personality?: BotPersonality;
      difficulty?: BotDifficulty;
    },
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the room host can configure teams.');

    const team = room.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found.');
    if (team.ownerType === 'human' && team.ownerUserId === hostUserId) {
      throw new Error('Host cannot overwrite their own active team with a bot.');
    }

    if (team.ownerType === 'human' && team.ownerUserId) {
      const m = room.members.find((mem) => mem.userId === team.ownerUserId);
      if (m) m.teamId = null;
    }

    if (payload.ownerType === 'empty') {
      team.ownerType = 'empty';
      team.ownerUserId = null;
      team.ownerName = 'Open Franchise';
      team.botProfile = null;
      team.connected = false;
    } else {
      const personality = payload.personality ?? 'taklu_uncle';
      const difficulty = payload.difficulty ?? 'medium';
      team.ownerType = 'bot';
      team.ownerUserId = `mgr_${team.code.toLowerCase()}`;
      team.ownerName = getFranchiseOwnerName(team.code);
      team.connected = true;
      team.botProfile = {
        personality,
        difficulty,
        thinkingDelayMs: room.settings.botThinkingDelayMs,
        favoriteNationality: NATIONALITIES[Math.floor(Math.random() * NATIONALITIES.length)],
      };
    }

    this.broadcastRoomState(room);
    return room;
  }

  public updateSettings(
    roomCode: string,
    hostUserId: string,
    partial: Partial<AuctionSettings>,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can update settings.');

    if (
      room.auctionState.status !== 'lobby' &&
      partial.showPlayerStatsDuringBidding !== undefined &&
      Boolean(partial.showPlayerStatsDuringBidding) !==
        (room.settings.showPlayerStatsDuringBidding !== false)
    ) {
      throw new Error('Player stats visibility is locked once the auction has started.');
    }

    const prevPurse = room.settings.startingPurseLakhs;
    const prevFormat = room.settings.auctionFormat ?? 'mega';
    const nextFormat: AuctionFormat =
      partial.auctionFormat && AUCTION_FORMAT_PRESETS[partial.auctionFormat]
        ? partial.auctionFormat
        : prevFormat;
    const formatChanged =
      room.auctionState.status === 'lobby' && partial.auctionFormat && nextFormat !== prevFormat;

    const merged: AuctionSettings = {
      ...room.settings,
      ...partial,
      auctionFormat: nextFormat,
      enableTwoStarCap: false,
      enable25CrCap: false,
      enable15CrCap: false,
      tradeWindowMinutes:
        partial.tradeWindowMinutes === 2 ||
        partial.tradeWindowMinutes === 5 ||
        partial.tradeWindowMinutes === 10
          ? partial.tradeWindowMinutes
          : (room.settings.tradeWindowMinutes ?? 5),
    };
    const nextPreset = AUCTION_FORMAT_PRESETS[nextFormat];
    // Purse is strictly locked to the selected game format and cannot be overridden by host
    merged.startingPurseLakhs = nextPreset.startingPurseLakhs;
    if (formatChanged) {
      if (partial.maxSquadSize === undefined) {
        merged.maxSquadSize = nextPreset.maxSquadSize;
      }
      if (partial.maxOverseasPlayers === undefined) {
        merged.maxOverseasPlayers = nextPreset.maxOverseas;
      }
      if (partial.maxIndianPlayers === undefined) {
        merged.maxIndianPlayers = nextPreset.maxIndian;
      }
      if (partial.rtmCardsPerTeam === undefined) {
        merged.rtmCardsPerTeam = nextPreset.rtmCards;
      }
      const blocked = [
        ...store.getRecentSequenceHashes(),
        ...(room.sequenceHash ? [room.sequenceHash] : []),
      ];
      const nextPool = selectFormatPool(store.getCustomPlayerPool(), nextFormat);
      const sequenced = buildNonRepeatingAuctionSequence(nextPool, blocked);
      room.players = sequenced.players;
      room.sequenceHash = sequenced.sequenceHash;
      store.recordSequenceHash(sequenced.sequenceHash);
      room.auctionState.currentPlayerIndex = 0;
      room.auctionState.currentPlayer = sequenced.players[0] ?? null;
    }

    // Enforce draft only on formats that allow it (Playing XI & 16-Player Squad)
    merged.playMode =
      nextPreset.allowDraft && merged.playMode === 'draft' ? 'draft' : 'auction';
    merged.rtmCardsPerTeam =
      merged.playMode === 'draft'
        ? 0
        : (partial.rtmCardsPerTeam ?? (formatChanged ? nextPreset.rtmCards : (merged.rtmCardsPerTeam ?? nextPreset.rtmCards)));
    merged.maxOverseasPlayers =
      merged.maxOverseasPlayers ?? nextPreset.maxOverseas;
    merged.maxIndianPlayers =
      merged.maxIndianPlayers ?? nextPreset.maxIndian;

    const normLang = normalizeLanguage(merged.commentaryLanguage);
    const normIntensity = normalizeIntensity(merged.commentaryIntensity, normLang);
    merged.commentaryLanguage = normLang;
    merged.commentaryIntensity = normIntensity;
    merged.commentaryCharacter = 'all';
    if (typeof merged.showPlayerStatsDuringBidding !== 'boolean') {
      merged.showPlayerStatsDuringBidding = room.settings.showPlayerStatsDuringBidding !== false;
    }
    room.settings = merged;

    // If still in lobby, sync team purses and RTM cards
    if (room.auctionState.status === 'lobby') {
      const limits = getFormatLimits(room.settings);
      for (const t of room.teams) {
        if (merged.startingPurseLakhs !== prevPurse) {
          t.purseLakhs = room.settings.startingPurseLakhs;
          t.startingPurseLakhs = room.settings.startingPurseLakhs;
        }
        t.rtmRemaining = limits.rtmCards;
      }
    }

    this.broadcastRoomState(room);
    return room;
  }

  public updateRoomPlayers(roomCode: string, hostUserId: string, players: Player[]): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can update the player pool.');
    if (players.length === 0) throw new Error('Player pool cannot be empty.');

    if (room.auctionState.status === 'lobby') {
      const blocked = [
        ...store.getRecentSequenceHashes(),
        ...(room.sequenceHash ? [room.sequenceHash] : []),
      ];
      const sequenced = buildNonRepeatingAuctionSequence(players, blocked);
      room.players = sequenced.players;
      room.sequenceHash = sequenced.sequenceHash;
      store.recordSequenceHash(sequenced.sequenceHash);
      room.auctionState.currentPlayerIndex = 0;
      room.auctionState.currentPlayer = sequenced.players[0];
    } else {
      room.players = players;
    }
    this.broadcastRoomState(room);
    return room;
  }

  public startAuction(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can start the auction.');
    if (room.players.length === 0) throw new Error('Add players before starting the auction.');

    const now = Date.now();
    const limits = getFormatLimits(room.settings);
    // Auto-fill any empty teams silently with realistic franchise managers so all 10 teams participate
    for (let i = 0; i < room.teams.length; i++) {
      const t = room.teams[i];
      if (t.ownerType === 'empty') {
        t.ownerType = 'bot';
        t.ownerUserId = `mgr_${t.code.toLowerCase()}`;
        t.ownerName = getFranchiseOwnerName(t.code);
        t.connected = true;
        t.isBotTakeover = false;
        t.botProfile = {
          personality: BOT_PERSONALITIES[i % BOT_PERSONALITIES.length],
          difficulty: 'medium',
          thinkingDelayMs: room.settings.botThinkingDelayMs,
          favoriteNationality: NATIONALITIES[i % NATIONALITIES.length],
        };
      }
      t.passedCurrentPlayer = false;
      t.rtmRemaining = limits.rtmCards;
    }

    room.trades = [];
    // Always re-randomize lot pop sequence freshly on every new game start
    const blocked = [
      ...store.getRecentSequenceHashes(),
      ...(room.sequenceHash ? [room.sequenceHash] : []),
    ];
    const reshuffled = buildNonRepeatingAuctionSequence(room.players, blocked);
    room.players = reshuffled.players;
    room.sequenceHash = reshuffled.sequenceHash;
    store.recordSequenceHash(reshuffled.sequenceHash);

    if (limits.playMode === 'draft') {
      const orderTeamIds = room.teams.map((t) => t.id);
      const totalPicks = limits.maxSquadSize * orderTeamIds.length;
      const draftState: DraftState = {
        orderTeamIds,
        currentRound: 1,
        pickNumber: 0,
        totalPicks,
        currentTeamId: orderTeamIds[0] ?? null,
        direction: 1,
      };
      room.draftState = draftState;
      this.lastDraftBotPickByRoom.set(room.id, now);
      room.auctionState = {
        status: 'live',
        phase: 'bidding',
        currentPlayerIndex: 0,
        currentPlayer: null,
        currentBidLakhs: 0,
        highestBidderTeamId: null,
        highestBidderTeamCode: null,
        highestBidderName: null,
        bidCountOnCurrentPlayer: 0,
        distinctBiddersOnCurrentPlayer: [],
        phaseStartedAt: now,
        deadlineAt: now + 30000,
        remainingMsWhenPaused: null,
        unsoldPlayerIds: [],
        lastEventMessage: `Draft started! ${room.teams[0]?.code ?? 'Team 1'} is on the clock.`,
        sequenceId: room.auctionState.sequenceId + 1,
        rtmPending: null,
      };
      this.broadcastRoomState(room, 'auction_start');
      return room;
    }

    room.draftState = null;
    room.auctionState = {
      status: 'live',
      phase: 'bidding',
      currentPlayerIndex: 0,
      currentPlayer: room.players[0],
      currentBidLakhs: 0,
      highestBidderTeamId: null,
      highestBidderTeamCode: null,
      highestBidderName: null,
      bidCountOnCurrentPlayer: 0,
      distinctBiddersOnCurrentPlayer: [],
      phaseStartedAt: now,
      deadlineAt: now + room.settings.timerSeconds * 1000,
      remainingMsWhenPaused: null,
      unsoldPlayerIds: [],
      lastEventMessage: `${AUCTION_FORMAT_PRESETS[limits.format].label} started! ${room.players[0].name} is on the block.`,
      sequenceId: room.auctionState.sequenceId + 1,
      rtmPending: null,
    };

    this.appendCommentary(room, 'AUCTION_START', {
      playerName: room.players[0].name,
      basePriceCr: formatLakhs(room.players[0].basePriceLakhs),
    });
    this.appendCommentary(room, 'PLAYER_ENTER', {
      playerName: room.players[0].name,
      basePriceCr: formatLakhs(room.players[0].basePriceLakhs),
    });

    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  public pauseAuction(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can pause the auction.');
    if (room.auctionState.status !== 'live') return room;

    room.auctionState.status = 'paused';
    room.auctionState.remainingMsWhenPaused = Math.max(
      1500,
      room.auctionState.deadlineAt - Date.now(),
    );
    room.auctionState.lastEventMessage = 'Auction paused by Host.';
    this.broadcastRoomState(room);
    return room;
  }

  public resumeAuction(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can resume the auction.');
    if (room.auctionState.status !== 'paused') return room;

    const now = Date.now();
    const remain = room.auctionState.remainingMsWhenPaused ?? room.settings.timerSeconds * 1000;
    room.auctionState.status = 'live';
    room.auctionState.deadlineAt = now + remain;
    room.auctionState.remainingMsWhenPaused = null;
    room.auctionState.lastEventMessage = 'Auction resumed by Host!';
    this.broadcastRoomState(room);
    return room;
  }

  public restartAuction(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can restart the auction.');

    const blocked = [
      ...store.getRecentSequenceHashes(),
      ...(room.sequenceHash ? [room.sequenceHash] : []),
    ];
    const sequenced = buildNonRepeatingAuctionSequence(room.players, blocked);
    room.players = sequenced.players;
    room.sequenceHash = sequenced.sequenceHash;
    store.recordSequenceHash(sequenced.sequenceHash);

    const limits = getFormatLimits(room.settings);
    for (const t of room.teams) {
      t.purseLakhs = room.settings.startingPurseLakhs;
      t.startingPurseLakhs = room.settings.startingPurseLakhs;
      t.passedCurrentPlayer = false;
      t.rtmRemaining = limits.rtmCards;
    }
    room.bids = [];
    room.purchases = [];
    room.commentary = [];
    room.trades = [];
    const now = Date.now();

    if (limits.playMode === 'draft') {
      const orderTeamIds = room.teams.map((t) => t.id);
      room.draftState = {
        orderTeamIds,
        currentRound: 1,
        pickNumber: 0,
        totalPicks: limits.maxSquadSize * orderTeamIds.length,
        currentTeamId: orderTeamIds[0] ?? null,
        direction: 1,
      };
      this.lastDraftBotPickByRoom.set(room.id, now);
      room.auctionState = {
        status: 'live',
        phase: 'bidding',
        currentPlayerIndex: 0,
        currentPlayer: null,
        currentBidLakhs: 0,
        highestBidderTeamId: null,
        highestBidderTeamCode: null,
        highestBidderName: null,
        bidCountOnCurrentPlayer: 0,
        distinctBiddersOnCurrentPlayer: [],
        phaseStartedAt: now,
        deadlineAt: now + 30000,
        remainingMsWhenPaused: null,
        unsoldPlayerIds: [],
        lastEventMessage: `Draft restarted! ${room.teams[0]?.code ?? 'Team 1'} is on the clock.`,
        sequenceId: room.auctionState.sequenceId + 1,
        rtmPending: null,
      };
      this.broadcastRoomState(room, 'auction_start');
      return room;
    }

    room.draftState = null;
    room.auctionState = {
      status: 'live',
      phase: 'bidding',
      currentPlayerIndex: 0,
      currentPlayer: room.players[0] ?? null,
      currentBidLakhs: 0,
      highestBidderTeamId: null,
      highestBidderTeamCode: null,
      highestBidderName: null,
      bidCountOnCurrentPlayer: 0,
      distinctBiddersOnCurrentPlayer: [],
      phaseStartedAt: now,
      deadlineAt: now + room.settings.timerSeconds * 1000,
      remainingMsWhenPaused: null,
      unsoldPlayerIds: [],
      lastEventMessage: 'Auction restarted with fresh set sequence by Host!',
      sequenceId: room.auctionState.sequenceId + 1,
      rtmPending: null,
      dropoutFeed: [],
    };

    this.appendCommentary(room, 'AUCTION_START', {
      playerName: room.players[0]?.name,
      basePriceCr: room.players[0] ? formatLakhs(room.players[0].basePriceLakhs) : undefined,
    });
    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  private enterTradeWindow(room: AuctionRoom, message: string) {
    const mins =
      room.settings.tradeWindowMinutes === 2 ||
      room.settings.tradeWindowMinutes === 5 ||
      room.settings.tradeWindowMinutes === 10
        ? room.settings.tradeWindowMinutes
        : 5;
    room.auctionState.status = 'trade';
    room.auctionState.rtmPending = null;
    room.auctionState.currentPlayer = null;
    room.auctionState.tradeWindowDeadlineAt = Date.now() + mins * 60_000;
    room.trades = room.trades ?? [];
    room.auctionState.lastEventMessage = message;
  }

  public endAuctionEarly(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can finish the auction.');

    this.enterTradeWindow(
      room,
      'Trade window is open! Exchange players before the season starts.',
    );
    this.broadcastRoomState(room, 'auction_finish');
    return room;
  }

  public openTradeWindow(roomCode: string, hostUserId: string): AuctionRoom {
    return this.endAuctionEarly(roomCode, hostUserId);
  }

  public closeTradeWindow(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can finalize results.');

    this.finalizeSeasonFromTradeWindow(room);
    return room;
  }

  private finalizeSeasonFromTradeWindow(room: AuctionRoom) {
    room.auctionState.status = 'finished';
    room.auctionState.rtmPending = null;
    room.auctionState.tradeWindowDeadlineAt = null;
    room.auctionState.lastEventMessage = 'Trade window closed. Season results are ready!';
    this.appendCommentary(room, 'SQUAD_COMPLETE', {
      squadCount: room.purchases.length,
    });
    this.syncFinalResult(room);
    this.broadcastRoomState(room, 'auction_finish');
  }

  public makeDraftPick(params: {
    roomCode: string;
    teamId: string;
    playerId: string;
    actorUserId?: string;
    isBot?: boolean;
  }): AuctionRoom {
    const { roomCode, teamId, playerId, actorUserId, isBot } = params;
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.auctionState.status !== 'live') throw new Error('Draft is not currently active.');
    const limits = getFormatLimits(room.settings);
    if (limits.playMode !== 'draft' || !room.draftState) {
      throw new Error('This room is not in Squad Draft mode.');
    }
    if (room.draftState.currentTeamId !== teamId) {
      throw new Error('It is not your team’s turn to pick.');
    }

    const team = room.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Team not found.');
    if (!isBot && actorUserId && team.ownerUserId !== actorUserId) {
      throw new Error('You can only draft for your assigned franchise.');
    }

    const player = room.players.find((p) => p.id === playerId);
    const check = validateDraftPick({
      team,
      player,
      settings: room.settings,
      purchases: room.purchases,
    });
    if (!check.valid || !player) {
      throw new Error(check.reason ?? 'Invalid draft pick.');
    }

    const now = Date.now();
    const purchase: PurchaseRecord = {
      id: `pur_${crypto.randomUUID()}`,
      roomId: room.id,
      playerId: player.id,
      player,
      teamId: team.id,
      teamCode: team.code,
      teamName: team.name,
      priceLakhs: 0,
      isBot: Boolean(isBot || team.ownerType === 'bot' || team.isBotTakeover),
      botPersonality: team.botProfile?.personality,
      purchasedAt: now,
    };
    room.purchases.push(purchase);
    void syncPurchaseToSupabase(room.code, purchase);

    // Advance snake draft pointer
    const ds = room.draftState;
    const order = ds.orderTeamIds;
    const n = order.length;
    const nextPickNumber = ds.pickNumber + 1;

    if (nextPickNumber >= ds.totalPicks || room.purchases.length >= room.players.length) {
      ds.pickNumber = nextPickNumber;
      ds.currentTeamId = null;
      this.enterTradeWindow(room, 'Draft complete! Trade window is now open.');
      this.broadcastRoomState(room, 'auction_finish');
      return room;
    }

    const nextRound = Math.floor(nextPickNumber / n) + 1;
    const indexInRound = nextPickNumber % n;
    const direction: 1 | -1 = nextRound % 2 === 1 ? 1 : -1;
    const nextOrderIdx = direction === 1 ? indexInRound : n - 1 - indexInRound;
    ds.pickNumber = nextPickNumber;
    ds.currentRound = nextRound;
    ds.direction = direction;
    ds.currentTeamId = order[nextOrderIdx] ?? order[0] ?? null;

    const nextTeam = room.teams.find((t) => t.id === ds.currentTeamId);
    room.auctionState.lastEventMessage = `${team.code} drafted ${player.name}. ${nextTeam?.code ?? 'Next team'} is on the clock.`;
    room.auctionState.sequenceId += 1;
    this.lastDraftBotPickByRoom.set(room.id, now);
    this.broadcastRoomState(room, 'sold');
    return room;
  }

  public useRtmDecision(roomCode: string, userId: string, useRtm: boolean): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const state = room.auctionState;
    if (state.phase !== 'rtm' || !state.rtmPending) {
      throw new Error('No RTM card decision is pending right now.');
    }
    const rtm = state.rtmPending;
    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!team || !rtm.eligibleTeamIds.includes(team.id)) {
      throw new Error('Your franchise is not eligible for this RTM call.');
    }

    if (useRtm) {
      if ((team.rtmRemaining ?? 0) <= 0) {
        throw new Error('No RTM cards remaining.');
      }
      if (team.purseLakhs < rtm.amountLakhs) {
        throw new Error('Insufficient purse to match this RTM price.');
      }
      const player = room.players.find((p) => p.id === rtm.playerId);
      if (!player) throw new Error('Player not found.');
      const limits = getFormatLimits(room.settings);
      const counts = getTeamRestrictionCounts(team.id, room.purchases);
      if (counts.squadCount >= limits.maxSquadSize) {
        throw new Error(`Squad full! Max ${limits.maxSquadSize} players allowed.`);
      }
      if (isPlayerOverseas(player) && counts.overseasCount >= limits.maxOverseas) {
        throw new Error(`Overseas limit reached (${limits.maxOverseas}).`);
      }
      if (!isPlayerOverseas(player) && counts.indianCount >= limits.maxIndian) {
        throw new Error(`Indian player limit reached (${limits.maxIndian}).`);
      }

      team.rtmRemaining = Math.max(0, (team.rtmRemaining ?? 0) - 1);
      state.rtmPending = null;
      this.finalizePlayerSale(room, team, player, rtm.amountLakhs, true);
      return room;
    }

    rtm.eligibleTeamIds = rtm.eligibleTeamIds.filter((id) => id !== team.id);
    if (rtm.eligibleTeamIds.length === 0) {
      const winner = room.teams.find((t) => t.id === rtm.winningTeamId);
      const player = room.players.find((p) => p.id === rtm.playerId);
      state.rtmPending = null;
      if (winner && player) {
        this.finalizePlayerSale(room, winner, player, rtm.amountLakhs, false);
      }
      return room;
    }

    state.sequenceId += 1;
    this.broadcastRoomState(room);
    return room;
  }

  public proposeTrade(
    roomCode: string,
    userId: string,
    payload: {
      toTeamId: string;
      offerPlayerId?: string;
      requestPlayerId?: string;
      offerPlayerIds?: string[];
      requestPlayerIds?: string[];
      offerCashLakhs?: number;
      requestCashLakhs?: number;
    },
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.auctionState.status !== 'trade') {
      throw new Error('Trades are only allowed during the post-auction trade window.');
    }

    const fromTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!fromTeam) throw new Error('You must control a team to propose trades.');
    const toTeam = room.teams.find((t) => t.id === payload.toTeamId);
    if (!toTeam) throw new Error('Target franchise not found.');

    const offerIds = (
      payload.offerPlayerIds && payload.offerPlayerIds.length > 0
        ? payload.offerPlayerIds
        : payload.offerPlayerId
          ? [payload.offerPlayerId]
          : []
    ).map(String);
    const requestIds = (
      payload.requestPlayerIds && payload.requestPlayerIds.length > 0
        ? payload.requestPlayerIds
        : payload.requestPlayerId
          ? [payload.requestPlayerId]
          : []
    ).map(String);

    const offerPurchases = offerIds
      .map((id) => room.purchases.find((p) => p.playerId === id && p.teamId === fromTeam.id))
      .filter((p): p is PurchaseRecord => Boolean(p));
    const reqPurchases = requestIds
      .map((id) => room.purchases.find((p) => p.playerId === id && p.teamId === toTeam.id))
      .filter((p): p is PurchaseRecord => Boolean(p));

    if (offerPurchases.length !== offerIds.length || offerPurchases.length === 0) {
      throw new Error('One or more offered players are not in your squad.');
    }
    if (reqPurchases.length !== requestIds.length || reqPurchases.length === 0) {
      throw new Error('One or more requested players are not in the target team’s squad.');
    }

    const offerCashLakhs = Math.max(0, Math.round(Number(payload.offerCashLakhs ?? 0) || 0));
    const requestCashLakhs = Math.max(0, Math.round(Number(payload.requestCashLakhs ?? 0) || 0));

    const check = validateTradeSwap({
      fromTeamId: fromTeam.id,
      toTeamId: toTeam.id,
      offerPlayers: offerPurchases.map((p) => p.player),
      requestPlayers: reqPurchases.map((p) => p.player),
      offerCashLakhs,
      requestCashLakhs,
      fromTeamPurseLakhs: fromTeam.purseLakhs,
      toTeamPurseLakhs: toTeam.purseLakhs,
      existingTrades: room.trades ?? [],
      settings: room.settings,
      purchases: room.purchases,
    });
    if (!check.valid) throw new Error(check.reason ?? 'Invalid trade.');

    if (!room.trades) room.trades = [];
    const now = Date.now();
    const trade: TradeProposal = {
      id: `trd_${crypto.randomUUID()}`,
      roomId: room.id,
      fromTeamId: fromTeam.id,
      toTeamId: toTeam.id,
      offerPlayerId: offerIds[0],
      requestPlayerId: requestIds[0],
      offerPlayerIds: offerIds,
      requestPlayerIds: requestIds,
      offerCashLakhs,
      requestCashLakhs,
      status: 'pending',
      createdAt: now,
    };

    // Bot / disconnected takeover teams evaluate trades immediately
    if (toTeam.ownerType === 'bot' || toTeam.isBotTakeover || !toTeam.connected) {
      const offerRating = offerPurchases.reduce((s, p) => s + p.player.overallRating, 0);
      const reqRating = reqPurchases.reduce((s, p) => s + p.player.overallRating, 0);
      // Roughly 1 Cr net cash equals ~1.6 rating points of trade sweetening
      const netCashValueForToTeam = (offerCashLakhs - requestCashLakhs) / 100 * 1.6;
      // Slight penalty when bot gives up 2 players for 1 or vice-versa unless value matches
      const countAdj = offerPurchases.length > reqPurchases.length ? 3 : 0;
      const fairSwap = offerRating + netCashValueForToTeam + countAdj >= reqRating - 3;

      if (fairSwap) {
        this.executeTradeSwap(
          room,
          fromTeam.id,
          toTeam.id,
          offerIds,
          requestIds,
          offerCashLakhs,
          requestCashLakhs,
        );
        trade.status = 'accepted';
        trade.resolvedAt = now;
        const offerNames = offerPurchases.map((p) => p.player.name).join(' + ');
        const reqNames = reqPurchases.map((p) => p.player.name).join(' + ');
        room.auctionState.lastEventMessage = `Trade accepted! ${fromTeam.code} swapped ${offerNames} for ${reqNames} (${toTeam.code}).`;
      } else {
        trade.status = 'rejected';
        trade.resolvedAt = now;
        room.auctionState.lastEventMessage = `${toTeam.code} declined the proposed trade.`;
      }
      room.trades.unshift(trade);
      this.broadcastRoomState(room, trade.status === 'accepted' ? 'sold' : 'unsold');
      return room;
    }

    room.trades.unshift(trade);
    room.auctionState.lastEventMessage = `${fromTeam.code} proposed a trade with ${toTeam.code}.`;
    this.broadcastRoomState(room);
    return room;
  }

  public respondToTrade(
    roomCode: string,
    userId: string,
    tradeId: string,
    action: 'accept' | 'reject' | 'cancel',
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.auctionState.status !== 'trade') {
      throw new Error('Trade window is closed.');
    }
    const trade = room.trades?.find((t) => t.id === tradeId);
    if (!trade) throw new Error('Trade proposal not found.');
    if (trade.status !== 'pending') throw new Error('This trade has already been resolved.');

    const callerTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!callerTeam) throw new Error('You must control a team to respond to trades.');

    if (action === 'cancel') {
      if (trade.fromTeamId !== callerTeam.id) {
        throw new Error('Only the proposing team can cancel this trade.');
      }
      trade.status = 'cancelled';
      trade.resolvedAt = Date.now();
      this.broadcastRoomState(room);
      return room;
    }

    if (trade.toTeamId !== callerTeam.id) {
      throw new Error('Only the receiving team can accept or reject this trade.');
    }

    if (action === 'reject') {
      trade.status = 'rejected';
      trade.resolvedAt = Date.now();
      room.auctionState.lastEventMessage = `${callerTeam.code} rejected a trade proposal.`;
      this.broadcastRoomState(room);
      return room;
    }

    const offerIds = trade.offerPlayerIds?.length ? trade.offerPlayerIds : [trade.offerPlayerId];
    const reqIds = trade.requestPlayerIds?.length ? trade.requestPlayerIds : [trade.requestPlayerId];
    const offerPurchases = offerIds
      .map((id) => room.purchases.find((p) => p.playerId === id && p.teamId === trade.fromTeamId))
      .filter((p): p is PurchaseRecord => Boolean(p));
    const reqPurchases = reqIds
      .map((id) => room.purchases.find((p) => p.playerId === id && p.teamId === trade.toTeamId))
      .filter((p): p is PurchaseRecord => Boolean(p));

    if (offerPurchases.length !== offerIds.length || reqPurchases.length !== reqIds.length) {
      trade.status = 'cancelled';
      trade.resolvedAt = Date.now();
      this.broadcastRoomState(room);
      throw new Error('One of the players is no longer on the original team.');
    }

    const fromTeam = room.teams.find((t) => t.id === trade.fromTeamId);
    const offerCash = trade.offerCashLakhs ?? 0;
    const reqCash = trade.requestCashLakhs ?? 0;

    const check = validateTradeSwap({
      fromTeamId: trade.fromTeamId,
      toTeamId: trade.toTeamId,
      offerPlayers: offerPurchases.map((p) => p.player),
      requestPlayers: reqPurchases.map((p) => p.player),
      offerCashLakhs: offerCash,
      requestCashLakhs: reqCash,
      fromTeamPurseLakhs: fromTeam?.purseLakhs,
      toTeamPurseLakhs: callerTeam.purseLakhs,
      existingTrades: room.trades ?? [],
      settings: room.settings,
      purchases: room.purchases,
    });
    if (!check.valid) {
      throw new Error(check.reason ?? 'Trade violates squad or trade rules.');
    }

    this.executeTradeSwap(
      room,
      trade.fromTeamId,
      trade.toTeamId,
      offerIds,
      reqIds,
      offerCash,
      reqCash,
    );
    trade.status = 'accepted';
    trade.resolvedAt = Date.now();
    room.auctionState.lastEventMessage = `Trade completed! ${fromTeam?.code ?? ''} and ${callerTeam.code} finalized a swap.`;
    this.broadcastRoomState(room, 'sold');
    return room;
  }

  private executeTradeSwap(
    room: AuctionRoom,
    fromTeamId: string,
    toTeamId: string,
    offerPlayerIds: string[],
    requestPlayerIds: string[],
    offerCashLakhs = 0,
    requestCashLakhs = 0,
  ) {
    const fromTeam = room.teams.find((t) => t.id === fromTeamId);
    const toTeam = room.teams.find((t) => t.id === toTeamId);
    if (!fromTeam || !toTeam) return;

    for (const pid of offerPlayerIds) {
      const pur = room.purchases.find((p) => p.playerId === pid && p.teamId === fromTeamId);
      if (pur) {
        pur.teamId = toTeam.id;
        pur.teamCode = toTeam.code;
        pur.teamName = toTeam.name;
      }
    }
    for (const pid of requestPlayerIds) {
      const pur = room.purchases.find((p) => p.playerId === pid && p.teamId === toTeamId);
      if (pur) {
        pur.teamId = fromTeam.id;
        pur.teamCode = fromTeam.code;
        pur.teamName = fromTeam.name;
      }
    }

    const netCashToToTeam = Math.round((offerCashLakhs || 0) - (requestCashLakhs || 0));
    if (netCashToToTeam !== 0) {
      fromTeam.purseLakhs = Math.max(0, fromTeam.purseLakhs - netCashToToTeam);
      toTeam.purseLakhs = Math.max(0, toTeam.purseLakhs + netCashToToTeam);
    }
  }

  private syncFinalResult(room: AuctionRoom) {
    const soldIds = new Set(room.purchases.map((p) => p.playerId));
    const unsoldPlayers = room.players.filter((p) => !soldIds.has(p.id));
    const report = computeFinalAwards(room.teams, room.purchases, unsoldPlayers);
    void syncAuctionResultToSupabase(room, report);
  }

  public skipOrUnsoldCurrent(_roomCode: string, _hostUserId: string, _markUnsold: boolean): AuctionRoom {
    throw new Error('Hosts cannot skip players during the auction. Unsold lots resolve automatically when the clock expires.');
  }

  public passCurrentPlayer(roomCode: string, userId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!team) throw new Error('You do not control a team in this room.');
    if (room.auctionState.highestBidderTeamId === team.id) {
      throw new Error('Cannot pass while holding the highest bid.');
    }

    team.passedCurrentPlayer = true;
    room.auctionState.lastEventMessage = `${team.code} passed on ${room.auctionState.currentPlayer?.name ?? 'player'}.`;
    this.broadcastRoomState(room);
    return room;
  }

  public updateUserTargets(
    roomCode: string,
    userId: string,
    payload: {
      togglePlayerId?: string;
      autoBidCapLakhs?: number | null;
    },
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');

    if (!room.targetPlayerIdsByUser) room.targetPlayerIdsByUser = {};
    if (!room.autoBidCapLakhsByUser) room.autoBidCapLakhsByUser = {};

    if (payload.togglePlayerId) {
      const currentList = room.targetPlayerIdsByUser[userId] ?? [];
      const exists = currentList.includes(payload.togglePlayerId);
      room.targetPlayerIdsByUser[userId] = exists
        ? currentList.filter((id) => id !== payload.togglePlayerId)
        : [...currentList, payload.togglePlayerId];
    }

    if (payload.autoBidCapLakhs !== undefined) {
      room.autoBidCapLakhsByUser[userId] =
        payload.autoBidCapLakhs === null
          ? null
          : Math.max(0, Math.round(payload.autoBidCapLakhs));
    }

    this.broadcastRoomState(room);
    return room;
  }

  public updateTeamLineup(
    roomCode: string,
    userId: string,
    lineup: Partial<TeamLineup>,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!team) throw new Error('You must control a franchise to arrange a lineup.');

    const ownedPlayerIds = new Set(
      room.purchases.filter((p) => p.teamId === team.id).map((p) => p.playerId),
    );
    const clean = sanitizeTeamLineup(lineup, ownedPlayerIds);
    room.lineupsByTeamId = {
      ...(room.lineupsByTeamId ?? {}),
      [team.id]: clean,
    };
    this.broadcastRoomState(room);
    return room;
  }

  public fastForwardCurrent(_roomCode: string, _userId: string): AuctionRoom {
    throw new Error('Fast forward is disabled during live auctions.');
  }

  public addChatMessage(
    roomCode: string,
    user: AuthUser,
    payload: {
      text?: string;
      mediaType?: 'gif' | 'image';
      mediaUrl?: string;
    },
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');

    const cleanText = typeof payload.text === 'string' ? payload.text.trim().slice(0, 500) : '';
    let mediaUrl: string | undefined;
    let mediaType: 'gif' | 'image' | undefined;

    if (typeof payload.mediaUrl === 'string' && payload.mediaUrl.trim()) {
      const candidate = payload.mediaUrl.trim();
      const isSafeDataImage =
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(candidate) &&
        candidate.length <= 950_000;
      let isSafeHttps = false;
      if (candidate.length <= 2048) {
        try {
          const parsed = new URL(candidate);
          isSafeHttps = parsed.protocol === 'https:';
        } catch {
          isSafeHttps = false;
        }
      }
      if (!isSafeDataImage && !isSafeHttps) {
        throw new Error('Only HTTPS links or PNG, JPG, WebP, and GIF images are allowed.');
      }
      mediaUrl = candidate;
      mediaType =
        payload.mediaType === 'gif' ||
        candidate.startsWith('data:image/gif') ||
        /\.gif(\?|$)/i.test(candidate)
          ? 'gif'
          : 'image';
    }

    if (!cleanText && !mediaUrl) {
      throw new Error('Enter a message or attach an emoji, GIF, or image.');
    }

    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
    const msg: RoomChatMessage = {
      id: `chat_${crypto.randomUUID()}`,
      roomId: room.id,
      userId: user.id,
      senderName: user.username,
      teamCode: team?.code ?? null,
      teamColor: team?.primaryColor ?? null,
      text: cleanText || undefined,
      mediaType,
      mediaUrl,
      createdAt: Date.now(),
    };

    const existing = room.chatMessages ?? [];
    room.chatMessages = [...existing, msg].slice(-120);
    this.broadcastRoomState(room);
    return room;
  }

  public placeBid(params: {
    roomCode: string;
    teamId: string;
    amountLakhs: number;
    actorUserId?: string;
    isBot?: boolean;
  }): AuctionRoom {
    const { roomCode, teamId, amountLakhs, actorUserId, isBot } = params;
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');

    if (this.roomLocks.has(room.id)) {
      throw new Error('Another bid is settling right now. Try again!');
    }
    this.roomLocks.add(room.id);

    try {
      const team = room.teams.find((t) => t.id === teamId);
      if (!isBot && actorUserId && team?.ownerUserId !== actorUserId) {
        throw new Error('You can only bid for your assigned franchise.');
      }

      if (!isBot && room.auctionState.currentPlayer) {
        const hasCurrent =
          room.auctionState.highestBidderTeamId !== null && room.auctionState.currentBidLakhs > 0;
        const expectedStepped = getNextSteppedBidLakhs(
          room.auctionState.currentBidLakhs,
          room.auctionState.currentPlayer.basePriceLakhs,
          hasCurrent,
        );
        if (amountLakhs !== expectedStepped) {
          throw new Error(`Next valid bid is ${formatLakhs(expectedStepped)}.`);
        }
      }

      const check = validateBid({
        team,
        player: room.auctionState.currentPlayer,
        bidAmountLakhs: amountLakhs,
        auctionState: room.auctionState,
        settings: room.settings,
        purchases: room.purchases,
      });

      if (!check.valid || !team || !room.auctionState.currentPlayer) {
        throw new Error(check.reason ?? 'Bid rejected.');
      }

      const now = Date.now();
      const prevAmount = room.auctionState.currentBidLakhs;
      const prevTeamId = room.auctionState.highestBidderTeamId;
      const prevBidderName = room.auctionState.highestBidderName;
      const wasLastMinute = room.auctionState.deadlineAt - now <= 2500 && prevTeamId !== null;
      const player = room.auctionState.currentPlayer;

      // Record bid
      const bidRecord: BidRecord = {
        id: `bid_${crypto.randomUUID()}`,
        roomId: room.id,
        playerId: player.id,
        playerName: player.name,
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        bidderName: team.ownerName,
        isBot: Boolean(isBot),
        amountLakhs,
        previousAmountLakhs: prevAmount,
        createdAt: now,
      };
      room.bids.unshift(bidRecord);
      if (room.bids.length > 250) room.bids = room.bids.slice(0, 250);

      // Update auction state & reset timer cleanly (cancels Going Once/Twice)
      room.auctionState.currentBidLakhs = amountLakhs;
      room.auctionState.highestBidderTeamId = team.id;
      room.auctionState.highestBidderTeamCode = team.code;
      room.auctionState.highestBidderName = team.ownerName;
      room.auctionState.bidCountOnCurrentPlayer += 1;
      if (!room.auctionState.distinctBiddersOnCurrentPlayer.includes(team.id)) {
        room.auctionState.distinctBiddersOnCurrentPlayer.push(team.id);
      }
      room.auctionState.phase = 'bidding';
      room.auctionState.phaseStartedAt = now;
      const fullTimerMs = room.settings.timerSeconds * 1000;
      const remainingMs = Math.max(0, room.auctionState.deadlineAt - now);
      const humanCount = room.teams.filter((t) => t.ownerType === 'human').length;
      const isHumanMultiplayer = room.mode !== 'solo' && humanCount >= 2;
      const minBidWindowMs = isHumanMultiplayer ? 3500 : 5000;
      const resetMs =
        prevAmount === 0
          ? fullTimerMs
          : Math.min(fullTimerMs, Math.max(minBidWindowMs, remainingMs));
      room.auctionState.deadlineAt = now + resetMs;
      // Keep next rival response crisp when humans are actively bidding
      if (!isBot && isHumanMultiplayer) {
        this.lastBotTickByRoom.set(room.id, now);
        this.nextBotDelayByRoom.set(room.id, 300 + Math.round(Math.random() * 400));
      }
      room.auctionState.sequenceId += 1;
      room.auctionState.lastEventMessage = `${team.code} bid ${formatLakhs(amountLakhs)} for ${player.name}`;
      team.passedCurrentPlayer = false;

      // Determine commentary event & visual/sound cues
      let soundCue = 'bid';
      let fxTier: '15cr' | '20cr' | '25cr' | undefined;
      let cmtEvent: CommentaryEventType = 'BID';
      const bidJump = prevAmount > 0 ? amountLakhs - prevAmount : amountLakhs - player.basePriceLakhs;

      if (amountLakhs >= 2500 && prevAmount < 2500) {
        cmtEvent = 'ABOVE_25CR';
        soundCue = 'mass_drum';
        fxTier = '25cr';
      } else if (amountLakhs >= 2000 && prevAmount < 2000) {
        cmtEvent = 'ABOVE_20CR';
        soundCue = 'shock';
        fxTier = '20cr';
      } else if (amountLakhs >= 1500 && prevAmount < 1500) {
        cmtEvent = 'ABOVE_15CR';
        soundCue = 'high_bid';
        fxTier = '15cr';
      } else if (amountLakhs >= 1000 && prevAmount < 1000) {
        cmtEvent = 'ABOVE_10CR';
        soundCue = 'high_bid';
      } else if (amountLakhs >= 500 && prevAmount < 500) {
        cmtEvent = 'ABOVE_5CR';
        soundCue = 'high_bid';
      } else if (wasLastMinute) {
        cmtEvent = 'LAST_MINUTE_BID';
        soundCue = 'shock';
      } else if (prevAmount === 0) {
        cmtEvent = isBot && bidJump >= 100 ? 'BOT_SURPRISE_BID' : 'FIRST_BID';
      } else if (bidJump >= 200) {
        cmtEvent = 'AGGRESSIVE_BID';
        soundCue = 'high_bid';
      } else if (isBot && (bidJump >= 100 || Math.random() < 0.28)) {
        cmtEvent = 'BOT_SURPRISE_BID';
      } else if (
        room.auctionState.distinctBiddersOnCurrentPlayer.length >= 3 &&
        Math.random() < 0.55
      ) {
        cmtEvent = 'MULTIPLE_TEAMS';
        soundCue = 'high_bid';
      } else if (
        room.auctionState.bidCountOnCurrentPlayer >= 5 &&
        room.auctionState.distinctBiddersOnCurrentPlayer.length >= 2 &&
        Math.random() < 0.5
      ) {
        cmtEvent = 'BIDDING_WAR';
        soundCue = 'high_bid';
      } else if (prevTeamId && prevTeamId !== team.id && Math.random() < 0.35) {
        cmtEvent = 'OUTBID';
      } else if (amountLakhs >= 1200 && Math.random() < 0.2) {
        cmtEvent = 'MOVIE_MEME';
      }

      const cmtMeta = this.appendCommentary(room, cmtEvent, {
        playerName: player.name,
        teamName: team.name,
        teamCode: team.code,
        bidAmountCr: formatLakhs(amountLakhs),
        basePriceCr: formatLakhs(player.basePriceLakhs),
        remainingBudgetCr: formatLakhs(team.purseLakhs - amountLakhs),
        outbidByCr: formatLakhs(amountLakhs - prevAmount),
        bidderName: team.ownerName,
        previousBidderName: prevBidderName ?? 'rival',
        isBot,
      });

      if (cmtMeta.hasGuest && soundCue === 'bid') {
        soundCue = 'guest_entry';
      }

      this.broadcastRoomState(room, soundCue, fxTier);
      return room;
    } finally {
      this.roomLocks.delete(room.id);
    }
  }

  private settleCurrentPlayer(room: AuctionRoom) {
    if (this.roomLocks.has(room.id)) return;
    this.roomLocks.add(room.id);

    try {
      const state = room.auctionState;
      const player = state.currentPlayer;
      if (!player || state.phase === 'sold' || state.phase === 'unsold') return;

      // Prevent duplicate purchase
      if (room.purchases.some((p) => p.playerId === player.id)) {
        this.advanceToNextPlayer(room, 'Moving to next player.');
        this.broadcastRoomState(room);
        return;
      }

      if (state.highestBidderTeamId && state.currentBidLakhs > 0) {
        const winningTeam = room.teams.find((t) => t.id === state.highestBidderTeamId);
        if (winningTeam && winningTeam.purseLakhs >= state.currentBidLakhs) {
          // Offer RTM strictly to the player's former franchise (humans & bots!)
          const limits = getFormatLimits(room.settings);
          if (limits.playMode === 'auction' && limits.rtmCards > 0) {
            const formerTeamCode = getPlayerFormerTeamCode(player);
            if (formerTeamCode) {
              const isOS = isPlayerOverseas(player);
              const formerTeam = room.teams.find((t) => {
                if (t.code !== formerTeamCode) return false;
                if (t.id === winningTeam.id) return false;
                if ((t.rtmRemaining ?? 0) <= 0) return false;
                if (t.purseLakhs < state.currentBidLakhs) return false;
                const counts = getTeamRestrictionCounts(t.id, room.purchases);
                if (counts.squadCount >= limits.maxSquadSize) return false;
                if (isOS && counts.overseasCount >= limits.maxOverseas) return false;
                if (!isOS && counts.indianCount >= limits.maxIndian) return false;
                return true;
              });

              if (formerTeam) {
                if (
                  formerTeam.ownerType === 'bot' ||
                  formerTeam.isBotTakeover ||
                  !formerTeam.connected
                ) {
                  // Bot automatically decides whether to exercise RTM using model-ready FMV & purse reserve
                  const counts = getTeamRestrictionCounts(formerTeam.id, room.purchases);
                  const slotsLeft = Math.max(0, limits.maxSquadSize - counts.squadCount - 1);
                  const minReserve = slotsLeft * 50;
                  const fairLakhs =
                    typeof player.fairMarketValueCr === 'number' && player.fairMarketValueCr > 0
                      ? player.fairMarketValueCr * 100
                      : player.overallRating >= 93
                        ? 2000
                        : player.overallRating >= 88
                          ? 1400
                          : player.overallRating >= 83
                            ? 850
                            : 450;
                  const maxCapLakhs =
                    typeof player.maxAiBidCapCr === 'number' && player.maxAiBidCapCr > 0
                      ? player.maxAiBidCapCr * 100
                      : fairLakhs * 1.18;
                  const priceOk =
                    state.currentBidLakhs <= maxCapLakhs &&
                    state.currentBidLakhs <= fairLakhs * 1.18;
                  const purseOk = formerTeam.purseLakhs - state.currentBidLakhs >= minReserve;
                  const isConfirmedRtm = player.rtmUsed === 'Yes' && player.rtmTeam?.toUpperCase() === formerTeam.code.toUpperCase();
                  const shouldRtm =
                    priceOk &&
                    purseOk &&
                    Math.random() < (isConfirmedRtm ? 0.85 : player.overallRating >= 90 ? 0.75 : 0.45);
                  if (shouldRtm) {
                    formerTeam.rtmRemaining = Math.max(0, (formerTeam.rtmRemaining ?? 0) - 1);
                    this.finalizePlayerSale(room, formerTeam, player, state.currentBidLakhs, true);
                    return;
                  }
                } else {
                  const now = Date.now();
                  state.phase = 'rtm';
                  state.rtmPending = {
                    playerId: player.id,
                    winningTeamId: winningTeam.id,
                    winningTeamCode: winningTeam.code,
                    formerTeamCode: formerTeam.code,
                    amountLakhs: state.currentBidLakhs,
                    eligibleTeamIds: [formerTeam.id],
                    deadlineAt: now + 7000,
                  };
                  state.deadlineAt = now + 7000;
                  state.sequenceId += 1;
                  state.lastEventMessage = `RTM Window! Former team ${formerTeam.code} can match ${formatLakhs(state.currentBidLakhs)} for ${player.name}.`;
                  this.broadcastRoomState(room, 'going_twice');
                  return;
                }
              }
            }
          }

          this.finalizePlayerSale(room, winningTeam, player, state.currentBidLakhs, false);
          return;
        }
      }

      // Mark UNSOLD
      state.phase = 'unsold';
      state.sequenceId += 1;
      if (!state.unsoldPlayerIds.includes(player.id)) {
        state.unsoldPlayerIds.push(player.id);
      }
      state.lastEventMessage = `UNSOLD! No franchise bid for ${player.name}.`;
      const isStarPlayer = player.overallRating >= 85 || player.basePriceLakhs >= 150;
      this.appendCommentary(room, isStarPlayer ? 'UNSOLD_STAR' : 'UNSOLD', {
        playerName: player.name,
        basePriceCr: formatLakhs(player.basePriceLakhs),
      });
      this.broadcastRoomState(room, isStarPlayer ? 'sad_trombone' : 'unsold');

      const unsoldDelayMs =
        room.mode !== 'solo' && room.teams.filter((t) => t.ownerType === 'human').length >= 2
          ? 1400
          : 2200;
      setTimeout(() => {
        if (room.auctionState.status === 'live' && room.auctionState.phase === 'unsold') {
          this.advanceToNextPlayer(room, `Moving to next player!`);
          this.broadcastRoomState(room);
        }
      }, unsoldDelayMs);
    } finally {
      this.roomLocks.delete(room.id);
    }
  }

  private finalizePlayerSale(
    room: AuctionRoom,
    winningTeam: AuctionRoom['teams'][number],
    player: Player,
    amountLakhs: number,
    viaRtm: boolean,
  ) {
    const state = room.auctionState;
    const prevHighestSold = room.purchases.reduce((m, p) => Math.max(m, p.priceLakhs), 0);
    const isRecordSale =
      room.purchases.length >= 2 && amountLakhs > prevHighestSold && amountLakhs >= 1000;

    winningTeam.purseLakhs -= amountLakhs;
    const purchase: PurchaseRecord = {
      id: `pur_${crypto.randomUUID()}`,
      roomId: room.id,
      playerId: player.id,
      player,
      teamId: winningTeam.id,
      teamCode: winningTeam.code,
      teamName: winningTeam.name,
      priceLakhs: amountLakhs,
      isBot: winningTeam.ownerType === 'bot',
      botPersonality: winningTeam.botProfile?.personality,
      purchasedAt: Date.now(),
    };
    room.purchases.push(purchase);
    void syncPurchaseToSupabase(room.code, purchase);
    state.phase = 'sold';
    state.rtmPending = null;
    state.highestBidderTeamId = winningTeam.id;
    state.highestBidderTeamCode = winningTeam.code;
    state.highestBidderName = winningTeam.ownerName;
    state.currentBidLakhs = amountLakhs;
    state.sequenceId += 1;
    state.lastEventMessage = viaRtm
      ? `RTM! ${winningTeam.name} matched ${formatLakhs(amountLakhs)} for ${player.name}.`
      : `SOLD! ${player.name} joins ${winningTeam.name} for ${formatLakhs(amountLakhs)}.`;

    const expectedLakhs = Math.max(player.basePriceLakhs * 2, player.overallRating * 8);
    const teamSquadSize = room.purchases.filter((p) => p.teamId === winningTeam.id).length;

    let cmtEvent: CommentaryEventType = 'SOLD';
    if (isRecordSale) {
      cmtEvent = 'RECORD_PURCHASE';
    } else if (teamSquadSize >= room.settings.maxSquadSize) {
      cmtEvent = 'SQUAD_COMPLETE';
    } else if (winningTeam.purseLakhs < 200) {
      cmtEvent = 'BANKRUPTCY';
    } else if (
      winningTeam.purseLakhs < Math.max(600, Math.round(winningTeam.startingPurseLakhs * 0.12)) &&
      Math.random() < 0.6
    ) {
      cmtEvent = 'PURSE_LOW';
    } else if (winningTeam.ownerType === 'bot' && Math.random() < 0.45) {
      cmtEvent = 'BOT_WIN';
    } else if (amountLakhs >= Math.max(700, expectedLakhs * 1.45)) {
      cmtEvent = 'ABOVE_VALUE';
    } else if (amountLakhs <= Math.max(50, player.basePriceLakhs * 1.25)) {
      cmtEvent = 'CHEAP_BUY';
    }

    this.appendCommentary(room, cmtEvent, {
      playerName: player.name,
      teamName: winningTeam.name,
      teamCode: winningTeam.code,
      bidAmountCr: formatLakhs(amountLakhs),
      basePriceCr: formatLakhs(player.basePriceLakhs),
      remainingBudgetCr: formatLakhs(winningTeam.purseLakhs),
      bidderName: winningTeam.ownerName,
      squadCount: teamSquadSize,
      isBot: winningTeam.ownerType === 'bot',
    });

    const soundCue = isRecordSale
      ? 'mass_drum'
      : winningTeam.purseLakhs < 200
        ? 'sad_trombone'
        : winningTeam.ownerType === 'bot'
          ? 'bot_win'
          : 'sold';
    this.broadcastRoomState(room, soundCue);

    const soldDelayMs =
      room.mode !== 'solo' && room.teams.filter((t) => t.ownerType === 'human').length >= 2
        ? 1800
        : 2600;
    setTimeout(() => {
      if (room.auctionState.status === 'live' && room.auctionState.phase === 'sold') {
        this.advanceToNextPlayer(room, 'Next player up!');
        this.broadcastRoomState(room);
      }
    }, soldDelayMs);
  }

  private advanceToNextPlayer(room: AuctionRoom, message: string) {
    const nextIdx = room.auctionState.currentPlayerIndex + 1;
    const now = Date.now();
    for (const t of room.teams) {
      t.passedCurrentPlayer = false;
    }

    if (nextIdx >= room.players.length) {
      this.enterTradeWindow(
        room,
        'Auction completed! Post-auction trade window is now open.',
      );
      this.broadcastRoomState(room, 'auction_finish');
      return;
    }

    const nextPlayer = room.players[nextIdx];
    room.auctionState.currentPlayerIndex = nextIdx;
    room.auctionState.currentPlayer = nextPlayer;
    room.auctionState.phase = 'bidding';
    room.auctionState.currentBidLakhs = 0;
    room.auctionState.highestBidderTeamId = null;
    room.auctionState.highestBidderTeamCode = null;
    room.auctionState.highestBidderName = null;
    room.auctionState.bidCountOnCurrentPlayer = 0;
    room.auctionState.distinctBiddersOnCurrentPlayer = [];
    room.auctionState.phaseStartedAt = now;
    room.auctionState.deadlineAt = now + room.settings.timerSeconds * 1000;
    room.auctionState.sequenceId += 1;
    room.auctionState.lastEventMessage = message;
    room.auctionState.dropoutFeed = [];

    this.appendCommentary(room, 'PLAYER_ENTER', {
      playerName: nextPlayer.name,
      basePriceCr: formatLakhs(nextPlayer.basePriceLakhs),
    });
  }

  private tickAllRooms() {
    const now = Date.now();
    for (const room of store.getRooms()) {
      const state = room.auctionState;
      if (state.status === 'trade') {
        if (state.tradeWindowDeadlineAt && now >= state.tradeWindowDeadlineAt) {
          this.finalizeSeasonFromTradeWindow(room);
        }
        continue;
      }
      if (state.status !== 'live') continue;

      const limits = getFormatLimits(room.settings);
      if (limits.playMode === 'draft' && room.draftState) {
        const currentTeam = room.teams.find((t) => t.id === room.draftState?.currentTeamId);
        if (currentTeam && (currentTeam.ownerType === 'bot' || currentTeam.isBotTakeover || !currentTeam.connected)) {
          const lastPick = this.lastDraftBotPickByRoom.get(room.id) ?? 0;
          if (now - lastPick >= 900) {
            this.runBotDraftPick(room, currentTeam);
          }
        }
        continue;
      }

      if (state.phase === 'sold' || state.phase === 'unsold') continue;

      if (state.phase === 'rtm' && state.rtmPending) {
        if (now >= state.rtmPending.deadlineAt) {
          const winner = room.teams.find((t) => t.id === state.rtmPending?.winningTeamId);
          const player = room.players.find((p) => p.id === state.rtmPending?.playerId);
          const amount = state.rtmPending.amountLakhs;
          state.rtmPending = null;
          if (winner && player) {
            this.finalizePlayerSale(room, winner, player, amount, false);
          }
        }
        continue;
      }

      const timeLeftMs = state.deadlineAt - now;
      const totalMs = room.settings.timerSeconds * 1000;
      const onceThreshold = Math.min(4000, totalMs * 0.4);
      const twiceThreshold = Math.min(2000, totalMs * 0.2);

      if (timeLeftMs <= 0) {
        this.settleCurrentPlayer(room);
        continue;
      }

      if (timeLeftMs <= twiceThreshold && state.phase !== 'going_twice') {
        state.phase = 'going_twice';
        state.sequenceId += 1;
        if (state.highestBidderTeamId && state.currentPlayer) {
          this.appendCommentary(room, 'GOING_TWICE', {
            playerName: state.currentPlayer.name,
            teamName: state.highestBidderName ?? '',
            teamCode: state.highestBidderTeamCode ?? '',
            bidAmountCr: formatLakhs(state.currentBidLakhs),
          });
        }
        this.broadcastRoomState(room, 'going_twice');
      } else if (
        timeLeftMs <= onceThreshold &&
        timeLeftMs > twiceThreshold &&
        state.phase === 'bidding'
      ) {
        state.phase = 'going_once';
        state.sequenceId += 1;
        if (state.highestBidderTeamId && state.currentPlayer) {
          this.appendCommentary(room, 'GOING_ONCE', {
            playerName: state.currentPlayer.name,
            teamName: state.highestBidderName ?? '',
            teamCode: state.highestBidderTeamCode ?? '',
            bidAmountCr: formatLakhs(state.currentBidLakhs),
          });
        }
        this.broadcastRoomState(room, 'going_once');
      }

      // Run Human Auto-Bid Targets & Automatic Adaptive AI Tables independently of browser
      const lastBotTick = this.lastBotTickByRoom.get(room.id) ?? 0;
      const isHumanMultiplayer =
        room.mode !== 'solo' && room.teams.filter((t) => t.ownerType === 'human').length >= 2;
      const targetDelay = this.nextBotDelayByRoom.get(room.id) ?? (isHumanMultiplayer ? 450 : 1100);
      if (now - lastBotTick >= targetDelay) {
        this.lastBotTickByRoom.set(room.id, now);
        // Snappy 300–750ms pace in multiplayer with multiple humans; 800–2600ms in solo
        const nextDelay = isHumanMultiplayer
          ? 300 + Math.round(Math.random() * 450)
          : 800 + Math.round(Math.random() * 1800);
        this.nextBotDelayByRoom.set(room.id, nextDelay);
        if (!this.runAutoBidStep(room)) {
          this.runBotStep(room, now);
        }
      }

      // Keep commentary lively during quiet pauses or announce base price if no opening bid yet
      const lastIdle = this.lastIdleBanterByRoom.get(room.id) ?? 0;
      if (
        now - state.phaseStartedAt > 4500 &&
        now - lastIdle > 10000 &&
        state.phase === 'bidding' &&
        state.currentPlayer
      ) {
        this.lastIdleBanterByRoom.set(room.id, now);
        const idleEvent: CommentaryEventType =
          state.bidCountOnCurrentPlayer === 0 ? 'BASE_PRICE' : 'IDLE_BANTER';
        this.appendCommentary(room, idleEvent, {
          playerName: state.currentPlayer.name,
          basePriceCr: formatLakhs(state.currentPlayer.basePriceLakhs),
        });
        this.broadcastRoomState(room);
      }
    }
  }

  private runAutoBidStep(room: AuctionRoom): boolean {
    const player = room.auctionState.currentPlayer;
    if (!player || room.auctionState.status !== 'live') return false;
    const targetsByUser = room.targetPlayerIdsByUser ?? {};
    const capsByUser = room.autoBidCapLakhsByUser ?? {};

    for (const team of room.teams) {
      if (team.ownerType !== 'human' || !team.ownerUserId) continue;
      if (team.passedCurrentPlayer) continue;
      if (room.auctionState.highestBidderTeamId === team.id) continue;

      const userTargets = targetsByUser[team.ownerUserId] ?? [];
      const cap = capsByUser[team.ownerUserId];
      if (!userTargets.includes(player.id) || !cap || cap <= 0) continue;

      const hasCurrent = room.auctionState.highestBidderTeamId !== null && room.auctionState.currentBidLakhs > 0;
      const nextBid = getNextSteppedBidLakhs(
        room.auctionState.currentBidLakhs,
        player.basePriceLakhs,
        hasCurrent,
      );
      if (nextBid > cap) continue;

      try {
        this.placeBid({
          roomCode: room.code,
          teamId: team.id,
          amountLakhs: nextBid,
          actorUserId: team.ownerUserId,
          isBot: false,
        });
        return true;
      } catch {
        // Ignore rule limit / race condition
      }
    }
    return false;
  }

  private runBotDraftPick(room: AuctionRoom, team: AuctionRoom['teams'][number]) {
    const purchasedIds = new Set(room.purchases.map((p) => p.playerId));
    const candidates = room.players
      .filter(
        (p) =>
          !purchasedIds.has(p.id) &&
          validateDraftPick({ team, player: p, settings: room.settings, purchases: room.purchases }).valid,
      )
      .sort((a, b) => b.overallRating - a.overallRating);

    if (candidates.length === 0) {
      this.enterTradeWindow(room, 'Draft complete! Trade window is now open.');
      this.broadcastRoomState(room, 'auction_finish');
      return;
    }

    const pickPool = candidates.slice(0, Math.min(4, candidates.length));
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];
    try {
      this.makeDraftPick({
        roomCode: room.code,
        teamId: team.id,
        playerId: chosen.id,
        isBot: true,
      });
    } catch {
      // ignore transient error
    }
  }

  private runBotStep(room: AuctionRoom, now: number) {
    const hasLiveClients = Array.from(this.clients).some((c) => c.roomCode === room.code);
    const activeTables = room.teams
      .filter((t) => {
        if (t.id === room.auctionState.highestBidderTeamId) return false;
        if (t.ownerType === 'bot') return true;
        // Seamless autopilot takeover if a human owner goes offline mid-auction
        return t.ownerType === 'human' && (t.isBotTakeover || !t.connected) && hasLiveClients;
      })
      .sort(() => Math.random() - 0.5);

    let recordedDropout = false;
    const activePlayer = room.auctionState.currentPlayer;
    for (const table of activeTables) {
      const effectiveTeam =
        table.ownerType === 'bot' && table.botProfile
          ? table
          : {
              ...table,
              ownerType: 'bot' as const,
              botProfile: {
                personality: 'fanboy' as const,
                difficulty: 'medium' as const,
                thinkingDelayMs: 950,
              },
            };

      const decision = decideBotBid({
        team: effectiveTeam,
        auctionState: room.auctionState,
        settings: room.settings,
        purchases: room.purchases,
        nowMs: now,
      });

      if (decision.shouldBid && decision.amountLakhs) {
        try {
          this.placeBid({
            roomCode: room.code,
            teamId: table.id,
            amountLakhs: decision.amountLakhs,
            isBot: true,
          });
          return; // one counter per cycle for realistic broadcast pacing
        } catch {
          // Ignore race or validation rejection and evaluate next table
        }
      } else if (decision.dropoutTag && activePlayer) {
        const feed = room.auctionState.dropoutFeed ?? [];
        const alreadyLogged = feed.some(
          (entry) =>
            entry.playerId === activePlayer.id &&
            entry.teamId === table.id &&
            entry.tag === decision.dropoutTag,
        );
        if (!alreadyLogged) {
          room.auctionState.dropoutFeed = [
            {
              id: `drp_${crypto.randomUUID()}`,
              playerId: activePlayer.id,
              teamId: table.id,
              teamCode: table.code,
              tag: decision.dropoutTag,
              createdAt: now,
            },
            ...feed.filter(
              (entry) =>
                !(entry.playerId === activePlayer.id && entry.teamId === table.id),
            ),
          ].slice(0, 20);
          recordedDropout = true;
        }
      }
    }

    if (recordedDropout) {
      this.broadcastRoomState(room);
    }
  }
}

export const auctionManager = new AuctionManager();
