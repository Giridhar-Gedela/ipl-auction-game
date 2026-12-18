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
  TeamMatchPlan,
} from '../../shared/types';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

const AUDIO_PREFS_KEY = 'ipl_auction_audio_prefs_v1';

export const DEFAULT_AUDIO_PREFS: LocalAudioPreferences = {
  muteAll: false,
  showCommentary: true,
  commentaryVolume: 0.85,
  sfxVolume: 0.8,
  auctionVolume: 0.85,
  speechSynthesisEnabled: false,
  reducedMotion: false,
};

export function loadAudioPrefs(): LocalAudioPreferences {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    return { ...DEFAULT_AUDIO_PREFS, ...JSON.parse(raw) };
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
    selectedTeamId?: string;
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
  importRoom: (room: AuctionRoom) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>('/api/rooms/import', {
      method: 'POST',
      body: JSON.stringify({ room }),
    }),
  getRoom: (code: string) => apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}`),
  joinRoom: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/join`, {
      method: 'POST',
    }),
  sendChat: (code: string, text: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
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
  setBotDifficulty: (code: string, difficulty: BotDifficulty) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/bot-difficulty`, {
      method: 'POST',
      body: JSON.stringify({ difficulty }),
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
  makeDraftPick: (code: string, playerId: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/draft-pick`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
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
  fastForward: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/fast-forward`, {
      method: 'POST',
    }),
  finishAuction: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/finish`, {
      method: 'POST',
    }),
  passPlayer: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/pass`, {
      method: 'POST',
    }),
  setAutoBid: (code: string, teamId: string, playerId: string, maxLakhs: number) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/auto-bid`, {
      method: 'POST',
      body: JSON.stringify({ teamId, playerId, maxLakhs }),
    }),
  toggleTargetPlayer: (code: string, playerId: string) =>
    apiFetch<{ room: AuctionRoom; targets: string[]; serverNow: number }>(`/api/rooms/${code}/targets`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),
  placeBid: (code: string, teamId: string, amountLakhs: number) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/bid`, {
      method: 'POST',
      body: JSON.stringify({ teamId, amountLakhs }),
    }),
  respondRtm: (
    code: string,
    action: 'match' | 'decline' | 'counter',
    counterBidLakhs?: number,
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/rtm`, {
      method: 'POST',
      body: JSON.stringify({ action, counterBidLakhs }),
    }),
  startRecall: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/recall/start`, {
      method: 'POST',
    }),
  nominateRecall: (code: string, playerId: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/recall/nominate`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),
  startTradeWindow: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trade/start`, {
      method: 'POST',
    }),
  proposeTrade: (
    code: string,
    payload: {
      fromTeamId: string;
      toTeamId: string;
      offerPlayerIds: string[];
      requestPlayerIds: string[];
      offerCashLakhs: number;
      requestCashLakhs: number;
    },
  ) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trade/propose`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  respondTrade: (code: string, tradeId: string, accept: boolean) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/trade/respond`, {
      method: 'POST',
      body: JSON.stringify({ tradeId, accept }),
    }),
  startSeason: (code: string) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/season/start`, {
      method: 'POST',
    }),
  updateMatchPlan: (code: string, teamId: string, plan: TeamMatchPlan) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/season/plan`, {
      method: 'POST',
      body: JSON.stringify({ teamId, plan }),
    }),
  simulateSeasonStep: (code: string, autoRest = false) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/season/simulate`, {
      method: 'POST',
      body: JSON.stringify({ autoRest }),
    }),
  startNextSeason: (code: string, retainedPlayerIds: string[]) =>
    apiFetch<{ room: AuctionRoom; serverNow: number }>(`/api/rooms/${code}/season/next`, {
      method: 'POST',
      body: JSON.stringify({ retainedPlayerIds }),
    }),
};
