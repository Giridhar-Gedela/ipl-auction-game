import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import type {
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  BidRecord,
  BotDifficulty,
  BotPersonality,
  CommentaryEventType,
  CommentaryLine,
  GameFormat,
  LobbyChatMessage,
  Player,
  PurchaseRecord,
  RoomMode,
  RoomPrivacy,
  RoomTeam,
  RtmState,
  SeasonFixture,
  TeamMatchPlan,
  TradeProposal,
} from '../shared/types';
import { createInitialTeams, getFranchiseOwnerName } from '../shared/teams';
import {
  classifySaleMeme,
  computeBotMaxValuationLakhs,
  decideBotBid,
  decideBotRtmAction,
  evaluateBotTradeProposal,
  getNextStepIncrement,
} from '../src/game/botEngine';
import {
  CommentaryEngine,
  normalizeIntensity,
  normalizeLanguage,
} from '../src/game/commentaryEngine';
import {
  applyFormatPresetToSettings,
  buildNonRepeatingAuctionSequence,
  canTeamAffordPrice,
  computeFinalAwards,
  computeTeamWeakness,
  DEFAULT_AUCTION_SETTINGS,
  findEligibleRtmTeam,
  formatLakhs,
  getBidIncrementRules,
  getPlayerFairValueLakhs,
  getTeamRestrictionCounts,
  getTradeReadiness,
  validateBid,
} from '../src/game/rules';
import {
  accumulateMatchStats,
  autoBuildTeamMatchPlan,
  computeLiveSeasonPointsTable,
  initializeSeasonState,
  simulateT20Match,
} from '../src/game/seasonSim';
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
const RETENTION_SLABS_LAKHS = [1800, 1400, 1100, 1800, 1400];

export class AuctionManager {
  private clients = new Set<ClientConnection>();
  private commentaryEngines = new Map<string, CommentaryEngine>();
  private lastBotTickByRoom = new Map<string, number>();
  private lastIdleBanterByRoom = new Map<string, number>();
  private roomLocks = new Set<string>();

