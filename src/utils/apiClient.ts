import type {
  AuctionRoom,
  AuctionSettings,
  AuthUser,
  BotDifficulty,
  BotPersonality,
  LocalAudioPreferences,
  Player,
  RoomMode,
  RoomPrivacy,
  TeamLineup,
} from '../../shared/types';

// Keep auth token strictly in JS memory (never localStorage) for session hygiene
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

const AUDIO_PREFS_KEY = 'ipl_auction_audio_prefs_v2';
const LEGACY_AUDIO_PREFS_KEY = 'ipl_auction_audio_prefs_v1';

export const DEFAULT_AUDIO_PREFS: LocalAudioPreferences = {
  muteAll: false,
  showCommentary: true,
  commentaryVolume: 0.85,
  sfxVolume: 0.8,
  auctionVolume: 0.85,
  speechSynthesisEnabled: true,
  reducedMotion: false,
  selectedVoiceBot: 'kaushik',
};

export function loadAudioPrefs(): LocalAudioPreferences {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      return { ...DEFAULT_AUDIO_PREFS, ...JSON.parse(raw) };
    }
    const legacy = localStorage.getItem(LEGACY_AUDIO_PREFS_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<LocalAudioPreferences>;
      return {
        ...DEFAULT_AUDIO_PREFS,
        ...parsed,
        // Upgrade users who had the previous default false so commentary voice works immediately
        speechSynthesisEnabled: true,
        selectedVoiceBot: parsed.selectedVoiceBot ?? DEFAULT_AUDIO_PREFS.selectedVoiceBot,
      };
    }
    return { ...DEFAULT_AUDIO_PREFS };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

const LAST_SEQUENCE_HASH_KEY = 'ipl_auction_last_seq_hash_v1';

export function loadLastSequenceHash(): string | undefined {
  try {
    const val = localStorage.getItem(LAST_SEQUENCE_HASH_KEY);
    return val || undefined;
  } catch {
    return undefined;
  }
}

export function saveLastSequenceHash(hash: string | undefined) {
  if (!hash) return;
  try {
    localStorage.setItem(LAST_SEQUENCE_HASH_KEY, hash);
  } catch {
    // Ignore storage quota errors
  }
}

export function saveAudioPrefs(prefs: LocalAudioPreferences) {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  guestLogin: (username: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),
  register: (username: string, password: string, email?: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, email }),
    }),
  login: (username: string, password: string) =>
    apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getPlayers: () => apiFetch<{ players: Player[] }>('/api/players'),
  savePlayers: (players: Player[]) =>
    apiFetch<{ players: Player[] }>('/api/players', {
      method: 'PUT',
      body: JSON.stringify({ players }),
    }),
  getPublicRooms: () =>
    apiFetch<{
      rooms: {
        code: string;
        name: string;
        hostUsername: string;
        status: string;
        humanCount: number;
        botCount: number;
      }[];
    }>('/api/rooms/public'),
  createRoom: (payload: {
    name: string;
    mode: RoomMode;
    privacy: RoomPrivacy;
    botCount?: number;
    botDifficulty?: BotDifficulty;
    randomBotPersonalities?: boolean;
    settings?: Partial<AuctionSettings>;
    players?: Player[];
    previousSequenceHash?: string;
  }) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRoom: (code: string) => apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}`),
  joinRoom: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/join`, {
      method: 'POST',
    }),
  selectTeam: (code: string, teamId: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/select-team`, {
      method: 'POST',
      body: JSON.stringify({ teamId }),
    }),
  configureTeam: (
    code: string,
    payload: {
      teamId: string;
      ownerType: 'bot' | 'empty';
      personality?: BotPersonality;
      difficulty?: BotDifficulty;
    },
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/configure-team`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSettings: (code: string, settings: Partial<AuctionSettings>) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
  updateRoomPlayers: (code: string, players: Player[]) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/players`, {
      method: 'PUT',
      body: JSON.stringify({ players }),
    }),
  startAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/start`, {
      method: 'POST',
    }),
  pauseAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/pause`, {
      method: 'POST',
    }),
  resumeAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/resume`, {
      method: 'POST',
    }),
  restartAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/restart`, {
      method: 'POST',
    }),
  skipPlayer: (code: string, markUnsold: boolean) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/skip`, {
      method: 'POST',
      body: JSON.stringify({ markUnsold }),
    }),
  finishAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/finish`, {
      method: 'POST',
    }),
  passPlayer: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/pass`, {
      method: 'POST',
    }),
  fastForward: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/fast-forward`, {
      method: 'POST',
    }),
  updateTargets: (
    code: string,
    payload: { togglePlayerId?: string; autoBidCapLakhs?: number | null },
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/targets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLineup: (code: string, lineup: Partial<TeamLineup>) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/lineup`, {
      method: 'POST',
      body: JSON.stringify({ lineup }),
    }),
  placeBid: (code: string, teamId: string, amountLakhs: number) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/bid`, {
      method: 'POST',
      body: JSON.stringify({ teamId, amountLakhs }),
    }),
  useRtm: (code: string, useRtm: boolean) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/rtm`, {
      method: 'POST',
      body: JSON.stringify({ useRtm }),
    }),
  makeDraftPick: (code: string, teamId: string, playerId: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/draft/pick`, {
      method: 'POST',
      body: JSON.stringify({ teamId, playerId }),
    }),
  proposeTrade: (
    code: string,
    payload: {
      toTeamId: string;
      offerPlayerId?: string;
      requestPlayerId?: string;
      offerPlayerIds?: string[];
      requestPlayerIds?: string[];
      offerCashLakhs?: number;
      requestCashLakhs?: number;
    },
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trades`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondToTrade: (
    code: string,
    tradeId: string,
    action: 'accept' | 'reject' | 'cancel',
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(
      `/api/rooms/${code}/trades/${tradeId}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      },
    ),
  openTradeWindow: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trade/open`, {
      method: 'POST',
    }),
  closeTradeWindow: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trade/close`, {
      method: 'POST',
    }),
  sendChatMessage: (
    code: string,
    payload: { text?: string; mediaType?: 'gif' | 'image'; mediaUrl?: string },
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/chat`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
