import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import type {
  AuctionRoom,
  AuthUser,
  BotDifficulty,
  BotPersonality,
  Player,
  RoomMode,
  RoomPrivacy,
  TeamMatchPlan,
} from './shared/types';
import { auctionManager } from './server/auctionManager';
import { store } from './server/store';
import { supabaseServerStatus, verifySupabaseAccessToken } from './server/supabaseServer';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const PORT = Number(process.env.PORT || 3000);

const rateBucket = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const entry = rateBucket.get(key);
    if (!entry || entry.resetAt < now) {
      rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (entry.count >= maxPerMin) {
      return res.status(429).json({ error: 'Too many requests. Slow down for a moment.' });
    }
    entry.count += 1;
    return next();
  };
}

async function resolveAuthUser(token: string | null | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const localUser = store.verifyToken(token);
  if (localUser) return localUser;
  return verifySupabaseAccessToken(token);
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const user = await resolveAuthUser(token);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in or enter a nickname.' });
  }
  req.user = user;
  return next();
}

async function startServer() {
  await store.hydrateFromSupabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverNow: Date.now(), supabase: supabaseServerStatus });
  });

  app.post('/api/auth/register', rateLimit(30), (req, res) => {
    try {
      const { username, password, email } = req.body ?? {};
      if (!username || typeof username !== 'string' || username.trim().length < 2) {
        return res.status(400).json({ error: 'Username must be at least 2 characters.' });
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      const user = store.registerUser(username, password, email);
      const token = store.signToken(user);
      return res.status(201).json({ user, token });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/login', rateLimit(40), (req, res) => {
    try {
      const { username, password } = req.body ?? {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password are required.' });
      }
      const user = store.loginUser(String(username), String(password));
      const token = store.signToken(user);
      return res.json({ user, token });
    } catch (err) {
      return res.status(401).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/guest', rateLimit(60), (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const user = store.createGuestUser(username);
    const token = store.signToken(user);
    return res.json({ user, token });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/players', (_req, res) => {
    res.json({ players: store.getCustomPlayerPool() });
  });

  app.put('/api/players', requireAuth, (req, res) => {
    const players = req.body?.players as Player[] | undefined;
    if (!Array.isArray(players) || players.length === 0) {
      return res.status(400).json({ error: 'Provide a non-empty players array.' });
    }
    store.setCustomPlayerPool(players, req.user?.username);
    return res.json({ players });
  });

  app.get('/api/rooms/public', (_req, res) => {
    const rooms = store
      .getRooms()
      .filter((r) => r.privacy === 'public' && r.auctionState.status !== 'finished')
      .slice(-12)
      .reverse()
      .map((r) => ({
        code: r.code,
        name: r.name,
        hostUsername: r.hostUsername,
        status: r.auctionState.status,
        humanCount: r.teams.filter((t) => t.ownerType === 'human').length,
        botCount: r.teams.filter((t) => t.ownerType === 'bot').length,
      }));
    res.json({ rooms });
  });

  app.post('/api/rooms', requireAuth, rateLimit(30), (req, res) => {
    try {
      const {
        name,
        mode,
        privacy,
        selectedTeamId,
        botCount,
        botDifficulty,
        randomBotPersonalities,
        settings,
        players,
        previousSequenceHash,
      } = req.body ?? {};
      const roomMode: RoomMode = mode === 'multiplayer' ? 'multiplayer' : 'solo';
      const roomPrivacy: RoomPrivacy = privacy === 'public' ? 'public' : 'private';

      const room = auctionManager.createRoom({
        user: req.user!,
        name: typeof name === 'string' ? name : '',
        mode: roomMode,
        privacy: roomPrivacy,
        selectedTeamId: typeof selectedTeamId === 'string' ? selectedTeamId : undefined,
        botCount: typeof botCount === 'number' ? botCount : undefined,
        botDifficulty: botDifficulty as BotDifficulty | undefined,
        randomBotPersonalities: Boolean(randomBotPersonalities),
        settings,
        players: Array.isArray(players) ? players : undefined,
        previousSequenceHash: typeof previousSequenceHash === 'string' ? previousSequenceHash : undefined,
      });

      return res.status(201).json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/import', requireAuth, rateLimit(20), (req, res) => {
    try {
      const snapshot = req.body?.room as AuctionRoom;
      const room = auctionManager.importSavedRoom(req.user!, snapshot);
      return res.status(201).json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/rooms/:code', requireAuth, (req, res) => {
    const room = store.getRoomByCode(String(req.params.code));
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    return res.json({ room, serverNow: Date.now() });
  });

  app.post('/api/rooms/:code/join', requireAuth, (req, res) => {
    try {
      const room = auctionManager.joinRoom(String(req.params.code), req.user!);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(404).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/chat', requireAuth, rateLimit(60), (req, res) => {
    try {
      const room = auctionManager.sendChatMessage(
        String(req.params.code),
        req.user!,
        String(req.body?.text ?? ''),
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/select-team', requireAuth, (req, res) => {
    try {
      const { teamId } = req.body ?? {};
      if (!teamId) return res.status(400).json({ error: 'teamId is required.' });
      const room = auctionManager.selectHumanTeam(String(req.params.code), req.user!, String(teamId));
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/configure-team', requireAuth, (req, res) => {
    try {
      const { teamId, ownerType, personality, difficulty } = req.body ?? {};
      const room = auctionManager.configureTeamSlot(
        String(req.params.code),
        req.user!.id,
        String(teamId),
        {
          ownerType: ownerType === 'empty' ? 'empty' : 'bot',
          personality: personality as BotPersonality | undefined,
          difficulty: difficulty as BotDifficulty | undefined,
        },
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/bot-difficulty', requireAuth, (req, res) => {
    try {
      const room = auctionManager.setRoomBotDifficulty(
        String(req.params.code),
        req.user!.id,
        req.body?.difficulty as BotDifficulty,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/rooms/:code/settings', requireAuth, (req, res) => {
    try {
      const room = auctionManager.updateSettings(String(req.params.code), req.user!.id, req.body ?? {});
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.put('/api/rooms/:code/players', requireAuth, (req, res) => {
    try {
      const players = req.body?.players as Player[];
      const room = auctionManager.updateRoomPlayers(String(req.params.code), req.user!.id, players);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/start', requireAuth, (req, res) => {
    try {
      const room = auctionManager.startAuction(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/draft-pick', requireAuth, (req, res) => {
    try {
      const room = auctionManager.makeDraftPick(
        String(req.params.code),
        req.user!.id,
        String(req.body?.playerId),
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/pause', requireAuth, (req, res) => {
    try {
      const room = auctionManager.pauseAuction(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/resume', requireAuth, (req, res) => {
    try {
      const room = auctionManager.resumeAuction(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/restart', requireAuth, (req, res) => {
    try {
      const room = auctionManager.restartAuction(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/skip', requireAuth, (req, res) => {
    try {
      const markUnsold = Boolean(req.body?.markUnsold);
      const room = auctionManager.skipOrUnsoldCurrent(
        String(req.params.code),
        req.user!.id,
        markUnsold,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/fast-forward', requireAuth, (req, res) => {
    try {
      const room = auctionManager.fastForwardCurrent(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/finish', requireAuth, (req, res) => {
    try {
      const room = auctionManager.endAuctionEarly(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/pass', requireAuth, (req, res) => {
    try {
      const room = auctionManager.passCurrentPlayer(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/auto-bid', requireAuth, (req, res) => {
    try {
      const { teamId, playerId, maxLakhs } = req.body ?? {};
      const room = auctionManager.setAutoBidTarget(
        String(req.params.code),
        req.user!.id,
        String(teamId),
        String(playerId),
        Number(maxLakhs ?? 0),
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/targets', requireAuth, (req, res) => {
    try {
      const { playerId } = req.body ?? {};
      const result = auctionManager.toggleTargetPlayer(
        String(req.params.code),
        req.user!.id,
        String(playerId ?? ''),
      );
      return res.json({ room: result.room, targets: result.targets, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/bid', requireAuth, rateLimit(180), (req, res) => {
    try {
      const { teamId, amountLakhs } = req.body ?? {};
      const room = auctionManager.placeBid({
        roomCode: String(req.params.code),
        teamId: String(teamId),
        amountLakhs: Math.round(Number(amountLakhs)),
        actorUserId: req.user!.id,
        isBot: false,
      });
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/rtm', requireAuth, rateLimit(120), (req, res) => {
    try {
      const { action, counterBidLakhs } = req.body ?? {};
      const parsedAction =
        action === 'match' || action === 'counter' || action === 'decline' ? action : 'decline';
      const room = auctionManager.respondRtm(
        String(req.params.code),
        req.user!.id,
        {
          action: parsedAction,
          counterBidLakhs:
            counterBidLakhs !== undefined ? Math.round(Number(counterBidLakhs)) : undefined,
        },
        false,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  // Unsold Recall
  app.post('/api/rooms/:code/recall/start', requireAuth, (req, res) => {
    try {
      const room = auctionManager.startUnsoldRecall(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/recall/nominate', requireAuth, (req, res) => {
    try {
      const room = auctionManager.nominateRecallPlayer(
        String(req.params.code),
        req.user!.id,
        String(req.body?.playerId),
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  // Trade Window
  app.post('/api/rooms/:code/trade/start', requireAuth, (req, res) => {
    try {
      const room = auctionManager.enterTradeWindow(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trade/propose', requireAuth, (req, res) => {
    try {
      const room = auctionManager.proposeTrade(String(req.params.code), req.user!.id, req.body ?? {});
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trade/respond', requireAuth, (req, res) => {
    try {
      const room = auctionManager.respondTrade(
        String(req.params.code),
        req.user!.id,
        String(req.body?.tradeId),
        Boolean(req.body?.accept),
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  // IPL Season & Match Planner
  app.post('/api/rooms/:code/season/start', requireAuth, (req, res) => {
    try {
      const room = auctionManager.startSeason(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/season/plan', requireAuth, (req, res) => {
    try {
      const { teamId, plan } = req.body ?? {};
      const room = auctionManager.updateMatchPlan(
        String(req.params.code),
        req.user!.id,
        String(teamId),
        plan as TeamMatchPlan,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/season/simulate', requireAuth, (req, res) => {
    try {
      const room = auctionManager.simulateSeasonStep(String(req.params.code), req.user!.id, {
        autoRest: Boolean(req.body?.autoRest),
      });
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/season/next', requireAuth, (req, res) => {
    try {
      const retainedPlayerIds = Array.isArray(req.body?.retainedPlayerIds)
        ? (req.body.retainedPlayerIds as string[])
        : [];
      const room = auctionManager.startNextSeason(
        String(req.params.code),
        req.user!.id,
        retainedPlayerIds,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');
  const teamLogosDir = isProd
    ? path.join(distDir, 'team-logos')
    : path.resolve(process.cwd(), 'public/team-logos');

  app.use(
    '/team-logos',
    express.static(teamLogosDir, {
      etag: true,
      lastModified: true,
      maxAge: '30d',
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
      },
    }),
  );

  const playersDir = isProd
    ? path.join(distDir, 'players')
    : path.resolve(process.cwd(), 'public/players');

  app.use(
    '/players',
    express.static(playersDir, {
      etag: true,
      lastModified: true,
      maxAge: '30d',
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
      },
    }),
  );

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url ?? '/ws', `http://${req.headers.host || 'localhost:3000'}`);
    const token = url.searchParams.get('token');
    const roomCode = url.searchParams.get('room');
    const user = await resolveAuthUser(token);

    if (!user) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    const conn = auctionManager.registerClient(ws, user.id);
    if (roomCode) {
      auctionManager.joinClientToRoom(conn, roomCode);
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; roomCode?: string };
        if (msg.type === 'room:join' && msg.roomCode) {
          auctionManager.joinClientToRoom(conn, msg.roomCode);
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      auctionManager.unregisterClient(conn);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`THE BIDDING ROOM server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
