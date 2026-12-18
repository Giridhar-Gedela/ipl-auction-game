import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  LocalAudioPreferences,
  Player,
} from '../shared/types';
import { SAMPLE_PLAYERS } from '../shared/samplePlayers';
import {
  api,
  getAuthToken,
  loadAudioPrefs,
  loadLastSequenceHash,
  saveAudioPrefs,
  saveLastSequenceHash,
  setAuthToken,
} from './utils/apiClient';
import { DEFAULT_AUCTION_SETTINGS } from './game/rules';
import { isSupabaseConfigured, supabase } from './lib/supabaseClient';
import { preloadTeamLogos } from './utils/teamLogos';
import { preloadActiveSetImages } from './utils/playerImages';
import { soundEngine } from './utils/soundEngine';
import { AuthModal } from './components/AuthModal';
import { HomeScreen } from './components/HomeScreen';
import { RoomLobby } from './components/RoomLobby';
import { AuctionArena } from './components/AuctionArena';
import { ResultsDashboard } from './components/ResultsDashboard';
import { TradeWindowView } from './components/TradeWindowView';
import { MatchPlannerView } from './components/MatchPlannerView';
import { SettingsModal } from './components/SettingsModal';
import { PlayerDatabaseModal } from './components/PlayerDatabaseModal';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [globalPlayers, setGlobalPlayers] = useState<Player[]>(SAMPLE_PLAYERS);
  const [audioPrefs, setAudioPrefs] = useState<LocalAudioPreferences>(() => loadAudioPrefs());
  const [draftSettings, setDraftSettings] = useState<AuctionSettings>(DEFAULT_AUCTION_SETTINGS);
  const [showAuth, setShowAuth] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDatabase, setShowDatabase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestSoundCue, setLatestSoundCue] = useState<{ cue: string; seq: number } | null>(null);
  const [latestFxTier, setLatestFxTier] = useState<{
    tier: '15cr' | '20cr' | '25cr';
    seq: number;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const cueSeqRef = useRef(0);
  const autoBootedRef = useRef(false);

  // Preload all 10 IPL team logos once on app initialization
  useEffect(() => {
    void preloadTeamLogos();
  }, []);

  // Preload upcoming & active-set player portraits cleanly
  useEffect(() => {
    if (room?.players?.length) {
      preloadActiveSetImages(room.players, room.auctionState.currentPlayerIndex);
    } else if (globalPlayers.length > 0) {
      preloadActiveSetImages(globalPlayers, 0, 16);
    }
  }, [room?.code, room?.auctionState.currentPlayerIndex, room?.players, globalPlayers]);

  // Sync body state attribute for reliable testing & lifecycle clarity
  useEffect(() => {
    if (!room) {
      document.body.dataset.state = 'title';
    } else if (room.auctionState.status === 'finished' || room.seasonState?.championTeamId) {
      document.body.dataset.state = 'gameover';
    } else if (room.auctionState.status === 'paused') {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [room]);

  // Restore Supabase Email Auth session on boot and listen for token refreshes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    function syncSession(session: { access_token: string; user: { id: string; email?: string; user_metadata?: Record<string, unknown> } } | null) {
      if (!session?.user) return;
      const meta = session.user.user_metadata ?? {};
      const displayName =
        typeof meta.username === 'string' && meta.username.trim()
          ? meta.username.trim()
          : session.user.email?.split('@')[0] || 'FranchiseOwner';
      setAuthToken(session.access_token);
      setUser({
        id: session.user.id,
        username: displayName,
        email: session.user.email,
        isGuest: false,
      });
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) syncSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setAuthToken(null);
        setUser((prev) => (prev?.isGuest ? prev : null));
      } else if (session) {
        syncSession(session);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Load global player pool on boot
  useEffect(() => {
    api
      .getPlayers()
      .then((res) => {
        if (res.players?.length) setGlobalPlayers(res.players);
      })
      .catch(() => {});
  }, []);

  const ensureAuthenticated = useCallback(
    async (preferredName?: string): Promise<AuthUser> => {
      const cleanName = preferredName?.trim();
      if (user && getAuthToken()) {
        if (cleanName && user.isGuest && user.username !== cleanName) {
          const res = await api.guestLogin(cleanName);
          setAuthToken(res.token);
          setUser(res.user);
          return res.user;
        }
        return user;
      }
      const fallbackName =
        cleanName && cleanName.length >= 2
          ? cleanName
          : `Owner_${Math.floor(100 + Math.random() * 900)}`;
      const res = await api.guestLogin(fallbackName);
      setAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    [user],
  );

  // Connect / reconnect WebSocket whenever inside a room
  useEffect(() => {
    const token = getAuthToken();
    if (!room?.code || !token) return;

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token!)}&room=${encodeURIComponent(room!.code)}`,
      );
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as {
            type?: string;
            room?: AuctionRoom;
            serverNow?: number;
            soundCue?: string;
            fxTier?: '15cr' | '20cr' | '25cr';
          };
          if (msg.type === 'room:state' && msg.room) {
            if (typeof msg.serverNow === 'number') {
              setServerClockOffsetMs(msg.serverNow - Date.now());
            }
            setRoom(msg.room);
            if (msg.soundCue) {
              cueSeqRef.current += 1;
              setLatestSoundCue({ cue: msg.soundCue, seq: cueSeqRef.current });
            }
            if (msg.fxTier) {
              cueSeqRef.current += 1;
              setLatestFxTier({ tier: msg.fxTier, seq: cueSeqRef.current });
            }
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          reconnectTimer = setTimeout(() => {
            // Re-fetch authoritative snapshot on reconnect
            api
              .getRoom(room!.code)
              .then((res) => {
                setServerClockOffsetMs(res.serverNow - Date.now());
                setRoom(res.room);
              })
              .catch(() => {});
            connect();
          }, 1500);
        }
      };
    }

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [room?.code, user?.id]);

  // Handle ?room=CODE invite links and ?autostart=1
  useEffect(() => {
    if (autoBootedRef.current) return;
    autoBootedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('room');
    const autostart = params.get('autostart') === '1';

    if (inviteCode) {
      (async () => {
        setBusy(true);
        try {
          await ensureAuthenticated();
          const res = await api.joinRoom(inviteCode);
          setServerClockOffsetMs(res.serverNow - Date.now());
          setRoom(res.room);
        } catch (err) {
          setErrorMsg((err as Error).message);
        } finally {
          setBusy(false);
        }
      })();
    } else if (autostart) {
      (async () => {
        setBusy(true);
        try {
          await ensureAuthenticated();
          const created = await api.createRoom({
            name: 'THE BIDDING ROOM',
            mode: 'solo',
            privacy: 'private',
            botCount: 9,
            botDifficulty: 'medium',
            settings: draftSettings,
            players: globalPlayers,
            previousSequenceHash: loadLastSequenceHash(),
          });
          saveLastSequenceHash(created.room.sequenceHash);
          const started = await api.startAuction(created.room.code);
          setServerClockOffsetMs(started.serverNow - Date.now());
          setRoom(started.room);
        } catch (err) {
          setErrorMsg((err as Error).message);
        } finally {
          setBusy(false);
        }
      })();
    }
  }, [ensureAuthenticated, globalPlayers]);

  function handleUpdateAudioPrefs(next: LocalAudioPreferences) {
    setAudioPrefs(next);
    saveAudioPrefs(next);
  }

  function handleToggleMute() {
    const nextMute = !audioPrefs.muteAll;
    if (nextMute) soundEngine.stopCommentarySpeech();
    handleUpdateAudioPrefs({ ...audioPrefs, muteAll: nextMute });
  }

  function handleToggleCommentary() {
    const nextShow = audioPrefs.showCommentary === false;
    if (!nextShow) soundEngine.stopCommentarySpeech();
    handleUpdateAudioPrefs({ ...audioPrefs, showCommentary: nextShow });
  }

  async function handleQuickSoloStart(opts: { ownerName: string }) {
    setErrorMsg(null);
    setBusy(true);
    try {
      await ensureAuthenticated(opts.ownerName);
      const res = await api.createRoom({
        name: 'Solo Mega Auction',
        mode: 'solo',
        privacy: 'private',
        botCount: 0,
        botDifficulty: draftSettings.aiDifficulty ?? 'medium',
        randomBotPersonalities: true,
        settings: draftSettings,
        players: globalPlayers,
        previousSequenceHash: loadLastSequenceHash(),
      });
      saveLastSequenceHash(res.room.sequenceHash);
      setServerClockOffsetMs(res.serverNow - Date.now());
      setRoom(res.room);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMultiplayer(
    ownerName: string,
    roomName: string,
    privacy: 'private' | 'public',
  ) {
    setErrorMsg(null);
    setBusy(true);
    try {
      await ensureAuthenticated(ownerName);
      const res = await api.createRoom({
        name: roomName,
        mode: 'multiplayer',
        privacy,
        botCount: 0,
        settings: draftSettings,
        players: globalPlayers,
        previousSequenceHash: loadLastSequenceHash(),
      });
      saveLastSequenceHash(res.room.sequenceHash);
      setServerClockOffsetMs(res.serverNow - Date.now());
      setRoom(res.room);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinByCode(ownerName: string, code: string) {
    setErrorMsg(null);
    setBusy(true);
    try {
      await ensureAuthenticated(ownerName);
      const res = await api.joinRoom(code);
      setServerClockOffsetMs(res.serverNow - Date.now());
      setRoom(res.room);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleImportSavedGame(ownerName: string, snapshot: AuctionRoom) {
    setErrorMsg(null);
    setBusy(true);
    try {
      await ensureAuthenticated(ownerName);
      const res = await api.importRoom(snapshot);
      saveLastSequenceHash(res.room.sequenceHash);
      setServerClockOffsetMs(res.serverNow - Date.now());
      setRoom(res.room);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePlayers(nextPlayers: Player[]) {
    setGlobalPlayers(nextPlayers);
    try {
      await ensureAuthenticated();
      await api.savePlayers(nextPlayers);
      if (room && room.hostUserId === user?.id) {
        const res = await api.updateRoomPlayers(room.code, nextPlayers);
        setRoom(res.room);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  async function handleUpdateRoomSettings(partial: Partial<AuctionSettings>) {
    setDraftSettings((prev) => ({ ...prev, ...partial }));
    if (!room) return;
    try {
      const res = await api.updateSettings(room.code, partial);
      setRoom(res.room);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  }

  const isHost = Boolean(room && user && room.hostUserId === user.id);

  return (
    <>
      {!room || !user ? (
        <HomeScreen
          user={user}
          muted={audioPrefs.muteAll}
          draftSettings={draftSettings}
          onUpdateDraftSettings={(partial) =>
            setDraftSettings((prev) => ({ ...prev, ...partial }))
          }
          onToggleMute={handleToggleMute}
          onOpenAuth={() => setShowAuth(true)}
          onOpenDatabase={() => setShowDatabase(true)}
          onOpenSettings={() => setShowSettings(true)}
          onQuickSoloStart={handleQuickSoloStart}
          onCreateMultiplayer={handleCreateMultiplayer}
          onJoinByCode={handleJoinByCode}
          onImportSavedGame={handleImportSavedGame}
          busy={busy}
          errorMsg={errorMsg}
        />
      ) : room.auctionState.status === 'lobby' ? (
        <RoomLobby
          room={room}
          user={user}
          onRoomUpdate={setRoom}
          onLeaveRoom={() => setRoom(null)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenDatabase={() => setShowDatabase(true)}
        />
      ) : room.auctionState.status === 'trade' ? (
        <TradeWindowView
          room={room}
          user={user}
          onRoomUpdate={setRoom}
          onLeaveRoom={() => setRoom(null)}
        />
      ) : room.auctionState.status === 'season' ? (
        <MatchPlannerView
          room={room}
          user={user}
          onRoomUpdate={setRoom}
          onLeaveRoom={() => setRoom(null)}
        />
      ) : room.auctionState.status === 'finished' ? (
        <ResultsDashboard
          room={room}
          isHost={isHost}
          onPlayAgain={async () => {
            const res = await api.restartAuction(room.code);
            saveLastSequenceHash(res.room.sequenceHash);
            setRoom(res.room);
          }}
          onStartTrade={async () => {
            const res = await api.startTradeWindow(room.code);
            setRoom(res.room);
          }}
          onStartSeason={async () => {
            const res = await api.startSeason(room.code);
            setRoom(res.room);
          }}
          onBackHome={() => setRoom(null)}
        />
      ) : (
        <AuctionArena
          room={room}
          serverClockOffsetMs={serverClockOffsetMs}
          user={user}
          audioPrefs={audioPrefs}
          latestSoundCue={latestSoundCue}
          latestFxTier={latestFxTier}
          onToggleMute={handleToggleMute}
          onToggleCommentary={handleToggleCommentary}
          onOpenSettings={() => setShowSettings(true)}
          onOpenDatabase={() => setShowDatabase(true)}
          onRoomUpdate={setRoom}
          onLeaveRoom={() => setRoom(null)}
        />
      )}

      <AuthModal
        isOpen={showAuth}
        currentUser={user}
        onClose={() => setShowAuth(false)}
        onAuthenticated={(authUser, token) => {
          setAuthToken(token);
          setUser(authUser);
        }}
        onSignOut={async () => {
          if (isSupabaseConfigured && supabase) {
            await supabase.auth.signOut().catch(() => {});
          }
          setAuthToken(null);
          setUser(null);
        }}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        isHost={!room || isHost}
        auctionStatus={room?.auctionState.status}
        roomSettings={room?.settings ?? draftSettings}
        onUpdateRoomSettings={handleUpdateRoomSettings}
        audioPrefs={audioPrefs}
        onUpdateAudioPrefs={handleUpdateAudioPrefs}
      />

      <PlayerDatabaseModal
        isOpen={showDatabase}
        onClose={() => setShowDatabase(false)}
        players={room ? room.players : globalPlayers}
        onSavePlayers={handleSavePlayers}
        canEdit={!room || isHost}
      />
    </>
  );
}
