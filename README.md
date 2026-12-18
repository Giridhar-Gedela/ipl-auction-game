# IPL Auction Madness

A full-stack, real-time multiplayer IPL Mega Cricket Auction game featuring server-authoritative bidding, 4 intelligent AI bot personalities, live Web Audio sound effects, and an uncensored Telugu mass comedy commentary system starring **Munna Bhai** and **Punju** — built to run at **₹0 cost** with zero paid APIs.

---

## Core Features

- **10 Franchises & ₹120 Crore Mega Purse**: All financial values stored as integer lakhs to prevent floating-point errors.
- **Server-Authoritative Rules & Restrictions**:
  - Max **1** player bought at ₹25 Cr+ (configurable by Host)
  - Max **3** players bought at ₹15 Cr+ (configurable by Host)
  - Max **2** two-star players per team (configurable by Host)
  - Insufficient purse & self-outbid protection with clear rejection reasons
- **Two Game Modes**:
  - **Single-Player vs Bots**: Pick 1–9 bots, Easy/Medium/Hard difficulty, or randomise bot personalities.
  - **Online Multiplayer**: Private/public 6-character room codes, shareable invite links (`/?room=CODE`), mixed human + bot seats, and real-time WebSocket sync.
- **4 Bot Personalities**:
  - **Taklu Uncle** (Aggressive Spoiler)
  - **Panic Buyer** (Last-2-Second Sniper)
  - **Budget Miser** (₹20L–₹50L Bargain Hunter)
  - **Fanboy** (Obsessed Supporter up to ₹25 Cr)
- **Munna Bhai & Punju Commentary Engine**:
  - 180+ original dialogue variations across 20 auction events
  - 3 Intensity Levels: **Family Mode**, **Street Mode**, **Full Masala Adult Mode**
  - 4 Language Mixes: **Telugu Slang (English Script)**, **Telugu + Hindi**, **Hindi**, **Indian English**
  - Independent volumes for Commentary, Meme SFX, and Auction Gavel + Optional Browser Speech Synthesis + Reduced Motion mode.
- **Player Database & CSV Import/Export**:
  - 55 fictional sample players included out of the box
  - Downloadable CSV template (`/sample_players_template.csv`), CSV Import, CSV Export, search, and filters.

---

## Local Setup (Windows, macOS, Linux)

### Prerequisites
1. Install **Node.js 20+** (includes `npm`) from [nodejs.org](https://nodejs.org/).
2. Verify installation in Command Prompt / PowerShell / Terminal:
   ```bash
   node -v
   npm -v
   ```

### Installation & Running Locally
```bash
# 1. Install dependencies
npm install

# 2. (Optional) Copy environment template
cp .env.example .env

# 3. Start full-stack dev server (Express + WebSockets + Vite on port 3000)
npm run dev
```
Open `http://localhost:3000` in your browser!

### Running Unit Tests
```bash
npx --yes tsx --test src/game/rules.test.ts
```

---

## Database & Auth Setup (Supabase PostgreSQL Ready)

Supabase schemas and Row Level Security (RLS) policies live in:

- `supabase/migrations/001_initial_schema.sql` (normalized relational blueprint)
- `supabase/migrations/002_app_sync.sql` (active Express + Vite sync tables for Auth profiles, rooms, custom player pools, purchases, and final leaderboards)

By default, the Node.js server uses an atomic file-backed store (`data/db.json`) so beginners can run the full multiplayer game immediately with **zero external configuration**. To enable Supabase Email Auth and cloud persistence:
1. Run `supabase/migrations/002_app_sync.sql` in your Supabase SQL Editor.
2. Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and your private server-only `SUPABASE_SERVICE_ROLE_KEY` in `.env` (or hosting Secrets).

---

## Free-Tier Deployment Guide

Because **IPL Auction Madness** runs a stateful real-time WebSocket server (`ws`) and server-side bot loop on Node.js, deploy it to a **free Node.js host that supports WebSockets**:

1. **Render.com (Free Web Service)** or **Railway / Fly.io**:
   - Push this repository to GitHub:
     ```bash
     git init
     git add .
     git commit -m "Initial commit: IPL Auction Madness"
     git branch -M main
     git remote add origin https://github.com/<your-username>/ipl-auction-madness.git
     git push -u origin main
     ```
   - Connect your GitHub repo on Render -> New Web Service:
     - **Build Command**: `npm install && npm run build`
     - **Start Command**: `npm run start`
     - **Environment Variables**: `NODE_ENV=production`, `SESSION_SECRET=<random-32-char-string>`
2. **Note on Serverless Hosts (Vercel)**:
   - Vercel Serverless Functions do not maintain long-lived WebSocket connections or background bot timers. For full multiplayer + server-side bots at ₹0, host the Node server on Render/Fly.io (free tier).
