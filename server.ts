import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer } from 'ws';
import type { AuthUser, BotDifficulty, BotPersonality, Player, RoomMode, RoomPrivacy, TeamLineup } from './shared/types';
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

// Lightweight in-memory rate limiter for API routes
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
  app.use(express.json({ limit: '2mb' }));

  const uploadCloneAudio = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverNow: Date.now(), supabase: supabaseServerStatus });
  });

  // IndicF5 Voice Cloning Proxy -> Google Colab + ngrok FastAPI server
  app.post(
    '/api/clone',
    rateLimit(120),
    (req, res, next) => {
      uploadCloneAudio.single('ref_audio')(req, res, (err: unknown) => {
        if (err) {
          const msg = err instanceof Error ? err.message : 'Invalid multipart audio upload.';
          return res.status(400).json({ error: msg });
        }
        return next();
      });
    },
    async (req, res) => {
    console.log('[POST /api/clone] INDICF5_API_URL configured:', Boolean(process.env.INDICF5_API_URL));

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawRefText = typeof req.body?.ref_text === 'string' ? req.body.ref_text.trim() : '';
    const refAudioFile = req.file;

    if (!rawText || !rawRefText || !refAudioFile || !refAudioFile.buffer?.length) {
      return res.status(400).json({
        error: 'Missing required fields: text, ref_text, and ref_audio (.wav file) are all required.',
      });
    }

    if (rawText.length > 1000 || rawRefText.length > 1000) {
      return res.status(400).json({ error: 'text and ref_text must not exceed 1000 characters.' });
    }

    const upstreamRawUrl = (process.env.INDICF5_API_URL ?? '').trim().replace(/\/+$/, '');
    if (!upstreamRawUrl) {
      return res.status(500).json({
        error: 'INDICF5_API_URL is not configured on the server.',
      });
    }

    let upstreamUrl: URL;
    try {
      upstreamUrl = new URL(upstreamRawUrl);
      if (upstreamUrl.protocol !== 'http:' && upstreamUrl.protocol !== 'https:') {
        return res.status(500).json({ error: 'INDICF5_API_URL must use http or https.' });
      }
      if (upstreamUrl.pathname === '' || upstreamUrl.pathname === '/') {
        upstreamUrl.pathname = '/clone';
      }
    } catch {
      return res.status(500).json({ error: 'INDICF5_API_URL is not a valid URL.' });
    }

    try {
      const upstreamForm = new FormData();
      upstreamForm.append('text', rawText);
      upstreamForm.append('ref_text', rawRefText);
      const audioBlob = new Blob([new Uint8Array(refAudioFile.buffer)], {
        type: refAudioFile.mimetype || 'audio/wav',
      });
      upstreamForm.append('ref_audio', audioBlob, refAudioFile.originalname || 'ref_audio.wav');

      console.log(
        '[POST /api/clone] Forwarding POST FormData to host:',
        upstreamUrl.host,
        'path:',
        upstreamUrl.pathname,
      );

      const upstreamRes = await fetch(upstreamUrl.toString(), {
        method: 'POST',
        headers: {
          'ngrok-skip-browser-warning': 'true',
          'User-Agent': 'IndicF5-Client',
        },
        body: upstreamForm,
        signal: AbortSignal.timeout(90_000),
      });

      const upstreamContentType = upstreamRes.headers.get('content-type') || '';
      console.log(
        '[POST /api/clone] Upstream response status:',
        upstreamRes.status,
        'content-type:',
        upstreamContentType,
      );

      if (!upstreamRes.ok) {
        const detail = await upstreamRes.text().catch(() => '');
        return res.status(502).json({
          error: `Upstream voice cloning server returned HTTP ${upstreamRes.status}.`,
          detail: detail.slice(0, 300) || undefined,
        });
      }

      if (upstreamContentType.includes('text/html')) {
        const detail = await upstreamRes.text().catch(() => '');
        return res.status(502).json({
          error: 'Upstream voice cloning server returned HTML instead of audio/wav.',
          detail: detail.slice(0, 200) || undefined,
        });
      }

      const audioBuffer = Buffer.from(await upstreamRes.arrayBuffer());
      if (audioBuffer.length === 0) {
        return res.status(502).json({
          error: 'Upstream voice cloning server returned an empty audio file.',
        });
      }
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).send(audioBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream connection failed';
      console.error('[POST /api/clone] Upstream request failed:', message);
      return res.status(502).json({
        error: 'Voice cloning server unreachable or timed out (90s). Verify your Colab FastAPI tunnel is active.',
        detail: message,
      });
    }
  });

  // Auth routes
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

  // Player Database routes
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

  // Rooms routes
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

  app.post('/api/rooms/:code/fast-forward', requireAuth, (req, res) => {
    try {
      const room = auctionManager.fastForwardCurrent(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/targets', requireAuth, (req, res) => {
    try {
      const { togglePlayerId, autoBidCapLakhs } = req.body ?? {};
      const room = auctionManager.updateUserTargets(String(req.params.code), req.user!.id, {
        togglePlayerId: typeof togglePlayerId === 'string' ? togglePlayerId : undefined,
        autoBidCapLakhs:
          autoBidCapLakhs === null
            ? null
            : typeof autoBidCapLakhs === 'number'
              ? autoBidCapLakhs
              : undefined,
      });
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/lineup', requireAuth, (req, res) => {
    try {
      const lineup = (req.body?.lineup ?? req.body ?? {}) as Partial<TeamLineup>;
      const room = auctionManager.updateTeamLineup(String(req.params.code), req.user!.id, lineup);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/chat', requireAuth, rateLimit(90), (req, res) => {
    try {
      const { text, mediaType, mediaUrl } = req.body ?? {};
      const room = auctionManager.addChatMessage(String(req.params.code), req.user!, {
        text: typeof text === 'string' ? text : undefined,
        mediaType: mediaType === 'gif' || mediaType === 'image' ? mediaType : undefined,
        mediaUrl: typeof mediaUrl === 'string' ? mediaUrl : undefined,
      });
      return res.json({ room, serverNow: Date.now() });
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

  app.post('/api/rooms/:code/rtm', requireAuth, rateLimit(60), (req, res) => {
    try {
      const useRtm = Boolean(req.body?.useRtm);
      const room = auctionManager.useRtmDecision(String(req.params.code), req.user!.id, useRtm);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/draft/pick', requireAuth, rateLimit(120), (req, res) => {
    try {
      const { teamId, playerId } = req.body ?? {};
      const room = auctionManager.makeDraftPick({
        roomCode: String(req.params.code),
        teamId: String(teamId),
        playerId: String(playerId),
        actorUserId: req.user!.id,
        isBot: false,
      });
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trades', requireAuth, rateLimit(60), (req, res) => {
    try {
      const {
        toTeamId,
        offerPlayerId,
        requestPlayerId,
        offerPlayerIds,
        requestPlayerIds,
        offerCashLakhs,
        requestCashLakhs,
      } = req.body ?? {};
      const room = auctionManager.proposeTrade(String(req.params.code), req.user!.id, {
        toTeamId: String(toTeamId),
        offerPlayerId: offerPlayerId ? String(offerPlayerId) : undefined,
        requestPlayerId: requestPlayerId ? String(requestPlayerId) : undefined,
        offerPlayerIds: Array.isArray(offerPlayerIds) ? offerPlayerIds.map(String) : undefined,
        requestPlayerIds: Array.isArray(requestPlayerIds) ? requestPlayerIds.map(String) : undefined,
        offerCashLakhs: offerCashLakhs !== undefined ? Number(offerCashLakhs) : undefined,
        requestCashLakhs: requestCashLakhs !== undefined ? Number(requestCashLakhs) : undefined,
      });
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trades/:tradeId/respond', requireAuth, rateLimit(60), (req, res) => {
    try {
      const rawAction = String(req.body?.action ?? '');
      const action =
        rawAction === 'accept' || rawAction === 'reject' || rawAction === 'cancel'
          ? rawAction
          : null;
      if (!action) return res.status(400).json({ error: 'Invalid trade action.' });
      const room = auctionManager.respondToTrade(
        String(req.params.code),
        req.user!.id,
        String(req.params.tradeId),
        action,
      );
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trade/open', requireAuth, (req, res) => {
    try {
      const room = auctionManager.openTradeWindow(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/rooms/:code/trade/close', requireAuth, (req, res) => {
    try {
      const room = auctionManager.closeTradeWindow(String(req.params.code), req.user!.id);
      return res.json({ room, serverNow: Date.now() });
    } catch (err) {
      return res.status(403).json({ error: (err as Error).message });
    }
  });

  // Serve local static IPL team logos with long-lived browser caching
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
      maxAge: '365d',
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  const voicesDir = isProd
    ? path.join(distDir, 'voices')
    : path.resolve(process.cwd(), 'public/voices');

  app.use(
    '/voices',
    express.static(voicesDir, {
      etag: true,
      lastModified: true,
      maxAge: 0,
      fallthrough: false,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      },
    }),
    (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      res.status(404).end();
    },
  );

  // Prevent unknown /api/* requests from falling through to Vite SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Vite or Static Frontend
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

  // Real-time WebSocket server attached on port 3000 (/ws)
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
    console.log(`IPL Auction Madness server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
