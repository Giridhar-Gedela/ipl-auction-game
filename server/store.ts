import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AuctionRoom, AuthUser, Player } from '../shared/types';
import { SAMPLE_PLAYERS } from '../shared/samplePlayers';
import {
  loadSupabaseInitialState,
  syncPlayerPoolToSupabase,
  syncRoomToSupabase,
} from './supabaseServer';

interface StoredUser {
  id: string;
  username: string;
  email?: string;
  passwordHash: string | null;
  isGuest: boolean;
  createdAt: number;
}

interface DatabaseSnapshot {
  users: StoredUser[];
  rooms: AuctionRoom[];
  customPlayerPool: Player[];
  recentSequenceHashes?: string[];
}

function isLegacyPlayerPool(players: Player[] | undefined | null): boolean {
  if (!Array.isArray(players) || players.length === 0) return true;
  return players.some(
    (p) =>
      p.isSample === true ||
      !p.setCode ||
      typeof p.fantasyPoints !== 'number' ||
      typeof p.fanPulse !== 'number' ||
      p.fantasyPoints > 100 ||
      p.fanPulse > 10,
  );
}

const SAMPLE_BY_ID = new Map(SAMPLE_PLAYERS.map((p) => [p.id, p]));
const SAMPLE_BY_NAME = new Map(SAMPLE_PLAYERS.map((p) => [p.name.trim().toLowerCase(), p]));

