import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AuctionRoom,
  AuthUser,
  FinalAuctionReport,
  Player,
  PurchaseRecord,
} from '../shared/types';

const supabaseUrl =
  process.env.SUPABASE_URL?.trim() ||
  process.env.VITE_SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  '';

const supabasePublishableKey =
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  '';

const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

// Auth verification client (uses public publishable key to verify incoming user JWTs)
const supabaseAuthClient: SupabaseClient | null =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

// Admin database sync client (uses private server-only service role key)
const supabaseAdminClient: SupabaseClient | null =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export const supabaseServerStatus = {
  authConfigured: Boolean(supabaseAuthClient),
  dbSyncConfigured: Boolean(supabaseAdminClient),
};

// Short-lived in-memory verification cache so WebSocket/bidding loops avoid redundant auth roundtrips
const verifiedJwtCache = new Map<string, { user: AuthUser; expiresAt: number }>();

export async function verifySupabaseAccessToken(token: string | null | undefined): Promise<AuthUser | null> {
  if (!token || !supabaseAuthClient) return null;

  const cached = verifiedJwtCache.get(token);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const { data, error } = await supabaseAuthClient.auth.getUser(token);
    if (error || !data.user) {
      verifiedJwtCache.delete(token);
      return null;
    }

    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const rawName =
      typeof meta.username === 'string' && meta.username.trim()
        ? meta.username.trim()
        : data.user.email?.split('@')[0] || 'FranchiseOwner';

    const user: AuthUser = {
      id: data.user.id,
      username: rawName.slice(0, 32),
      email: data.user.email ?? undefined,
      isGuest: false,
    };

    verifiedJwtCache.set(token, {
      user,
      expiresAt: Date.now() + 60_000,
    });
    if (verifiedJwtCache.size > 500) {
      const oldestKey = verifiedJwtCache.keys().next().value;
      if (oldestKey) verifiedJwtCache.delete(oldestKey);
    }

    // Best-effort profile sync when service key is configured
    if (supabaseAdminClient) {
      supabaseAdminClient
        .from('ipl_profiles')
        .upsert(
          {
            id: user.id,
            username: user.username,
            email: user.email ?? null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' },
        )
        .then(() => {}, () => {});
    }

    return user;
  } catch {
    return null;
  }
}

export async function loadSupabaseInitialState(): Promise<{
  rooms: AuctionRoom[];
  customPlayerPool: Player[] | null;
}> {
  if (!supabaseAdminClient) {
    return { rooms: [], customPlayerPool: null };
  }

  let rooms: AuctionRoom[] = [];
  let customPlayerPool: Player[] | null = null;

  try {
    const { data: roomRows, error: roomErr } = await supabaseAdminClient
      .from('ipl_rooms')
      .select('room_data')
      .order('updated_at', { ascending: false })
      .limit(40);

    if (!roomErr && Array.isArray(roomRows)) {
      rooms = roomRows
        .map((r) => (r as { room_data?: AuctionRoom }).room_data)
        .filter((r): r is AuctionRoom => Boolean(r && r.code && Array.isArray(r.teams)));
    }
  } catch {
    // Gracefully fall back to local store if SQL tables haven't been created yet
  }

  try {
    const { data: poolRow, error: poolErr } = await supabaseAdminClient
      .from('ipl_player_pool')
      .select('players')
      .eq('id', 'default')
      .maybeSingle();

    if (!poolErr && poolRow && Array.isArray((poolRow as { players?: Player[] }).players)) {
      const loaded = (poolRow as { players: Player[] }).players;
      if (loaded.length > 0) {
        customPlayerPool = loaded;
      }
    }
  } catch {
    // Gracefully fall back to default/local player pool
  }

  return { rooms, customPlayerPool };
}

export async function syncPlayerPoolToSupabase(players: Player[], updatedBy?: string): Promise<void> {
  if (!supabaseAdminClient) return;
  try {
    await supabaseAdminClient.from('ipl_player_pool').upsert(
      {
        id: 'default',
        players,
        updated_by: updatedBy ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
  } catch {
    // Keep server loop resilient if Supabase isn't initialized yet
  }
}

export async function syncRoomToSupabase(room: AuctionRoom): Promise<void> {
  if (!supabaseAdminClient) return;
  try {
    await supabaseAdminClient.from('ipl_rooms').upsert(
      {
        code: room.code,
        room_id: room.id,
        name: room.name,
        mode: room.mode,
        privacy: room.privacy,
        status: room.auctionState.status,
        host_user_id: room.hostUserId,
        host_username: room.hostUsername,
        room_data: room,
        updated_at: new Date(room.updatedAt || Date.now()).toISOString(),
      },
      { onConflict: 'code' },
    );
  } catch {
    // Non-blocking cloud sync
  }
}

export async function syncPurchaseToSupabase(roomCode: string, purchase: PurchaseRecord): Promise<void> {
  if (!supabaseAdminClient) return;
  try {
    await supabaseAdminClient.from('ipl_purchases').upsert(
      {
        id: purchase.id,
        room_code: roomCode,
        player_id: purchase.playerId,
        player_name: purchase.player.name,
        team_code: purchase.teamCode,
        team_name: purchase.teamName,
        price_lakhs: Math.round(purchase.priceLakhs),
        is_bot: Boolean(purchase.isBot),
        purchased_at: new Date(purchase.purchasedAt || Date.now()).toISOString(),
      },
      { onConflict: 'id' },
    );
  } catch {
    // Non-blocking cloud sync
  }
}

export async function syncAuctionResultToSupabase(
  room: AuctionRoom,
  report: FinalAuctionReport,
): Promise<void> {
  if (!supabaseAdminClient) return;
  try {
    const winner = report.leaderboard[0];
    await supabaseAdminClient.from('ipl_auction_results').upsert(
      {
        room_code: room.code,
        room_name: room.name,
        winner_team_code: winner?.teamCode ?? null,
        winner_team_name: winner?.teamName ?? null,
        total_players_sold: room.purchases.length,
        report_data: report,
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'room_code' },
    );
  } catch {
    // Non-blocking cloud sync
  }
}