  constructor() {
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

  private isBotControlledTeam(team: RoomTeam, room: AuctionRoom): boolean {
    if (team.ownerType === 'bot') return true;
    if (
      team.ownerType === 'human' &&
      !team.connected &&
      room.auctionState.status !== 'lobby'
    ) {
      return true;
    }
    return false;
  }

  private getEffectiveBotTeam(team: RoomTeam, room: AuctionRoom, idx = 0): RoomTeam {
    if (team.ownerType === 'bot' && team.botProfile) return team;
    return {
      ...team,
      ownerType: 'bot',
      botProfile: team.botProfile ?? {
        personality: BOT_PERSONALITIES[idx % BOT_PERSONALITIES.length],
        difficulty: room.settings.aiDifficulty ?? 'medium',
        thinkingDelayMs: room.settings.botThinkingDelayMs,
        favoriteNationality: NATIONALITIES[idx % NATIONALITIES.length],
      },
    };
  }

  private markUserConnected(room: AuctionRoom, userId?: string) {
    if (!userId) return;
    const member = room.members.find((m) => m.userId === userId);
    if (member) member.connected = true;
    for (const t of room.teams) {
      if (t.ownerType === 'human' && t.ownerUserId === userId) {
        t.connected = true;
      }
    }
  }

  private resolvePendingTradesForOfflineTeams(room: AuctionRoom): boolean {
    if (!room.trades || room.trades.length === 0) return false;
    let changed = false;
    for (const tr of room.trades) {
      if (tr.status !== 'pending') continue;
      const toTeam = room.teams.find((t) => t.id === tr.toTeamId);
      const fromTeam = room.teams.find((t) => t.id === tr.fromTeamId);
      if (!toTeam || !fromTeam) continue;
      if (!this.isBotControlledTeam(toTeam, room)) continue;

      const evalRes = evaluateBotTradeProposal({
        proposal: tr,
        botTeam: this.getEffectiveBotTeam(toTeam, room),
        otherTeam: fromTeam,
        purchases: room.purchases,
        settings: room.settings,
      });
      tr.reason = evalRes.reason;
      if (evalRes.accept) {
        try {
          this.executeTradeSwap(room, tr);
          tr.status = 'accepted';
        } catch {
          tr.status = 'rejected';
          tr.reason = `${toTeam.code} could not complete cash balance.`;
        }
      } else {
        tr.status = 'rejected';
      }
      changed = true;
    }
    return changed;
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
            if (t.ownerUserId === conn.userId) t.connected = false;
          }
          if (room.auctionState.status === 'trade') {
            this.resolvePendingTradesForOfflineTeams(room);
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
    this.markUserConnected(room, conn.userId);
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
    selectedTeamId?: string;
    botCount?: number;
    botDifficulty?: BotDifficulty;
    randomBotPersonalities?: boolean;
    settings?: Partial<AuctionSettings>;
    players?: Player[];
    previousSequenceHash?: string;
  }): AuctionRoom {
    const format: GameFormat = params.settings?.gameFormat ?? DEFAULT_AUCTION_SETTINGS.gameFormat ?? 'mega_auction';
    const withFormat = applyFormatPresetToSettings(DEFAULT_AUCTION_SETTINGS, format);
    const mergedSettings: AuctionSettings = {
      ...withFormat,
      ...(params.settings ?? {}),
    };
    const normLang = normalizeLanguage(mergedSettings.commentaryLanguage);
    const normIntensity = normalizeIntensity(mergedSettings.commentaryIntensity, normLang);
    const rtmPerTeam =
      mergedSettings.enableRtmCards === false
        ? 0
        : Math.min(5, Math.max(1, Math.round(Number(mergedSettings.rtmCardsPerTeam ?? 2))));
    const difficulty: BotDifficulty =
      params.botDifficulty ?? mergedSettings.aiDifficulty ?? 'medium';
    const soloBotCount = Math.min(
      9,
      Math.max(
        1,
        Math.round(
          Number(
            (params.botCount && params.botCount > 0 ? params.botCount : undefined) ??
              mergedSettings.soloBotCount ??
              9,
          ),
        ),
      ),
    );

    const settings: AuctionSettings = {
      ...mergedSettings,
      aiDifficulty: difficulty,
      soloBotCount,
      enableAutoBid: mergedSettings.enableAutoBid !== false,
      enableWeaknessAssist: mergedSettings.enableWeaknessAssist !== false,
      enableRtmCards: mergedSettings.enableRtmCards !== false,
      rtmCardsPerTeam: rtmPerTeam,
      commentaryLanguage: normLang,
      commentaryIntensity: normIntensity,
      commentaryCharacter: 'all',
    };

    const teams = createInitialTeams(settings.startingPurseLakhs);
    for (const t of teams) {
      t.rtmCardsLeft = settings.enableRtmCards === false ? 0 : rtmPerTeam;
    }
    const hostTeamIndex = params.selectedTeamId
      ? teams.findIndex((t) => t.id === params.selectedTeamId)
      : -1;

    if (hostTeamIndex >= 0) {
      teams[hostTeamIndex].ownerType = 'human';
      teams[hostTeamIndex].ownerUserId = params.user.id;
      teams[hostTeamIndex].ownerName = params.user.username;
      teams[hostTeamIndex].connected = true;
    }

    const botCount =
      params.botCount !== undefined
        ? Math.min(9, Math.max(0, params.botCount))
        : 0;

    let botsAssigned = 0;
    const botStartIdx = hostTeamIndex >= 0 ? 0 : 1;
    for (let offset = 0; offset < teams.length && botsAssigned < botCount; offset++) {
      const i = (botStartIdx + offset) % teams.length;
      if (i === hostTeamIndex) continue;
      if (hostTeamIndex < 0 && i === 0 && botCount <= 9) continue;
      const personality = params.randomBotPersonalities
        ? BOT_PERSONALITIES[Math.floor(Math.random() * BOT_PERSONALITIES.length)]
        : BOT_PERSONALITIES[botsAssigned % BOT_PERSONALITIES.length];

      teams[i].ownerType = 'bot';
      teams[i].ownerUserId = `bot_${teams[i].code.toLowerCase()}`;
      teams[i].ownerName = getFranchiseOwnerName(teams[i].code);
      teams[i].connected = true;
      teams[i].botProfile = {
        personality,
        difficulty,
        thinkingDelayMs: settings.botThinkingDelayMs,
        favoriteNationality: NATIONALITIES[botsAssigned % NATIONALITIES.length],
      };
      botsAssigned += 1;
    }

    const rawPool =
      params.players && params.players.length > 0
        ? [...params.players]
        : [...store.getCustomPlayerPool()];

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
      name: params.name.trim() || `${params.user.username}'s Bidding Room`,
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
          teamId: hostTeamIndex >= 0 ? teams[hostTeamIndex].id : null,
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
        lastEventMessage: 'Room created. Waiting for host to start.',
        sequenceId: 1,
        rtmState: null,
      },
      bids: [],
      purchases: [],
      commentary: [],
      autoBidTargets: [],
      targetPlayerIdsByUser: {},
      chatMessages: [],
      trades: [],
      seasonState: null,
      createdAt: now,
      updatedAt: now,
    };

    store.saveRoom(room);
    return room;
  }

  public importSavedRoom(user: AuthUser, snapshot: AuctionRoom): AuctionRoom {
    if (!snapshot || !Array.isArray(snapshot.teams) || !Array.isArray(snapshot.players)) {
      throw new Error('Invalid saved game file. Missing room teams or players.');
    }
    const now = Date.now();
    const cloned: AuctionRoom = JSON.parse(JSON.stringify(snapshot)) as AuctionRoom;
    cloned.id = `rm_${crypto.randomUUID()}`;
    cloned.code = this.generateRoomCode();
    cloned.hostUserId = user.id;
    cloned.hostUsername = user.username;
    cloned.updatedAt = now;

    // Rebind the first human franchise (or team 0) to the importing user
    let myTeam = cloned.teams.find((t) => t.ownerType === 'human');
    if (!myTeam) {
      myTeam = cloned.teams[0];
      myTeam.ownerType = 'human';
    }
    myTeam.ownerUserId = user.id;
    myTeam.ownerName = user.username;
    myTeam.connected = true;

    cloned.members = [
      {
        userId: user.id,
        username: user.username,
        teamId: myTeam.id,
        connected: true,
        isHost: true,
        joinedAt: now,
      },
    ];

    if (cloned.auctionState.status === 'live' || cloned.auctionState.status === 'recall') {
      cloned.auctionState.deadlineAt = now + cloned.settings.timerSeconds * 1000;
    }

    store.saveRoom(cloned);
    return cloned;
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
    }
    this.broadcastRoomState(room);
    return room;
  }

  public sendChatMessage(roomCode: string, user: AuthUser, text: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const clean = text.trim().slice(0, 240);
    if (!clean) throw new Error('Message cannot be empty.');
    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === user.id);
    if (!room.chatMessages) room.chatMessages = [];
    const msg: LobbyChatMessage = {
      id: `chat_${crypto.randomUUID()}`,
      userId: user.id,
      username: user.username,
      teamCode: team?.code,
      text: clean,
      createdAt: Date.now(),
    };
    room.chatMessages.push(msg);
    if (room.chatMessages.length > 80) {
      room.chatMessages = room.chatMessages.slice(-80);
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
    if (targetTeam.ownerType === 'bot' && room.hostUserId !== user.id) {
      throw new Error(`${targetTeam.name} is not available right now.`);
    }

    for (const t of room.teams) {
      if (t.ownerUserId === user.id && t.id !== teamId) {
        t.ownerType = 'empty';
        t.ownerUserId = null;
        t.ownerName = 'Available Franchise';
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
      team.ownerName = 'Available Franchise';
      team.botProfile = null;
      team.connected = false;
    } else {
      const personality = payload.personality ?? 'taklu_uncle';
      const difficulty = payload.difficulty ?? room.settings.aiDifficulty ?? 'medium';
      team.ownerType = 'bot';
      team.ownerUserId = `bot_${team.code.toLowerCase()}`;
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

  public setRoomBotDifficulty(
    roomCode: string,
    hostUserId: string,
    difficulty: BotDifficulty,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can update AI toughness.');

    room.settings.aiDifficulty = difficulty;
    for (const t of room.teams) {
      if (t.ownerType === 'bot' && t.botProfile) {
        t.botProfile.difficulty = difficulty;
      }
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
    let base = { ...room.settings };
    if (partial.gameFormat && partial.gameFormat !== room.settings.gameFormat && room.auctionState.status === 'lobby') {
      base = applyFormatPresetToSettings(base, partial.gameFormat);
    }

    const merged: AuctionSettings = { ...base, ...partial };
    const normLang = normalizeLanguage(merged.commentaryLanguage);
    const normIntensity = normalizeIntensity(merged.commentaryIntensity, normLang);
    merged.commentaryLanguage = normLang;
    merged.commentaryIntensity = normIntensity;
    merged.commentaryCharacter = 'all';
    if (typeof merged.showPlayerStatsDuringBidding !== 'boolean') {
      merged.showPlayerStatsDuringBidding = room.settings.showPlayerStatsDuringBidding !== false;
    }
    merged.enableAutoBid =
      partial.enableAutoBid !== undefined
        ? Boolean(partial.enableAutoBid)
        : room.settings.enableAutoBid !== false;
    merged.enableWeaknessAssist =
      partial.enableWeaknessAssist !== undefined
        ? Boolean(partial.enableWeaknessAssist)
        : room.settings.enableWeaknessAssist !== false;
    merged.aiDifficulty = partial.aiDifficulty ?? room.settings.aiDifficulty ?? 'medium';
    merged.soloBotCount = Math.min(
      9,
      Math.max(1, Math.round(Number(partial.soloBotCount ?? room.settings.soloBotCount ?? 9))),
    );
    merged.enableRtmCards = merged.enableRtmCards !== false;
    merged.rtmCardsPerTeam = Math.min(
      5,
      Math.max(1, Math.round(Number(merged.rtmCardsPerTeam ?? room.settings.rtmCardsPerTeam ?? 2))),
    );
    room.settings = merged;

    if (room.auctionState.status === 'lobby') {
      const targetRtm = merged.enableRtmCards ? merged.rtmCardsPerTeam : 0;
      for (const t of room.teams) {
        if (room.settings.startingPurseLakhs !== prevPurse) {
          t.purseLakhs = room.settings.startingPurseLakhs;
          t.startingPurseLakhs = room.settings.startingPurseLakhs;
        }
        t.rtmCardsLeft = targetRtm;
      }
    }

    for (const t of room.teams) {
      if (t.botProfile) {
        if (partial.botThinkingDelayMs) {
          t.botProfile.thinkingDelayMs = partial.botThinkingDelayMs;
        }
        if (partial.aiDifficulty) {
          t.botProfile.difficulty = partial.aiDifficulty;
        }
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
    const hasHuman = room.teams.some((t) => t.ownerType === 'human');
    if (!hasHuman) {
      const openPool = room.teams.filter((t) => t.ownerType === 'empty');
      const fallbackPool = openPool.length > 0 ? openPool : room.teams;
      const chosen = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
      if (chosen) {
        chosen.ownerType = 'human';
        chosen.ownerUserId = room.hostUserId;
        chosen.ownerName = room.hostUsername;
        chosen.botProfile = null;
        chosen.connected = true;
        const hostMem = room.members.find((m) => m.userId === room.hostUserId);
        if (hostMem) hostMem.teamId = chosen.id;
      }
    }

    // Auto-fill unclaimed franchises silently using configured AI toughness & real IPL owner names
    const sampleBotDiff: BotDifficulty =
      room.settings.aiDifficulty ??
      room.teams.find((t) => t.botProfile)?.botProfile?.difficulty ??
      'medium';

    let botQuota =
      room.mode === 'solo'
        ? Math.min(9, Math.max(1, room.settings.soloBotCount ?? 9))
        : room.teams.length;
    let currentBotCount = room.teams.filter((t) => t.ownerType === 'bot').length;

    for (let i = 0; i < room.teams.length; i++) {
      const t = room.teams[i];
      if (t.ownerType === 'empty' && currentBotCount < botQuota) {
        t.ownerType = 'bot';
        t.ownerUserId = `bot_${t.code.toLowerCase()}`;
        t.ownerName = getFranchiseOwnerName(t.code);
        t.connected = true;
        t.botProfile = {
          personality: BOT_PERSONALITIES[i % BOT_PERSONALITIES.length],
          difficulty: sampleBotDiff,
          thinkingDelayMs: room.settings.botThinkingDelayMs,
          favoriteNationality: NATIONALITIES[i % NATIONALITIES.length],
        };
        currentBotCount += 1;
      } else if (t.ownerType === 'bot' && t.botProfile) {
        t.botProfile.difficulty = sampleBotDiff;
        t.ownerName = getFranchiseOwnerName(t.code);
      }
      t.passedCurrentPlayer = false;
      if (typeof t.rtmCardsLeft !== 'number') {
        t.rtmCardsLeft =
          room.settings.enableRtmCards === false ? 0 : (room.settings.rtmCardsPerTeam ?? 2);
      }
    }

    const isDraft = room.settings.pickMode === 'draft';
    const draftOrderTeamIds = isDraft ? room.teams.map((t) => t.id) : undefined;

    room.auctionState = {
      status: 'live',
      phase: 'bidding',
      currentPlayerIndex: 0,
      currentPlayer: isDraft ? null : room.players[0],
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
      lastEventMessage: isDraft
        ? `Snake Draft Started! ${room.teams[0].code} is on the clock.`
        : `Auction Started! ${room.players[0].name} is on the block.`,
      sequenceId: room.auctionState.sequenceId + 1,
      draftOrderTeamIds,
      draftPickNumber: isDraft ? 0 : undefined,
      isRecallRound: false,
      recallUsedPlayerIds: [],
      latestMeme: null,
      rtmState: null,
    };

    if (!isDraft && room.players[0]) {
      this.appendCommentary(room, 'AUCTION_START', {
        playerName: room.players[0].name,
        basePriceCr: formatLakhs(room.players[0].basePriceLakhs),
      });
      this.appendCommentary(room, 'PLAYER_ENTER', {
        playerName: room.players[0].name,
        basePriceCr: formatLakhs(room.players[0].basePriceLakhs),
      });
    }

    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  public getCurrentDraftTeam(room: AuctionRoom) {
    const order = room.auctionState.draftOrderTeamIds;
    const pick = room.auctionState.draftPickNumber ?? 0;
    if (!order || order.length === 0) return null;
    const n = order.length;
    const round = Math.floor(pick / n);
    const offset = pick % n;
    const idx = round % 2 === 0 ? offset : n - 1 - offset;
    const teamId = order[idx];
    return room.teams.find((t) => t.id === teamId) ?? null;
  }

  public makeDraftPick(
    roomCode: string,
    actorUserId: string | undefined,
    playerId: string,
    isBot = false,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.settings.pickMode !== 'draft') throw new Error('Room is not in Draft mode.');
    if (room.auctionState.status !== 'live') throw new Error('Draft is not active.');

    const activeTeam = this.getCurrentDraftTeam(room);
    if (!activeTeam) throw new Error('No draft turn active.');
    if (!isBot && actorUserId && activeTeam.ownerUserId !== actorUserId) {
      throw new Error(`Wait your turn — ${activeTeam.code} is on the clock.`);
    }
    if (!isBot && actorUserId) {
      this.markUserConnected(room, actorUserId);
    }

    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw new Error('Player not found.');
    if (room.purchases.some((p) => p.playerId === playerId)) {
      throw new Error(`${player.name} has already been drafted.`);
    }

    const draftPrice = Math.min(activeTeam.purseLakhs, player.basePriceLakhs);
    const check = validateBid({
      team: activeTeam,
      player,
      bidAmountLakhs: draftPrice,
      auctionState: { ...room.auctionState, currentPlayer: player, highestBidderTeamId: null },
      settings: room.settings,
      purchases: room.purchases,
    });
    if (!check.valid) {
      throw new Error(check.reason ?? 'Draft pick breaks squad restrictions.');
    }

    activeTeam.purseLakhs -= draftPrice;
    const purchase: PurchaseRecord = {
      id: `pur_${crypto.randomUUID()}`,
      roomId: room.id,
      playerId: player.id,
      player,
      teamId: activeTeam.id,
      teamCode: activeTeam.code,
      teamName: activeTeam.name,
      priceLakhs: draftPrice,
      isBot: activeTeam.ownerType === 'bot',
      botPersonality: activeTeam.botProfile?.personality,
      purchasedAt: Date.now(),
    };
    room.purchases.push(purchase);
    void syncPurchaseToSupabase(room.code, purchase);

    room.auctionState.draftPickNumber = (room.auctionState.draftPickNumber ?? 0) + 1;
    room.auctionState.sequenceId += 1;

    // Check if draft completed
    const pickedIds = new Set(room.purchases.map((p) => p.playerId));
    const maxTotalPicks = room.teams.length * room.settings.maxSquadSize;
    const anyoneCanPick = room.teams.some(
      (t) => getTeamRestrictionCounts(t.id, room.purchases).squadCount < room.settings.maxSquadSize,
    );

    if (
      pickedIds.size >= room.players.length ||
      room.purchases.length >= maxTotalPicks ||
      !anyoneCanPick
    ) {
      room.auctionState.status = 'finished';
      room.auctionState.lastEventMessage = 'Snake Draft completed! Trade Window or Season ready.';
      this.syncFinalResult(room);
      this.broadcastRoomState(room, 'auction_finish');
      return room;
    }

    // Advance turn skipping already-full teams
    for (let guard = 0; guard < room.teams.length; guard++) {
      const nextTeam = this.getCurrentDraftTeam(room);
      if (
        nextTeam &&
        getTeamRestrictionCounts(nextTeam.id, room.purchases).squadCount < room.settings.maxSquadSize
      ) {
        room.auctionState.lastEventMessage = `${activeTeam.code} drafted ${player.name}. ${nextTeam.code} on the clock!`;
        break;
      }
      room.auctionState.draftPickNumber += 1;
    }

    this.broadcastRoomState(room, 'sold');
    return room;
  }

  public pauseAuction(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can pause the auction.');
    if (room.auctionState.status !== 'live' && room.auctionState.status !== 'recall') return room;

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
    room.auctionState.status = room.auctionState.isRecallRound ? 'recall' : 'live';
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

    const rtmPerTeam =
      room.settings.enableRtmCards === false ? 0 : (room.settings.rtmCardsPerTeam ?? 2);
    for (const t of room.teams) {
      t.purseLakhs = room.settings.startingPurseLakhs;
      t.startingPurseLakhs = room.settings.startingPurseLakhs;
      t.passedCurrentPlayer = false;
      t.rtmCardsLeft = rtmPerTeam;
    }
    room.bids = [];
    room.purchases = [];
    room.commentary = [];
    room.autoBidTargets = [];
    room.trades = [];
    room.seasonState = null;

    const now = Date.now();
    const isDraft = room.settings.pickMode === 'draft';
    room.auctionState = {
      status: 'live',
      phase: 'bidding',
      currentPlayerIndex: 0,
      currentPlayer: isDraft ? null : room.players[0] ?? null,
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
      draftOrderTeamIds: isDraft ? room.teams.map((t) => t.id) : undefined,
      draftPickNumber: isDraft ? 0 : undefined,
      isRecallRound: false,
      recallUsedPlayerIds: [],
      latestMeme: null,
      rtmState: null,
    };

    if (!isDraft) {
      this.appendCommentary(room, 'AUCTION_START', {
        playerName: room.players[0]?.name,
        basePriceCr: room.players[0] ? formatLakhs(room.players[0].basePriceLakhs) : undefined,
      });
    }
    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  public endAuctionEarly(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can conclude the auction.');

    // Auto-fill minimum playable squads for simulation if user ends early with sparse squads
    room.auctionState.status = 'finished';
    room.auctionState.lastEventMessage = 'Auction concluded! Ready for Trade Window & Season Planner.';
    this.appendCommentary(room, 'SQUAD_COMPLETE', {
      squadCount: room.purchases.length,
    });
    this.syncFinalResult(room);
    this.broadcastRoomState(room, 'auction_finish');
    return room;
  }

  private syncFinalResult(room: AuctionRoom) {
    const soldIds = new Set(room.purchases.map((p) => p.playerId));
    const unsoldPlayers = room.players.filter((p) => !soldIds.has(p.id));
    const report = computeFinalAwards(room.teams, room.purchases, unsoldPlayers);
    void syncAuctionResultToSupabase(room, report);
  }

  public skipOrUnsoldCurrent(roomCode: string, hostUserId: string, markUnsold: boolean): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can skip or mark unsold.');
    if (room.auctionState.status !== 'live' && room.auctionState.status !== 'paused' && room.auctionState.status !== 'recall') {
      return room;
    }

    const current = room.auctionState.currentPlayer;
    if (markUnsold && current && !room.auctionState.unsoldPlayerIds.includes(current.id)) {
      room.auctionState.unsoldPlayerIds.push(current.id);
      const isStar = current.overallRating >= 84 || current.basePriceLakhs >= 150;
      this.appendCommentary(room, isStar ? 'UNSOLD_STAR' : 'UNSOLD', {
        playerName: current.name,
        basePriceCr: formatLakhs(current.basePriceLakhs),
      });
    }

    this.advanceToNextPlayer(
      room,
      markUnsold ? `${current?.name ?? 'Player'} marked UNSOLD by Host.` : `Skipped ${current?.name ?? 'player'}.`,
    );
    this.broadcastRoomState(room, markUnsold ? 'unsold' : undefined);
    return room;
  }

  public fastForwardCurrent(roomCode: string, userId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== userId && room.mode !== 'solo') {
      throw new Error('Only the host can fast-forward the lot.');
    }
    if (room.auctionState.status !== 'live' && room.auctionState.status !== 'recall') {
      return room;
    }
    if (room.auctionState.phase === 'rtm_pending') {
      return room;
    }
    this.settleCurrentPlayer(room);
    return room;
  }

  private canAnyBotOutbidNow(room: AuctionRoom): boolean {
    const state = room.auctionState;
    const player = state.currentPlayer;
    if (!player) return false;
    const hasHighest = state.highestBidderTeamId !== null;
    const openBid = state.isRecallRound
      ? Math.max(15, Math.round(player.basePriceLakhs / 2))
      : player.basePriceLakhs;
    const nextBid = hasHighest
      ? state.currentBidLakhs +
        getNextStepIncrement(
          state.currentBidLakhs,
          true,
          player.basePriceLakhs,
          Boolean(state.isRecallRound),
        )
      : openBid;

    for (let i = 0; i < room.teams.length; i++) {
      const team = room.teams[i];
      if (!this.isBotControlledTeam(team, room) || team.passedCurrentPlayer) continue;
      if (team.ownerType === 'bot' && room.settings.aiManagersBid === false) continue;
      if (team.id === state.highestBidderTeamId) continue;

      const bot = this.getEffectiveBotTeam(team, room, i);
      const check = validateBid({
        team: bot,
        player,
        bidAmountLakhs: nextBid,
        auctionState: state,
        settings: room.settings,
        purchases: room.purchases,
      });
      if (!check.valid) continue;
      const maxVal = computeBotMaxValuationLakhs({
        team: bot,
        player,
        purchases: room.purchases,
        settings: room.settings,
        rng: () => 0.99, // generous upper check
      });
      if (nextBid <= maxVal) {
        return true;
      }
    }
    return false;
  }

  public passCurrentPlayer(roomCode: string, userId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.auctionState.phase === 'rtm_pending') {
      throw new Error('Wait for the active RTM decision to finish.');
    }
    const team = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    if (!team) throw new Error('You do not control a team in this room.');
    if (room.auctionState.highestBidderTeamId === team.id) {
      throw new Error('Cannot pass while holding the highest bid.');
    }

    this.markUserConnected(room, userId);
    team.passedCurrentPlayer = true;
    room.auctionState.lastEventMessage = `${team.code} passed on ${room.auctionState.currentPlayer?.name ?? 'player'}.`;

    // Check if all eligible non-leading online human teams passed
    const pendingHumanBidders = room.teams.filter(
      (t) =>
        t.ownerType === 'human' &&
        t.connected &&
        t.id !== room.auctionState.highestBidderTeamId &&
        !t.passedCurrentPlayer,
    );

    if (pendingHumanBidders.length === 0 && !this.canAnyBotOutbidNow(room)) {
      this.settleCurrentPlayer(room);
      return room;
    }

    this.broadcastRoomState(room);
    return room;
  }

  public setAutoBidTarget(
    roomCode: string,
    userId: string,
    teamId: string,
    playerId: string,
    maxLakhs: number,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.settings.enableAutoBid === false) {
      throw new Error('Auto-bid ceiling is disabled by the room host.');
    }
    const team = room.teams.find((t) => t.id === teamId);
    if (!team || team.ownerType !== 'human' || team.ownerUserId !== userId) {
      throw new Error('You can only configure auto-bid targets for your own franchise.');
    }
    if (!room.autoBidTargets) room.autoBidTargets = [];
    room.autoBidTargets = room.autoBidTargets.filter(
      (a) => !(a.teamId === teamId && a.playerId === playerId),
    );
    if (maxLakhs > 0) {
      room.autoBidTargets.push({
        teamId,
        playerId,
        maxLakhs: Math.round(maxLakhs),
      });
    }
    this.broadcastRoomState(room);
    return room;
  }

  public toggleTargetPlayer(
    roomCode: string,
    userId: string,
    playerId: string,
  ): { room: AuctionRoom; targets: string[] } {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (!room.players.some((p) => p.id === playerId)) {
      throw new Error('Player not found in this auction pool.');
    }
    if (!room.targetPlayerIdsByUser) {
      room.targetPlayerIdsByUser = {};
    }
    const current = room.targetPlayerIdsByUser[userId] ?? [];
    const exists = current.includes(playerId);
    const next = exists ? current.filter((id) => id !== playerId) : [...current, playerId];
    room.targetPlayerIdsByUser[userId] = next;
    this.broadcastRoomState(room);
    return { room, targets: next };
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
      if (!isBot && actorUserId) {
        this.markUserConnected(room, actorUserId);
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
      const prevRemainingMs = Math.max(0, room.auctionState.deadlineAt - now);
      const fullTimerMs = room.settings.timerSeconds * 1000;
      const nextDurationMs =
        prevRemainingMs <= 5000
          ? Math.min(fullTimerMs, 5000)
          : Math.min(fullTimerMs, prevRemainingMs);
      room.auctionState.deadlineAt = now + nextDurationMs;
      room.auctionState.sequenceId += 1;
      room.auctionState.lastEventMessage = `${team.code} bid ${formatLakhs(amountLakhs)} for ${player.name}`;
      team.passedCurrentPlayer = false;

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

  private finalizeSoldSale(
    room: AuctionRoom,
    winningTeam: RoomTeam,
    player: Player,
    priceLakhs: number,
    isRtm: boolean,
  ) {
    const state = room.auctionState;
    const prevHighestSold = room.purchases.reduce((m, p) => Math.max(m, p.priceLakhs), 0);
    const isRecordSale =
      room.purchases.length >= 2 &&
      priceLakhs > prevHighestSold &&
      priceLakhs >= 1000;

    winningTeam.purseLakhs -= priceLakhs;
    state.currentBidLakhs = priceLakhs;
    state.highestBidderTeamId = winningTeam.id;
    state.highestBidderTeamCode = winningTeam.code;
    state.highestBidderName = winningTeam.ownerName;

    const purchase: PurchaseRecord = {
      id: `pur_${crypto.randomUUID()}`,
      roomId: room.id,
      playerId: player.id,
      player,
      teamId: winningTeam.id,
      teamCode: winningTeam.code,
      teamName: winningTeam.name,
      priceLakhs,
      isBot: winningTeam.ownerType === 'bot',
      botPersonality: winningTeam.botProfile?.personality,
      purchasedAt: Date.now(),
      isRtm: isRtm || undefined,
    };
    room.purchases.push(purchase);
    state.unsoldPlayerIds = state.unsoldPlayerIds.filter((id) => id !== player.id);
    void syncPurchaseToSupabase(room.code, purchase);

    state.phase = 'sold';
    state.rtmState = null;
    state.sequenceId += 1;
    state.lastEventMessage = isRtm
      ? `RTM RECLAIMED! ${player.name} returns to ${winningTeam.name} for ${formatLakhs(priceLakhs)}!`
      : `SOLD! ${player.name} joins ${winningTeam.name} for ${formatLakhs(priceLakhs)}.`;

    state.latestMeme = classifySaleMeme({
      player,
      priceLakhs,
      winnerTeam: winningTeam,
      distinctBidderCount: state.distinctBiddersOnCurrentPlayer.length,
      sold: true,
    });

    const expectedLakhs = getPlayerFairValueLakhs(player);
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
    } else if (priceLakhs >= Math.max(700, expectedLakhs * 1.45)) {
      cmtEvent = 'ABOVE_VALUE';
    } else if (priceLakhs <= Math.max(50, player.basePriceLakhs * 1.25)) {
      cmtEvent = 'CHEAP_BUY';
    }

    this.appendCommentary(room, cmtEvent, {
      playerName: player.name,
      teamName: winningTeam.name,
      teamCode: winningTeam.code,
      bidAmountCr: formatLakhs(priceLakhs),
      basePriceCr: formatLakhs(player.basePriceLakhs),
      remainingBudgetCr: formatLakhs(winningTeam.purseLakhs),
      bidderName: winningTeam.ownerName,
      squadCount: teamSquadSize,
      isBot: winningTeam.ownerType === 'bot',
    });

    const soundCue = isRecordSale
      ? 'mass_drum'
      : isRtm
        ? 'shock'
        : winningTeam.purseLakhs < 200
          ? 'sad_trombone'
          : winningTeam.ownerType === 'bot'
            ? 'bot_win'
            : 'sold';
    this.broadcastRoomState(room, soundCue);

    setTimeout(() => {
      if (
        (room.auctionState.status === 'live' || room.auctionState.status === 'recall') &&
        room.auctionState.phase === 'sold'
      ) {
        this.advanceToNextPlayer(room, 'Next player up!');
        this.broadcastRoomState(room);
      }
    }, 2200);
  }

  public respondRtm(
    roomCode: string,
    actorUserId: string | undefined,
    decision: { action: 'match' | 'decline' | 'counter'; counterBidLakhs?: number },
    isBot = false,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');

    if (this.roomLocks.has(room.id)) {
      throw new Error('Another action is settling right now. Try again!');
    }
    this.roomLocks.add(room.id);

    try {
      const state = room.auctionState;
      const rtm = state.rtmState;
      const player = state.currentPlayer;
      if (
        (state.status !== 'live' && state.status !== 'recall') ||
        state.phase !== 'rtm_pending' ||
        !rtm ||
        !player
      ) {
        throw new Error('No active Right to Match decision is pending right now.');
      }

      const formerTeam = room.teams.find((t) => t.id === rtm.formerTeamId);
      const winnerTeam = room.teams.find((t) => t.id === rtm.winnerTeamId);
      if (!formerTeam || !winnerTeam) {
        throw new Error('Franchise participating in RTM not found.');
      }

      const now = Date.now();

      if (rtm.stage === 'ask_former') {
        if (!isBot && actorUserId && formerTeam.ownerUserId !== actorUserId) {
          throw new Error(`Only ${formerTeam.code} can exercise or decline the RTM card.`);
        }
        if (!isBot && actorUserId) {
          this.markUserConnected(room, actorUserId);
        }

        if (decision.action === 'decline') {
          this.finalizeSoldSale(room, winnerTeam, player, rtm.matchedBidLakhs, false);
          return room;
        }

        if (decision.action !== 'match') {
          throw new Error('Choose Match (Use RTM) or Decline RTM.');
        }

        if ((formerTeam.rtmCardsLeft ?? 0) <= 0) {
          throw new Error(`${formerTeam.code} has no RTM cards remaining.`);
        }
        const formerCheck = canTeamAffordPrice({
          team: formerTeam,
          player,
          priceLakhs: rtm.matchedBidLakhs,
          settings: room.settings,
          purchases: room.purchases,
        });
        if (!formerCheck.valid) {
          throw new Error(formerCheck.reason ?? `${formerTeam.code} cannot match this bid.`);
        }

        const minCounter =
          rtm.matchedBidLakhs +
          getNextStepIncrement(rtm.matchedBidLakhs, true, player.basePriceLakhs);
        const winnerCanCounter = canTeamAffordPrice({
          team: winnerTeam,
          player,
          priceLakhs: minCounter,
          settings: room.settings,
          purchases: room.purchases,
        }).valid;

        if (!winnerCanCounter) {
          formerTeam.rtmCardsLeft = Math.max(0, (formerTeam.rtmCardsLeft ?? 1) - 1);
          this.finalizeSoldSale(room, formerTeam, player, rtm.matchedBidLakhs, true);
          return room;
        }

        const updatedRtm: RtmState = {
          ...rtm,
          stage: 'ask_winner_counter',
        };
        state.rtmState = updatedRtm;
        state.phaseStartedAt = now;
        state.deadlineAt = now + 12_000;
        state.sequenceId += 1;
        state.lastEventMessage = `RTM TRIGGERED! ${formerTeam.code} matched ${formatLakhs(rtm.matchedBidLakhs)}. ${winnerTeam.code} can submit one final raise!`;
        this.appendCommentary(room, 'BIDDING_WAR', {
          playerName: player.name,
          teamName: formerTeam.name,
          teamCode: formerTeam.code,
          bidAmountCr: formatLakhs(rtm.matchedBidLakhs),
          previousBidderName: winnerTeam.code,
        });
        this.broadcastRoomState(room, 'high_bid');
        return room;
      }

      if (rtm.stage === 'ask_winner_counter') {
        if (!isBot && actorUserId && winnerTeam.ownerUserId !== actorUserId) {
          throw new Error(`Only ${winnerTeam.code} can submit a final counter-bid.`);
        }
        if (!isBot && actorUserId) {
          this.markUserConnected(room, actorUserId);
        }

        if (decision.action === 'decline') {
          if ((formerTeam.rtmCardsLeft ?? 0) <= 0) {
            this.finalizeSoldSale(room, winnerTeam, player, rtm.matchedBidLakhs, false);
            return room;
          }
          formerTeam.rtmCardsLeft = Math.max(0, (formerTeam.rtmCardsLeft ?? 1) - 1);
          this.finalizeSoldSale(room, formerTeam, player, rtm.matchedBidLakhs, true);
          return room;
        }

        if (decision.action !== 'counter') {
          throw new Error('Submit a higher counter-bid or decline to raise.');
        }

        const stepRules = getBidIncrementRules(player.basePriceLakhs, rtm.matchedBidLakhs);
        const counterBid = Math.round(
          Number(decision.counterBidLakhs ?? rtm.matchedBidLakhs + stepRules.minStep),
        );
        const counterStep = counterBid - rtm.matchedBidLakhs;
        if (!Number.isInteger(counterBid) || counterBid < rtm.matchedBidLakhs + stepRules.minStep) {
          throw new Error(
            `Counter-bid must be at least ${formatLakhs(rtm.matchedBidLakhs + stepRules.minStep)}.`,
          );
        }
        if (!stepRules.allowedSteps.includes(counterStep)) {
          throw new Error(
            `Counter-bid must use fixed steps (${stepRules.quickSteps.map((s) => `+${formatLakhs(s).replace('₹', '')}`).join(' / ')}). Custom bids are disabled.`,
          );
        }

        const winnerCheck = canTeamAffordPrice({
          team: winnerTeam,
          player,
          priceLakhs: counterBid,
          settings: room.settings,
          purchases: room.purchases,
        });
        if (!winnerCheck.valid) {
          throw new Error(winnerCheck.reason ?? `${winnerTeam.code} cannot afford this raise.`);
        }

        const formerCanAffordCounter = canTeamAffordPrice({
          team: formerTeam,
          player,
          priceLakhs: counterBid,
          settings: room.settings,
          purchases: room.purchases,
        }).valid;

        const updatedRtm: RtmState = {
          ...rtm,
          stage: 'ask_former_final',
          counterBidLakhs: counterBid,
          formerCanAffordCounter,
        };
        state.rtmState = updatedRtm;
        state.currentBidLakhs = counterBid;
        state.phaseStartedAt = now;
        state.deadlineAt = now + 12_000;
        state.sequenceId += 1;
        state.lastEventMessage = `FINAL RAISE! ${winnerTeam.code} jumped to ${formatLakhs(counterBid)}. Will ${formerTeam.code} match with RTM?`;
        this.appendCommentary(room, 'AGGRESSIVE_BID', {
          playerName: player.name,
          teamName: winnerTeam.name,
          teamCode: winnerTeam.code,
          bidAmountCr: formatLakhs(counterBid),
          previousBidderName: formerTeam.code,
        });
        this.broadcastRoomState(room, counterBid >= 1500 ? 'high_bid' : 'bid');
        return room;
      }

      if (rtm.stage === 'ask_former_final') {
        if (!isBot && actorUserId && formerTeam.ownerUserId !== actorUserId) {
          throw new Error(`Only ${formerTeam.code} can make the final RTM decision.`);
        }
        if (!isBot && actorUserId) {
          this.markUserConnected(room, actorUserId);
        }

        const finalPrice = rtm.counterBidLakhs ?? rtm.matchedBidLakhs;

        if (decision.action === 'decline') {
          this.finalizeSoldSale(room, winnerTeam, player, finalPrice, false);
          return room;
        }

        if (decision.action !== 'match') {
          throw new Error('Choose Match Final Bid or Walk Away.');
        }

        if ((formerTeam.rtmCardsLeft ?? 0) <= 0) {
          throw new Error(`${formerTeam.code} has no RTM cards remaining.`);
        }

        const finalCheck = canTeamAffordPrice({
          team: formerTeam,
          player,
          priceLakhs: finalPrice,
          settings: room.settings,
          purchases: room.purchases,
        });
        if (!finalCheck.valid) {
          throw new Error(
            finalCheck.reason ?? `${formerTeam.code} cannot match ${formatLakhs(finalPrice)}.`,
          );
        }

        formerTeam.rtmCardsLeft = Math.max(0, (formerTeam.rtmCardsLeft ?? 1) - 1);
        this.finalizeSoldSale(room, formerTeam, player, finalPrice, true);
        return room;
      }

      throw new Error('Unknown RTM stage.');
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
      if (
        !player ||
        state.phase === 'sold' ||
        state.phase === 'unsold' ||
        state.phase === 'rtm_pending'
      ) {
        return;
      }

      if (room.purchases.some((p) => p.playerId === player.id)) {
        this.advanceToNextPlayer(room, 'Moving to next player.');
        this.broadcastRoomState(room);
        return;
      }

      if (state.highestBidderTeamId && state.currentBidLakhs > 0) {
        const winningTeam = room.teams.find((t) => t.id === state.highestBidderTeamId);
        if (winningTeam && winningTeam.purseLakhs >= state.currentBidLakhs) {
          const rtmFormerTeam = findEligibleRtmTeam({
            player,
            winnerTeamId: winningTeam.id,
            matchedBidLakhs: state.currentBidLakhs,
            teams: room.teams,
            settings: room.settings,
            purchases: room.purchases,
          });

          if (rtmFormerTeam) {
            const now = Date.now();
            state.phase = 'rtm_pending';
            state.rtmState = {
              stage: 'ask_former',
              formerTeamId: rtmFormerTeam.id,
              formerTeamCode: rtmFormerTeam.code,
              formerTeamName: rtmFormerTeam.name,
              winnerTeamId: winningTeam.id,
              winnerTeamCode: winningTeam.code,
              winnerTeamName: winningTeam.name,
              matchedBidLakhs: state.currentBidLakhs,
            };
            state.phaseStartedAt = now;
            state.deadlineAt = now + 12_000;
            state.sequenceId += 1;
            state.lastEventMessage = `RTM OPPORTUNITY! ${rtmFormerTeam.code} can match ${formatLakhs(state.currentBidLakhs)} for former player ${player.name}.`;
            this.appendCommentary(room, 'BIDDING_WAR', {
              playerName: player.name,
              teamName: rtmFormerTeam.name,
              teamCode: rtmFormerTeam.code,
              bidAmountCr: formatLakhs(state.currentBidLakhs),
              previousBidderName: winningTeam.code,
            });
            this.broadcastRoomState(room, 'shock');
            return;
          }

          this.finalizeSoldSale(room, winningTeam, player, state.currentBidLakhs, false);
          return;
        }
      }

      // Mark UNSOLD
      state.phase = 'unsold';
      state.rtmState = null;
      state.sequenceId += 1;
      if (!state.unsoldPlayerIds.includes(player.id)) {
        state.unsoldPlayerIds.push(player.id);
      }
      state.lastEventMessage = `UNSOLD! No franchise bid for ${player.name}.`;
      state.latestMeme = classifySaleMeme({
        player,
        priceLakhs: 0,
        distinctBidderCount: 0,
        sold: false,
      });

      const isStarPlayer = player.overallRating >= 84 || player.basePriceLakhs >= 150;
      this.appendCommentary(room, isStarPlayer ? 'UNSOLD_STAR' : 'UNSOLD', {
        playerName: player.name,
        basePriceCr: formatLakhs(player.basePriceLakhs),
      });
      this.broadcastRoomState(room, isStarPlayer ? 'sad_trombone' : 'unsold');

      setTimeout(() => {
        if (
          (room.auctionState.status === 'live' || room.auctionState.status === 'recall') &&
          room.auctionState.phase === 'unsold'
        ) {
          this.advanceToNextPlayer(room, 'Moving to next player!');
          this.broadcastRoomState(room);
        }
      }, 1900);
    } finally {
      this.roomLocks.delete(room.id);
    }
  }

  private advanceToNextPlayer(room: AuctionRoom, message: string) {
    const now = Date.now();
    for (const t of room.teams) {
      t.passedCurrentPlayer = false;
    }
    room.auctionState.rtmState = null;

    if (room.auctionState.isRecallRound) {
      // Clear spotlight so host can nominate next unsold player or finish recall
      room.auctionState.currentPlayer = null;
      room.auctionState.phase = 'bidding';
      room.auctionState.currentBidLakhs = 0;
      room.auctionState.highestBidderTeamId = null;
      room.auctionState.highestBidderTeamCode = null;
      room.auctionState.highestBidderName = null;
      room.auctionState.bidCountOnCurrentPlayer = 0;
      room.auctionState.distinctBiddersOnCurrentPlayer = [];
      room.auctionState.sequenceId += 1;
      room.auctionState.lastEventMessage =
        room.auctionState.unsoldPlayerIds.length > 0
          ? 'Pick an unsold player to recall at 0.5× base price, or proceed to Trade Window.'
          : 'All unsold players cleared! Proceed to Trade Window or League.';
      return;
    }

    const nextIdx = room.auctionState.currentPlayerIndex + 1;

    if (nextIdx >= room.players.length) {
      if (room.auctionState.unsoldPlayerIds.length > 0) {
        room.auctionState.status = 'recall';
        room.auctionState.isRecallRound = true;
        room.auctionState.currentPlayer = null;
        room.auctionState.lastEventMessage = `Main auction complete! ${room.auctionState.unsoldPlayerIds.length} unsold players available in Recall Round.`;
      } else {
        room.auctionState.status = 'finished';
        room.auctionState.currentPlayer = null;
        room.auctionState.lastEventMessage = 'Mega Auction Completed!';
        this.appendCommentary(room, 'SQUAD_COMPLETE', {
          squadCount: room.purchases.length,
        });
        this.syncFinalResult(room);
      }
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

    this.appendCommentary(room, 'PLAYER_ENTER', {
      playerName: nextPlayer.name,
      basePriceCr: formatLakhs(nextPlayer.basePriceLakhs),
    });
  }

  public startUnsoldRecall(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can open the Recall Round.');
    const soldSet = new Set(room.purchases.map((p) => p.playerId));
    // Populate unsoldPlayerIds from skipped/unsold if needed
    const missingIds = room.players
      .slice(0, room.auctionState.currentPlayerIndex)
      .filter((p) => !soldSet.has(p.id))
      .map((p) => p.id);
    for (const id of missingIds) {
      if (!room.auctionState.unsoldPlayerIds.includes(id)) {
        room.auctionState.unsoldPlayerIds.push(id);
      }
    }

    room.auctionState.status = 'recall';
    room.auctionState.isRecallRound = true;
    room.auctionState.currentPlayer = null;
    room.auctionState.phase = 'bidding';
    room.auctionState.currentBidLakhs = 0;
    room.auctionState.highestBidderTeamId = null;
    room.auctionState.highestBidderTeamCode = null;
    room.auctionState.highestBidderName = null;
    room.auctionState.sequenceId += 1;
    room.auctionState.lastEventMessage = 'Unsold Recall Round active! Nominate any player at 0.5× base price.';
    this.broadcastRoomState(room);
    return room;
  }

  public nominateRecallPlayer(roomCode: string, hostUserId: string, playerId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can nominate recall players.');

    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw new Error('Player not found.');
    if (room.purchases.some((p) => p.playerId === playerId)) {
      throw new Error(`${player.name} is already signed.`);
    }

    const now = Date.now();
    for (const t of room.teams) t.passedCurrentPlayer = false;
    room.auctionState.status = 'recall';
    room.auctionState.isRecallRound = true;
    room.auctionState.currentPlayer = player;
    room.auctionState.phase = 'bidding';
    room.auctionState.rtmState = null;
    room.auctionState.currentBidLakhs = 0;
    room.auctionState.highestBidderTeamId = null;
    room.auctionState.highestBidderTeamCode = null;
    room.auctionState.highestBidderName = null;
    room.auctionState.bidCountOnCurrentPlayer = 0;
    room.auctionState.distinctBiddersOnCurrentPlayer = [];
    room.auctionState.phaseStartedAt = now;
    room.auctionState.deadlineAt = now + room.settings.timerSeconds * 1000;
    room.auctionState.sequenceId += 1;
    if (!room.auctionState.recallUsedPlayerIds) room.auctionState.recallUsedPlayerIds = [];
    room.auctionState.recallUsedPlayerIds.push(playerId);

    const halfBase = Math.max(15, Math.round(player.basePriceLakhs / 2));
    room.auctionState.lastEventMessage = `RECALL! ${player.name} returns at ${formatLakhs(halfBase)} (0.5× base).`;

    this.appendCommentary(room, 'PLAYER_ENTER', {
      playerName: player.name,
      basePriceCr: formatLakhs(halfBase),
    });

    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  public enterTradeWindow(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can enter Trade Window.');

    const readiness = getTradeReadiness(room);
    if (!readiness.ready) {
      const summary = readiness.incompleteTeams
        .slice(0, 4)
        .map((t) => `${t.teamCode} (${t.have}/${t.required})`)
        .join(', ');
      const extra =
        readiness.incompleteTeams.length > 4
          ? ` +${readiness.incompleteTeams.length - 4} more`
          : '';
      throw new Error(
        `Trade Window unlocks only after all teams buy at least ${readiness.required} players. Still short: ${summary}${extra}.`,
      );
    }

    const mins = room.settings.tradeWindowMinutes ?? 2;
    room.auctionState.status = 'trade';
    room.auctionState.tradeDeadlineAt = mins > 0 ? Date.now() + mins * 60_000 : null;
    room.auctionState.lastEventMessage = 'Post-Auction Trade Window opened!';
    if (!room.trades) room.trades = [];
    this.resolvePendingTradesForOfflineTeams(room);
    this.broadcastRoomState(room);
    return room;
  }

  public proposeTrade(
    roomCode: string,
    userId: string,
    params: {
      fromTeamId: string;
      toTeamId: string;
      offerPlayerIds: string[];
      requestPlayerIds: string[];
      offerCashLakhs: number;
      requestCashLakhs: number;
    },
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const fromTeam = room.teams.find((t) => t.id === params.fromTeamId);
    const toTeam = room.teams.find((t) => t.id === params.toTeamId);
    if (!fromTeam || !toTeam || fromTeam.id === toTeam.id) {
      throw new Error('Select two distinct franchises for trade.');
    }
    if (fromTeam.ownerUserId !== userId) {
      throw new Error('You can only propose trades from your own franchise.');
    }
    this.markUserConnected(room, userId);

    const proposal: TradeProposal = {
      id: `tr_${crypto.randomUUID()}`,
      fromTeamId: fromTeam.id,
      toTeamId: toTeam.id,
      offerPlayerIds: params.offerPlayerIds ?? [],
      requestPlayerIds: params.requestPlayerIds ?? [],
      offerCashLakhs: Math.max(0, Math.round(params.offerCashLakhs || 0)),
      requestCashLakhs: Math.max(0, Math.round(params.requestCashLakhs || 0)),
      status: 'pending',
      createdAt: Date.now(),
    };

    if (!room.trades) room.trades = [];

    if (this.isBotControlledTeam(toTeam, room)) {
      const evalRes = evaluateBotTradeProposal({
        proposal,
        botTeam: this.getEffectiveBotTeam(toTeam, room),
        otherTeam: fromTeam,
        purchases: room.purchases,
        settings: room.settings,
      });
      proposal.reason = evalRes.reason;
      if (evalRes.accept) {
        this.executeTradeSwap(room, proposal);
        proposal.status = 'accepted';
      } else {
        proposal.status = 'rejected';
      }
      room.trades.unshift(proposal);
      this.broadcastRoomState(room, evalRes.accept ? 'sold' : 'scratch');
      return room;
    }

    room.trades.unshift(proposal);
    this.broadcastRoomState(room);
    return room;
  }

  public respondTrade(
    roomCode: string,
    userId: string,
    tradeId: string,
    accept: boolean,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    const trade = room.trades?.find((t) => t.id === tradeId);
    if (!trade || trade.status !== 'pending') throw new Error('Trade offer is no longer pending.');
    const toTeam = room.teams.find((t) => t.id === trade.toTeamId);
    if (!toTeam || toTeam.ownerUserId !== userId) {
      throw new Error('Only the receiving franchise owner can respond to this trade.');
    }
    this.markUserConnected(room, userId);

    if (accept) {
      this.executeTradeSwap(room, trade);
      trade.status = 'accepted';
      trade.reason = `Accepted by ${toTeam.code}`;
      this.broadcastRoomState(room, 'sold');
    } else {
      trade.status = 'rejected';
      trade.reason = `Declined by ${toTeam.code}`;
      this.broadcastRoomState(room, 'scratch');
    }
    return room;
  }

  private executeTradeSwap(room: AuctionRoom, proposal: TradeProposal) {
    const fromTeam = room.teams.find((t) => t.id === proposal.fromTeamId)!;
    const toTeam = room.teams.find((t) => t.id === proposal.toTeamId)!;

    if (fromTeam.purseLakhs + proposal.requestCashLakhs - proposal.offerCashLakhs < 0) {
      throw new Error(`${fromTeam.code} does not have enough purse for cash adjustment.`);
    }
    if (toTeam.purseLakhs + proposal.offerCashLakhs - proposal.requestCashLakhs < 0) {
      throw new Error(`${toTeam.code} does not have enough purse for cash adjustment.`);
    }

    for (const p of room.purchases) {
      if (proposal.offerPlayerIds.includes(p.playerId) && p.teamId === fromTeam.id) {
        p.teamId = toTeam.id;
        p.teamCode = toTeam.code;
        p.teamName = toTeam.name;
      } else if (proposal.requestPlayerIds.includes(p.playerId) && p.teamId === toTeam.id) {
        p.teamId = fromTeam.id;
        p.teamCode = fromTeam.code;
        p.teamName = fromTeam.name;
      }
    }

    fromTeam.purseLakhs += proposal.requestCashLakhs - proposal.offerCashLakhs;
    toTeam.purseLakhs += proposal.offerCashLakhs - proposal.requestCashLakhs;
  }

  private ensureSimulatableSquads(room: AuctionRoom) {
    // If any active team finished auction with < 11 players (e.g. host ended auction early),
    // top up silently from unsold pool for fair playable XI simulation.
    const takenIds = new Set(room.purchases.map((p) => p.playerId));
    const available = room.players.filter((p) => !takenIds.has(p.id));
    let cursor = 0;

    for (const t of room.teams) {
      if (t.ownerType === 'empty') continue;
      let count = room.purchases.filter((p) => p.teamId === t.id).length;
      while (count < 11 && cursor < available.length) {
        const p = available[cursor++];
        room.purchases.push({
          id: `pur_${crypto.randomUUID()}`,
          roomId: room.id,
          playerId: p.id,
          player: p,
          teamId: t.id,
          teamCode: t.code,
          teamName: t.name,
          priceLakhs: Math.min(t.purseLakhs, p.basePriceLakhs),
          isBot: t.ownerType === 'bot',
          purchasedAt: Date.now(),
        });
        count += 1;
      }
    }
  }

  public startSeason(roomCode: string, hostUserId: string): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can start the IPL Season.');

    this.ensureSimulatableSquads(room);
    const nextSeasonNum = (room.seasonState?.seasonNumber ?? 0) + 1;
    room.seasonState = initializeSeasonState(
      room.teams,
      room.purchases,
      room.settings,
      nextSeasonNum,
    );
    room.auctionState.status = 'season';
    room.auctionState.lastEventMessage = `IPL Season ${nextSeasonNum} Match Planner ready!`;
    this.broadcastRoomState(room);
    return room;
  }

  public updateMatchPlan(
    roomCode: string,
    userId: string,
    teamId: string,
    plan: TeamMatchPlan,
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room || !room.seasonState) throw new Error('Season has not started yet.');
    const team = room.teams.find((t) => t.id === teamId);
    if (!team || team.ownerUserId !== userId) {
      throw new Error('You can only edit Match Plans for your own franchise.');
    }
    room.seasonState.plansByTeam[teamId] = plan;
    this.broadcastRoomState(room);
    return room;
  }

  private buildPlayerMap(room: AuctionRoom): Map<string, Player> {
    const map = new Map<string, Player>();
    for (const p of room.players) map.set(p.id, p);
    for (const pur of room.purchases) map.set(pur.playerId, pur.player);
    return map;
  }

  private syncPlayoffFixtures(room: AuctionRoom) {
    const season = room.seasonState;
    if (!season) return;

    const leagueDone = season.fixtures
      .filter((f) => f.stage === 'league')
      .every((f) => f.played);
    if (!leagueDone) return;

    if (!season.playoffsGenerated) {
      const table = computeLiveSeasonPointsTable(room.teams, season.fixtures, room.purchases);
      if (table.length >= 4) {
        const nextNum = season.fixtures.length + 1;
        season.fixtures.push(
          {
            id: `m_${nextNum}`,
            matchNumber: nextNum,
            stage: 'q1',
            label: 'Qualifier 1',
            venue: 'MA Chidambaram Stadium, Chennai',
            pitchNote: 'Playoffs · High pressure knockout grip',
            homeTeamId: table[0].teamId,
            awayTeamId: table[1].teamId,
            played: false,
          },
          {
            id: `m_${nextNum + 1}`,
            matchNumber: nextNum + 1,
            stage: 'eliminator',
            label: 'Eliminator',
            venue: 'Narendra Modi Stadium, Ahmedabad',
            pitchNote: 'Do-or-die knockout contest',
            homeTeamId: table[2].teamId,
            awayTeamId: table[3].teamId,
            played: false,
          },
        );
        season.playoffsGenerated = true;
      }
      return;
    }

    const q1 = season.fixtures.find((f) => f.stage === 'q1');
    const elim = season.fixtures.find((f) => f.stage === 'eliminator');
    const q2 = season.fixtures.find((f) => f.stage === 'q2');
    const finalMatch = season.fixtures.find((f) => f.stage === 'final');

    if (q1?.played && elim?.played && !q2 && q1.winnerTeamId && elim.winnerTeamId) {
      const q1Loser = q1.winnerTeamId === q1.homeTeamId ? q1.awayTeamId : q1.homeTeamId;
      const nextNum = season.fixtures.length + 1;
      season.fixtures.push({
        id: `m_${nextNum}`,
        matchNumber: nextNum,
        stage: 'q2',
        label: 'Qualifier 2',
        venue: 'Eden Gardens, Kolkata',
        pitchNote: 'Winner reaches the Grand Final',
        homeTeamId: q1Loser,
        awayTeamId: elim.winnerTeamId,
        played: false,
      });
    }

    if (q1?.played && q2?.played && !finalMatch && q1.winnerTeamId && q2.winnerTeamId) {
      const nextNum = season.fixtures.length + 1;
      season.fixtures.push({
        id: `m_${nextNum}`,
        matchNumber: nextNum,
        stage: 'final',
        label: 'Grand Final',
        venue: 'Narendra Modi Stadium, Ahmedabad',
        pitchNote: 'Championship Final · Maximum intensity',
        homeTeamId: q1.winnerTeamId,
        awayTeamId: q2.winnerTeamId,
        played: false,
      });
    }

    if (finalMatch?.played && finalMatch.winnerTeamId) {
      season.championTeamId = finalMatch.winnerTeamId;
    }
  }

  public simulateSeasonStep(
    roomCode: string,
    userId: string,
    opts: { autoRest?: boolean } = {},
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room || !room.seasonState) throw new Error('Season has not started yet.');
    const season = room.seasonState;
    const playerMap = this.buildPlayerMap(room);
    const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === userId);
    const teamById = new Map(room.teams.map((t) => [t.id, t]));

    const playOne = (idx: number) => {
      const f = season.fixtures[idx];
      if (!f || f.played) return;
      const home = teamById.get(f.homeTeamId);
      const away = teamById.get(f.awayTeamId);
      if (!home || !away) return;

      const homePlan = season.plansByTeam[home.id] ?? autoBuildTeamMatchPlan(home.id, room.purchases);
      const awayPlan = season.plansByTeam[away.id] ?? autoBuildTeamMatchPlan(away.id, room.purchases);

      const completed: SeasonFixture = simulateT20Match({
        fixture: f,
        homeTeam: home,
        awayTeam: away,
        homePlan,
        awayPlan,
        playerMap,
        seedSuffix: `s${season.seasonNumber}_${room.code}`,
      });
      season.fixtures[idx] = completed;
      season.playerStats = accumulateMatchStats(season.playerStats, completed);
      this.syncPlayoffFixtures(room);
    };

    if (opts.autoRest) {
      season.autoSimulateRest = true;
      let guard = 0;
      while (guard < 100) {
        guard += 1;
        const nextIdx = season.fixtures.findIndex((f) => !f.played);
        if (nextIdx < 0) break;
        playOne(nextIdx);
      }
      season.currentFixtureIndex = season.fixtures.length;
    } else {
      // Simulate fixtures up through the user's next unplayed fixture (or single next if user not in playoffs)
      let stepped = 0;
      while (stepped < 30) {
        stepped += 1;
        const nextIdx = season.fixtures.findIndex((f) => !f.played);
        if (nextIdx < 0) break;
        const f = season.fixtures[nextIdx];
        playOne(nextIdx);
        season.currentFixtureIndex = Math.max(0, season.fixtures.findIndex((x) => !x.played));
        const involvesMe = myTeam && (f.homeTeamId === myTeam.id || f.awayTeamId === myTeam.id);
        if (involvesMe || !myTeam) {
          break;
        }
        // Check if myTeam still has any unplayed fixtures left; if not, stop after 1 step
        const hasMoreMine = season.fixtures.some(
          (x) => !x.played && (x.homeTeamId === myTeam.id || x.awayTeamId === myTeam.id),
        );
        if (!hasMoreMine) break;
      }
    }

    if (season.championTeamId) {
      const champ = teamById.get(season.championTeamId);
      room.auctionState.lastEventMessage = `🏆 ${champ?.name ?? 'Champion'} crowned IPL Season ${season.seasonNumber} Champions!`;
      this.syncFinalResult(room);
    }

    this.broadcastRoomState(room, season.championTeamId ? 'mass_drum' : 'sold');
    return room;
  }

  public startNextSeason(
    roomCode: string,
    hostUserId: string,
    retainedPlayerIdsByUser: string[],
  ): AuctionRoom {
    const room = store.getRoomByCode(roomCode);
    if (!room) throw new Error('Room not found.');
    if (room.hostUserId !== hostUserId) throw new Error('Only the host can start the next season.');

    const myTeam = room.teams.find((t) => t.ownerType === 'human' && t.ownerUserId === hostUserId);
    const nextSeasonNumber = (room.seasonState?.seasonNumber ?? 1) + 1;
    const prevOwnerByPlayerId = new Map<string, { teamId: string; teamCode: string }>();
    for (const pur of room.purchases) {
      prevOwnerByPlayerId.set(pur.playerId, { teamId: pur.teamId, teamCode: pur.teamCode });
    }
    const retainedIdsAll = new Set<string>();
    const retainedPurchases: PurchaseRecord[] = [];

    for (const team of room.teams) {
      const teamSquad = room.purchases.filter((p) => p.teamId === team.id);
      let chosen: PurchaseRecord[] = [];

      if (myTeam && team.id === myTeam.id) {
        const pickedSet = new Set(retainedPlayerIdsByUser.slice(0, 5));
        chosen = teamSquad.filter((p) => pickedSet.has(p.playerId));
      } else {
        // AI auto-retains up to 4 best overall/value players keeping healthy purse
        chosen = [...teamSquad]
          .sort((a, b) => b.player.overallRating - a.player.overallRating)
          .slice(0, Math.min(4, teamSquad.length));
      }

      let retentionCost = 0;
      const kept: PurchaseRecord[] = [];
      for (let i = 0; i < chosen.length && i < 5; i++) {
        const item = chosen[i];
        const slab =
          item.player.overallRating < 78 ? 400 : RETENTION_SLABS_LAKHS[i] ?? 1100;
        if (room.settings.startingPurseLakhs - (retentionCost + slab) < 3500) break;
        retentionCost += slab;
        retainedIdsAll.add(item.playerId);
        kept.push({
          ...item,
          id: `ret_s${nextSeasonNumber}_${item.playerId}`,
          priceLakhs: slab,
          isRetained: true,
          purchasedAt: Date.now(),
        });
      }

      retainedPurchases.push(...kept);
      team.startingPurseLakhs = room.settings.startingPurseLakhs;
      team.purseLakhs = room.settings.startingPurseLakhs - retentionCost;
      team.passedCurrentPlayer = false;
      team.rtmCardsLeft =
        room.settings.enableRtmCards === false ? 0 : Math.max(0, 5 - kept.length);
    }

    // Build pool excluding retained players and stamp real previous franchise from finished season
    const allKnownPlayers = store.getCustomPlayerPool().map((p) => {
      const prev = prevOwnerByPlayerId.get(p.id);
      return prev
        ? { ...p, previousTeamId: prev.teamId, previousTeamCode: prev.teamCode }
        : { ...p };
    });
    const remainingPool = allKnownPlayers.filter((p) => !retainedIdsAll.has(p.id));
    const sequenced = buildNonRepeatingAuctionSequence(
      remainingPool.length > 0 ? remainingPool : allKnownPlayers,
      room.sequenceHash ? [room.sequenceHash] : [],
    );

    room.players = sequenced.players;
    room.sequenceHash = sequenced.sequenceHash;
    room.purchases = retainedPurchases;
    room.bids = [];
    room.trades = [];
    room.commentary = [];
    room.autoBidTargets = [];
    room.seasonState = null;

    const now = Date.now();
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
      lastEventMessage: `Season ${nextSeasonNumber} Mega Auction Live! ${retainedPurchases.length} players retained.`,
      sequenceId: room.auctionState.sequenceId + 1,
      isRecallRound: false,
      recallUsedPlayerIds: [],
      latestMeme: null,
      rtmState: null,
    };

    this.broadcastRoomState(room, 'auction_start');
    return room;
  }

  private tickAllRooms() {
    const now = Date.now();
    for (const room of store.getRooms()) {
      const state = room.auctionState;
      if (state.status !== 'live' && state.status !== 'recall') continue;

      // Draft Turn Auto-Pick for Bots (including offline human seats)
      if (room.settings.pickMode === 'draft') {
        const lastBotTick = this.lastBotTickByRoom.get(room.id) ?? 0;
        if (now - lastBotTick >= 900) {
          this.lastBotTickByRoom.set(room.id, now);
          const turnTeam = this.getCurrentDraftTeam(room);
          if (turnTeam && this.isBotControlledTeam(turnTeam, room)) {
            this.runBotDraftPick(room, turnTeam);
          }
        }
        continue;
      }

      if (state.phase === 'sold' || state.phase === 'unsold' || !state.currentPlayer) continue;

      if (state.phase === 'rtm_pending' && state.rtmState) {
        if (now >= state.deadlineAt) {
          try {
            this.respondRtm(room.code, undefined, { action: 'decline' }, true);
          } catch {
            // Lock busy; retry next tick
          }
          continue;
        }

        const lastBotTick = this.lastBotTickByRoom.get(room.id) ?? 0;
        if (now - state.phaseStartedAt >= 1800 && now - lastBotTick >= 900) {
          const decidingTeamId =
            state.rtmState.stage === 'ask_winner_counter'
              ? state.rtmState.winnerTeamId
              : state.rtmState.formerTeamId;
          const decidingTeam = room.teams.find((t) => t.id === decidingTeamId);
          if (decidingTeam && this.isBotControlledTeam(decidingTeam, room)) {
            this.lastBotTickByRoom.set(room.id, now);
            const effectiveDecider = this.getEffectiveBotTeam(decidingTeam, room);
            const decision = decideBotRtmAction({
              rtmState: state.rtmState,
              botTeam: effectiveDecider,
              player: state.currentPlayer,
              purchases: room.purchases,
              settings: room.settings,
            });
            try {
              this.respondRtm(room.code, undefined, decision, true);
            } catch {
              // Retry or let timer resolve
            }
          }
        }
        continue;
      }

      const timeLeftMs = state.deadlineAt - now;
      const totalMs = room.settings.timerSeconds * 1000;
      const onceThreshold = Math.min(3500, totalMs * 0.4);
      const twiceThreshold = Math.min(1800, totalMs * 0.2);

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

      if (
        state.highestBidderTeamId === null &&
        now - state.phaseStartedAt >= 2500 &&
        state.phase === 'bidding' &&
        !this.canAnyBotOutbidNow(room)
      ) {
        const openBid = state.isRecallRound
          ? Math.max(15, Math.round(state.currentPlayer.basePriceLakhs / 2))
          : state.currentPlayer.basePriceLakhs;
        const anyEligibleHuman = room.teams.some(
          (t) =>
            t.ownerType === 'human' &&
            t.connected &&
            !t.passedCurrentPlayer &&
            validateBid({
              team: t,
              player: state.currentPlayer,
              bidAmountLakhs: openBid,
              auctionState: state,
              settings: room.settings,
              purchases: room.purchases,
            }).valid,
        );
        if (!anyEligibleHuman) {
          this.settleCurrentPlayer(room);
          continue;
        }
      }

      // Run Auto-Bid Targets + Server-Side Bots
      const lastBotTick = this.lastBotTickByRoom.get(room.id) ?? 0;
      const botDelay = Math.max(550, room.settings.botThinkingDelayMs);
      if (now - lastBotTick >= botDelay) {
        this.lastBotTickByRoom.set(room.id, now);
        const autoPlaced = this.runHumanAutoBidStep(room);
        if (!autoPlaced) {
          this.runBotStep(room, now);
        }
      }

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

  private runHumanAutoBidStep(room: AuctionRoom): boolean {
    if (room.settings.enableAutoBid === false) return false;
    const state = room.auctionState;
    const player = state.currentPlayer;
    if (!player || !room.autoBidTargets || room.autoBidTargets.length === 0) return false;

    const hasHighest = state.highestBidderTeamId !== null;
    const openBid = state.isRecallRound
      ? Math.max(15, Math.round(player.basePriceLakhs / 2))
      : player.basePriceLakhs;
    const nextBid = hasHighest
      ? state.currentBidLakhs +
        getNextStepIncrement(
          state.currentBidLakhs,
          true,
          player.basePriceLakhs,
          Boolean(state.isRecallRound),
        )
      : openBid;

    for (const target of room.autoBidTargets) {
      if (target.playerId !== player.id) continue;
      if (target.teamId === state.highestBidderTeamId) continue;
      if (nextBid > target.maxLakhs) continue;

      const team = room.teams.find((t) => t.id === target.teamId);
      if (!team || team.passedCurrentPlayer) continue;

      try {
        this.placeBid({
          roomCode: room.code,
          teamId: team.id,
          amountLakhs: nextBid,
          actorUserId: team.ownerUserId ?? undefined,
          isBot: false,
        });
        return true;
      } catch {
        // Validation error or cap
      }
    }
    return false;
  }

  private runBotDraftPick(room: AuctionRoom, botTeam: AuctionRoom['teams'][number]) {
    const picked = new Set(room.purchases.map((p) => p.playerId));
    const weakness = computeTeamWeakness(botTeam.id, room.purchases);
    const missingKeys = new Set(weakness.slots.filter((s) => s.have < s.target).map((s) => s.key));

    const candidates = room.players.filter((p) => !picked.has(p.id)).slice(0, 60);
    candidates.sort((a, b) => {
      const aNeed =
        (missingKeys.has('keeper') && a.role === 'Wicketkeeper' ? 18 : 0) +
        (missingKeys.has('death') && a.primaryBowlPhase === 'Death' ? 12 : 0) +
        (missingKeys.has('openers') && a.primaryBatPhase === 'Opener' ? 10 : 0);
      const bNeed =
        (missingKeys.has('keeper') && b.role === 'Wicketkeeper' ? 18 : 0) +
        (missingKeys.has('death') && b.primaryBowlPhase === 'Death' ? 12 : 0) +
        (missingKeys.has('openers') && b.primaryBatPhase === 'Opener' ? 10 : 0);
      return b.overallRating + bNeed - (a.overallRating + aNeed);
    });

    for (const c of candidates) {
      try {
        this.makeDraftPick(room.code, undefined, c.id, true);
        return;
      } catch {
        // Try next legal player
      }
    }
  }

  private runBotStep(room: AuctionRoom, now: number) {
    const botTeams = room.teams
      .map((team, idx) => ({ team, idx }))
      .filter(
        ({ team }) =>
          this.isBotControlledTeam(team, room) &&
          team.id !== room.auctionState.highestBidderTeamId,
      )
      .sort(() => Math.random() - 0.5);

    for (const { team: rawTeam, idx } of botTeams) {
      const effectiveTeam = this.getEffectiveBotTeam(rawTeam, room, idx);
      const effectiveSettings =
        rawTeam.ownerType === 'human'
          ? { ...room.settings, aiManagersBid: true }
          : room.settings;

      const decision = decideBotBid({
        team: effectiveTeam,
        auctionState: room.auctionState,
        settings: effectiveSettings,
        purchases: room.purchases,
        nowMs: now,
      });

      if (decision.shouldBid && decision.amountLakhs) {
        try {
          this.placeBid({
            roomCode: room.code,
            teamId: rawTeam.id,
            amountLakhs: decision.amountLakhs,
            isBot: true,
          });
          return;
        } catch {
          // Evaluate next bot
        }
      }
    }
  }
}

export const auctionManager = new AuctionManager();
