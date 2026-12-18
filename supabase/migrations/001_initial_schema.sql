-- IPL Auction Madness — Supabase / PostgreSQL Relational Schema
-- Stores all financial amounts as INTEGER LAKHS to prevent floating-point errors.
-- Includes Row Level Security (RLS) and indexes for real-time multiplayer reliability.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT,
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. ROOMS
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(12) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('solo', 'multiplayer')),
  privacy TEXT NOT NULL DEFAULT 'private' CHECK (privacy IN ('private', 'public')),
  host_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'live', 'paused', 'finished')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);

-- 3. AUCTION SETTINGS
CREATE TABLE IF NOT EXISTS auction_settings (
  room_id UUID PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
  starting_purse_lakhs INTEGER NOT NULL DEFAULT 12000 CHECK (starting_purse_lakhs > 0),
  timer_seconds INTEGER NOT NULL DEFAULT 15 CHECK (timer_seconds IN (5, 10, 15, 30)),
  default_increment_lakhs INTEGER NOT NULL DEFAULT 50 CHECK (default_increment_lakhs >= 20),
  max_players_25cr_plus INTEGER NOT NULL DEFAULT 1,
  max_players_15cr_plus INTEGER NOT NULL DEFAULT 3,
  max_two_star_players INTEGER NOT NULL DEFAULT 2,
  max_squad_size INTEGER NOT NULL DEFAULT 25,
  bot_thinking_delay_ms INTEGER NOT NULL DEFAULT 1100,
  commentary_character TEXT NOT NULL DEFAULT 'both' CHECK (commentary_character IN ('both', 'munna', 'punju', 'off')),
  commentary_language TEXT NOT NULL DEFAULT 'telugu',
  commentary_intensity TEXT NOT NULL DEFAULT 'masala' CHECK (commentary_intensity IN ('family', 'street', 'masala')),
  sound_effects_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  host_commentary_volume NUMERIC(3,2) NOT NULL DEFAULT 0.85
);

-- 4. TEAMS
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  code VARCHAR(8) NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  primary_color VARCHAR(16) NOT NULL,
  accent_color VARCHAR(16) NOT NULL,
  purse_lakhs INTEGER NOT NULL CHECK (purse_lakhs >= 0),
  starting_purse_lakhs INTEGER NOT NULL CHECK (starting_purse_lakhs > 0),
  owner_type TEXT NOT NULL DEFAULT 'empty' CHECK (owner_type IN ('human', 'bot', 'empty')),
  owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  owner_name TEXT NOT NULL DEFAULT 'Open Franchise',
  passed_current_player BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (room_id, code)
);
CREATE INDEX IF NOT EXISTS idx_teams_room ON teams(room_id);

-- 5. BOT PROFILES
CREATE TABLE IF NOT EXISTS bot_profiles (
  team_id UUID PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  personality TEXT NOT NULL CHECK (personality IN ('taklu_uncle', 'panic_buyer', 'budget_miser', 'fanboy')),
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  thinking_delay_ms INTEGER NOT NULL DEFAULT 1100,
  favorite_nationality TEXT,
  favorite_role TEXT
);

-- 6. ROOM MEMBERS
CREATE TABLE IF NOT EXISTS room_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  connected BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_room_members_room ON room_members(room_id);

-- 7. PLAYERS
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  age INTEGER NOT NULL CHECK (age BETWEEN 15 AND 55),
  role TEXT NOT NULL CHECK (role IN ('Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper')),
  batting_style TEXT NOT NULL,
  bowling_style TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Elite', 'Premium', 'Base')),
  star_rating INTEGER NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
  base_price_lakhs INTEGER NOT NULL CHECK (base_price_lakhs >= 20),
  batting_rating INTEGER NOT NULL CHECK (batting_rating BETWEEN 1 AND 99),
  bowling_rating INTEGER NOT NULL CHECK (bowling_rating BETWEEN 1 AND 99),
  overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 99),
  image_url TEXT,
  is_sample BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_players_room ON players(room_id);

-- 8. AUCTION STATE
CREATE TABLE IF NOT EXISTS auction_state (
  room_id UUID PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
  phase TEXT NOT NULL DEFAULT 'bidding' CHECK (phase IN ('bidding', 'going_once', 'going_twice', 'sold', 'unsold')),
  current_player_index INTEGER NOT NULL DEFAULT 0,
  current_player_id UUID REFERENCES players(id) ON DELETE SET NULL,
  current_bid_lakhs INTEGER NOT NULL DEFAULT 0,
  highest_bidder_team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  bid_count_on_current INTEGER NOT NULL DEFAULT 0,
  phase_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remaining_ms_when_paused INTEGER,
  sequence_id INTEGER NOT NULL DEFAULT 1
);

-- 9. BIDS
CREATE TABLE IF NOT EXISTS bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  bidder_name TEXT NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  amount_lakhs INTEGER NOT NULL CHECK (amount_lakhs > 0),
  previous_amount_lakhs INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bids_room_player ON bids(room_id, player_id, created_at DESC);

-- 10. PURCHASES
CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  price_lakhs INTEGER NOT NULL CHECK (price_lakhs > 0),
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, player_id)
);
CREATE INDEX IF NOT EXISTS idx_purchases_room ON purchases(room_id);

-- 11. COMMENTARY HISTORY
CREATE TABLE IF NOT EXISTS commentary_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL CHECK (speaker IN ('munna', 'punju')),
  message TEXT NOT NULL,
  event_type TEXT NOT NULL,
  intensity TEXT NOT NULL CHECK (intensity IN ('family', 'street', 'masala')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_commentary_room_created ON commentary_history(room_id, created_at DESC);

-- ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE auction_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE auction_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE bids ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE commentary_history ENABLE ROW LEVEL SECURITY;

-- RLS POLICIES (Room members can read room data; mutations performed by trusted server-side logic)
CREATE POLICY "Users view own profile" ON users
  FOR SELECT USING (auth.uid() = auth_uid);

CREATE POLICY "Members view rooms" ON rooms
  FOR SELECT USING (
    privacy = 'public'
    OR EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = rooms.id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Members view room teams" ON teams
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = teams.room_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Members view auction state" ON auction_state
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = auction_state.room_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Members view bids" ON bids
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = bids.room_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Members view purchases" ON purchases
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = purchases.room_id AND u.auth_uid = auth.uid())
  );

CREATE POLICY "Members view commentary" ON commentary_history
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = commentary_history.room_id AND u.auth_uid = auth.uid())
  );
