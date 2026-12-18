-- IPL Auction Madness — Supabase Cloud Sync & Auth Profile Schema
-- Run this script in your Supabase Dashboard -> SQL Editor -> New Query.
-- Keeps all monetary values as INTEGER LAKHS and enables Row Level Security (RLS).

-- 1. OWNER PROFILES (linked to Supabase Auth users)
CREATE TABLE IF NOT EXISTS ipl_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  email TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. GLOBAL CUSTOM PLAYER POOL
CREATE TABLE IF NOT EXISTS ipl_player_pool (
  id TEXT PRIMARY KEY DEFAULT 'default',
  players JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. AUCTION ROOMS (full room state, 10 franchises, settings, bids, commentary)
CREATE TABLE IF NOT EXISTS ipl_rooms (
  code TEXT PRIMARY KEY,
  room_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('solo', 'multiplayer')),
  privacy TEXT NOT NULL DEFAULT 'private' CHECK (privacy IN ('private', 'public')),
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'live', 'paused', 'finished')),
  host_user_id TEXT NOT NULL,
  host_username TEXT NOT NULL,
  room_data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ipl_rooms_privacy_status ON ipl_rooms(privacy, status, updated_at DESC);

-- 4. SOLD PLAYER PURCHASES (integer lakhs audit trail)
CREATE TABLE IF NOT EXISTS ipl_purchases (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES ipl_rooms(code) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  team_code TEXT NOT NULL,
  team_name TEXT NOT NULL,
  price_lakhs INTEGER NOT NULL CHECK (price_lakhs > 0),
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ipl_purchases_room ON ipl_purchases(room_code, purchased_at DESC);

-- 5. COMPLETED AUCTION RESULTS & LEADERBOARDS
CREATE TABLE IF NOT EXISTS ipl_auction_results (
  room_code TEXT PRIMARY KEY REFERENCES ipl_rooms(code) ON DELETE CASCADE,
  room_name TEXT NOT NULL,
  winner_team_code TEXT,
  winner_team_name TEXT,
  total_players_sold INTEGER NOT NULL DEFAULT 0,
  report_data JSONB NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE ipl_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE ipl_player_pool ENABLE ROW LEVEL SECURITY;
ALTER TABLE ipl_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE ipl_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE ipl_auction_results ENABLE ROW LEVEL SECURITY;

-- POLICIES
-- Signed-in users can read & update their own profile; server service_role writes all authoritative game state
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ipl_profiles' AND policyname = 'Users read own profile'
  ) THEN
    CREATE POLICY "Users read own profile" ON ipl_profiles
      FOR SELECT USING (auth.uid() = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ipl_profiles' AND policyname = 'Users update own profile'
  ) THEN
    CREATE POLICY "Users update own profile" ON ipl_profiles
      FOR UPDATE USING (auth.uid() = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'ipl_rooms' AND policyname = 'Public rooms visible'
  ) THEN
    CREATE POLICY "Public rooms visible" ON ipl_rooms
      FOR SELECT USING (privacy = 'public');
  END IF;
END $$;