function enrichPoolWithFormerTeams(players: Player[]): { players: Player[]; changed: boolean } {
  let changed = false;
  const enriched = players.map((p) => {
    const ref = SAMPLE_BY_ID.get(p.id) ?? SAMPLE_BY_NAME.get(p.name.trim().toLowerCase());
    if (!ref) return p;

    const needsFormer = Boolean(!p.previousTeamCode && ref.previousTeamCode && ref.previousTeamId);
    const needsMetricsSync =
      (typeof p.fantasyPoints === 'number' && p.fantasyPoints > 100) ||
      (typeof p.fanPulse === 'number' && p.fanPulse > 10) ||
      (typeof ref.fantasyPoints === 'number' && p.fantasyPoints !== ref.fantasyPoints) ||
      (typeof ref.fanPulse === 'number' && p.fanPulse !== ref.fanPulse);

    if (needsFormer || needsMetricsSync) {
      changed = true;
      return {
        ...p,
        previousTeamId: p.previousTeamId ?? ref.previousTeamId,
        previousTeamCode: p.previousTeamCode ?? ref.previousTeamCode,
        fantasyPoints: ref.fantasyPoints ?? p.fantasyPoints,
        fanPulse: ref.fanPulse ?? p.fanPulse,
        fanPulseLabel: ref.fanPulseLabel ?? p.fanPulseLabel,
      };
    }
    return p;
  });
  return { players: enriched, changed };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

// Session signing key: read from env or fall back to ephemeral CSPRNG secret
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

class PersistentStore {
  private data: DatabaseSnapshot = {
    users: [],
    rooms: [],
    customPlayerPool: [...SAMPLE_PLAYERS],
    recentSequenceHashes: [],
  };

  private saveTimer: NodeJS.Timeout | null = null;
  private roomSyncTimers = new Map<string, NodeJS.Timeout>();

  constructor() {
    this.load();
  }

  public async hydrateFromSupabase(): Promise<void> {
    const { rooms, customPlayerPool } = await loadSupabaseInitialState();
    if (customPlayerPool && customPlayerPool.length > 0 && !isLegacyPlayerPool(customPlayerPool)) {
      const { players: enriched, changed } = enrichPoolWithFormerTeams(customPlayerPool);
      this.data.customPlayerPool = enriched;
      if (changed) {
        void syncPlayerPoolToSupabase(this.data.customPlayerPool, 'system_rtm_upgrade');
        this.persistNow();
      }
    } else if (customPlayerPool && isLegacyPlayerPool(customPlayerPool)) {
      this.data.customPlayerPool = [...SAMPLE_PLAYERS];
      void syncPlayerPoolToSupabase(this.data.customPlayerPool, 'system_csv_upgrade');
      this.persistNow();
    }
    if (rooms.length > 0) {
      const mergedByCode = new Map<string, AuctionRoom>();
      for (const localRoom of this.data.rooms) {
        mergedByCode.set(localRoom.code, localRoom);
      }
      for (const remoteRoom of rooms) {
        const existing = mergedByCode.get(remoteRoom.code);
        if (!existing || remoteRoom.updatedAt > existing.updatedAt) {
          // Safely pause live rooms recovered across server restarts
          if (remoteRoom.auctionState.status === 'live') {
            remoteRoom.auctionState.status = 'paused';
            remoteRoom.auctionState.remainingMsWhenPaused = Math.max(
              3000,
              remoteRoom.auctionState.deadlineAt - Date.now(),
            );
            remoteRoom.auctionState.lastEventMessage =
              'Server resumed — auction safely paused until host resumes.';
          }
          mergedByCode.set(remoteRoom.code, remoteRoom);
        }
      }
      this.data.rooms = Array.from(mergedByCode.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 40);
      this.persistNow();
    }
  }

  private load() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
        const shouldUpgradePool = isLegacyPlayerPool(parsed.customPlayerPool);
        const enrichedPool = !shouldUpgradePool
          ? enrichPoolWithFormerTeams(parsed.customPlayerPool as Player[])
          : { players: [...SAMPLE_PLAYERS], changed: true };
        this.data = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
          customPlayerPool: enrichedPool.players,
          recentSequenceHashes: Array.isArray(parsed.recentSequenceHashes)
            ? parsed.recentSequenceHashes.slice(-12)
            : [],
        };
        if (shouldUpgradePool || enrichedPool.changed) {
          this.persistNow();
        }
      } else {
        this.persistNow();
      }
    } catch {
      this.data = {
        users: [],
        rooms: [],
        customPlayerPool: [...SAMPLE_PLAYERS],
        recentSequenceHashes: [],
      };
    }
  }

  public scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, 300);
  }

  public persistNow() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpPath = `${DB_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmpPath, DB_PATH);
    } catch {
      // Ignore write failures in read-only edge containers gracefully
    }
  }

  public hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  public verifyPassword(password: string, storedHash: string): boolean {
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }

  public signToken(user: AuthUser): string {
    const payload = Buffer.from(
      JSON.stringify({
        id: user.id,
        username: user.username,
        email: user.email,
        isGuest: user.isGuest,
        exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
      }),
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifyToken(token: string | undefined | null): AuthUser | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AuthUser & {
        exp: number;
      };
      if (!decoded.id || !decoded.username || decoded.exp < Date.now()) {
        return null;
      }
      return {
        id: decoded.id,
        username: decoded.username,
        email: decoded.email,
        isGuest: Boolean(decoded.isGuest),
      };
    } catch {
      return null;
    }
  }

  public registerUser(username: string, password: string, email?: string): AuthUser {
    const cleanName = username.trim();
    const existing = this.data.users.find(
      (u) => !u.isGuest && u.username.toLowerCase() === cleanName.toLowerCase(),
    );
    if (existing) {
      throw new Error('Username already exists. Please sign in or choose another name.');
    }

    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: cleanName,
      email: email?.trim() || undefined,
      passwordHash: this.hashPassword(password),
      isGuest: false,
      createdAt: Date.now(),
    };
    this.data.users.push(user);
    this.scheduleSave();

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      isGuest: false,
    };
  }

  public loginUser(username: string, password: string): AuthUser {
    const cleanName = username.trim();
    const found = this.data.users.find(
      (u) => !u.isGuest && u.username.toLowerCase() === cleanName.toLowerCase(),
    );
    if (!found || !found.passwordHash || !this.verifyPassword(password, found.passwordHash)) {
      throw new Error('Invalid username or password.');
    }
    return {
      id: found.id,
      username: found.username,
      email: found.email,
      isGuest: false,
    };
  }

  public createGuestUser(username: string): AuthUser {
    const cleanName = username.trim().slice(0, 24) || `Owner-${Math.floor(100 + Math.random() * 900)}`;
    const user: StoredUser = {
      id: `gst_${crypto.randomUUID()}`,
      username: cleanName,
      passwordHash: null,
      isGuest: true,
      createdAt: Date.now(),
    };
    this.data.users.push(user);
    this.scheduleSave();
    return {
      id: user.id,
      username: user.username,
      isGuest: true,
    };
  }

  public getRooms(): AuctionRoom[] {
    return this.data.rooms;
  }

  public getRoomByCode(code: string): AuctionRoom | undefined {
    const upper = code.trim().toUpperCase();
    return this.data.rooms.find((r) => r.code === upper);
  }

  public saveRoom(room: AuctionRoom) {
    const idx = this.data.rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) {
      this.data.rooms[idx] = room;
    } else {
      this.data.rooms.push(room);
    }
    // Keep at most 40 most recent rooms to bound disk usage
    if (this.data.rooms.length > 40) {
      this.data.rooms.sort((a, b) => b.updatedAt - a.updatedAt);
      this.data.rooms = this.data.rooms.slice(0, 40);
    }
    this.scheduleSave();
    this.scheduleSupabaseRoomSync(room);
  }

  private scheduleSupabaseRoomSync(room: AuctionRoom) {
    const existing = this.roomSyncTimers.get(room.code);
    if (existing) clearTimeout(existing);

    const isTerminalOrLobby =
      room.auctionState.status === 'finished' || room.auctionState.status === 'lobby';
    if (isTerminalOrLobby) {
      this.roomSyncTimers.delete(room.code);
      void syncRoomToSupabase(room);
      return;
    }

    const timer = setTimeout(() => {
      this.roomSyncTimers.delete(room.code);
      void syncRoomToSupabase(room);
    }, 900);
    this.roomSyncTimers.set(room.code, timer);
  }

  public getCustomPlayerPool(): Player[] {
    return this.data.customPlayerPool;
  }

  public setCustomPlayerPool(players: Player[], updatedBy?: string) {
    this.data.customPlayerPool = players;
    this.scheduleSave();
    void syncPlayerPoolToSupabase(players, updatedBy);
  }

  public getRecentSequenceHashes(): string[] {
    return this.data.recentSequenceHashes ?? [];
  }

  public recordSequenceHash(hash: string) {
    if (!hash) return;
    const prev = this.data.recentSequenceHashes ?? [];
    const next = [...prev.filter((h) => h !== hash), hash].slice(-12);
    this.data.recentSequenceHashes = next;
    this.scheduleSave();
  }
}

export const store = new PersistentStore();
