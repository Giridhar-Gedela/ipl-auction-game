# AuctionHall (IPL Auction Madness)

A full-stack, real-time multiplayer IPL cricket auction game featuring server-authoritative WebSocket bidding, realistic AI franchise tables, Web Audio sound effects, post-auction trading, and season simulation — designed to run smoothly on mobile phones and wide desktop monitors.

> **Live Preview / Screenshots:** _Add your deployed URL and desktop/mobile screenshots here (e.g., `./docs/screenshot-stage.png`, `./docs/screenshot-stats.png`)._

---

## Core Features

- **10-Team Mega Auction & Formats**:
  - **Mega Auction**: Up to 25 players (max 8 overseas, 17 Indian), 4 RTM cards, ₹120 Cr purse.
  - **16-Player Squad**: 16 players (max 5 overseas, 11 Indian), 2 RTM cards, ₹100 Cr purse.
  - **Playing XI**: 12 players (max 4 overseas), 2 RTM cards, ₹90 Cr purse.
  - **Quick Format**: Compact auction with a ₹60 Cr purse.
  - **Draft / Order Pick Mode**: Turn-based sequential picking for Playing XI and 16-player squads (no bidding or RTMs).
- **Server-Authoritative Purse, Squad & Stepped Bidding Rules**:
  - Starting purses are locked to the selected game format (all currency stored as integer lakhs to prevent floating-point errors).
  - Automatic stepped bid increments: **₹5L** under ₹1 Cr, **₹10L** (₹1–2 Cr), **₹20L** (₹2–5 Cr), **₹25L** (₹5–10 Cr), and **₹50L** above ₹10 Cr.
  - Former-team **Right to Match (RTM)** cards locked authentically to each player's previous franchise (human and bot eligible).
  - Insufficient purse, overseas slot cap, squad cap, and self-outbid validation.
  - Flexible countdown timers with automatic **Going Once / Going Twice** transitions and reduced inter-bid & lot-transition delays in multiplayer rooms with multiple human players.
- **Real-World-Style Auction Sets & Non-Repeating Order**:
  - All 300 players organized into IPL auction sets: **Marquee Set 1**, **Marquee Set 2**, **Set 1** (₹1.00–1.50 Cr), **Set 2** (₹75 L), **Set 3** (₹50 L), **Set 4** (₹30–40 L), **WK1**, **FA1**, **SP1**, and **UBA1**.
  - Browse sets A–Z inside the **Auction Stats** modal (`Upcoming`, `Sold`, `Unsold`, `Leaderboard`) via the top-header icon — never leaking the live draw order.
  - Fresh randomized sequence inside every set on each new game, with hash tracking so runs don't repeat.
- **Host Controls & Room Modes**:
  - **Solo Arena** (1 human vs 9 AI franchises) or **Online Multiplayer** with 6-character invite codes, public/private rooms, shareable `?room=CODE` links, and seamless bot takeover if a player disconnects.
  - **Host-only pre-game toggle** to show or hide player career stats during live bidding (locked once the auction begins).
- **Live Workbench, Chat & Squad Balance**:
  - **Feed** tab cleanly split into **Updates** (live bids, SOLD cards, and franchise exits in one stream) and **Chat** (text, emojis, GIF/image uploads, and HTTPS media links).
  - **Squad** tab with signed players and open tactical slots.
  - **Teams** tab with live purse/squad/overseas telemetry and click-to-inspect squad drawer.
  - **Balance** tab with player head-and-jersey slot cards for all 7 tactical roles across every franchise.
  - Responsive layout supporting narrow mobile screens (compact top bar, overflow menu, single sticky bottom bid bar) up to wide desktop monitors.

---

## AI Bot Personalities & Experience

- **4 Rule-Based AI Franchise Archetypes** _(hidden from players during live play so tables feel authentic)_:
  - **Price Inflator** — raises pressure on contested lots before bowing out above market guardrails.
  - **Panic Buyer** — enters late when a key role is still unfilled.
  - **Budget Miser** — hunts high-value bargains while protecting purse reserves.
  - **Superfan** — chases marquee favorites and former-team stars up to realistic caps.
- **Guardrailed Valuation Engine**: Bots evaluate each player's role scarcity, squad needs, remaining purse reserve (keeping funds to complete the squad), rival bidding pressure, and RTM threats — outputting exit tags (`Capped out`, `Low purse`, `OS full`, etc.) in the live Updates stream.
- **Atmospheric Audio & Visuals**:
  - Zero-cost **Web Audio API** sound engine (gavel taps, bid ticks, SOLD/UNSOLD cues, milestone fanfare) with mute and volume controls.
  - Animated flat-vector gavel integrated cleanly into the live stage bid bar.
  - Post-sale **SOLD** celebration / meme cards and team banter energy.
  - Minimalist dark stadium UI with crisp typography, country flags, bat/ball role icons, and background-free overseas flight indicators.

---

## Post-Auction Features

- **Timed Post-Auction Trade Window**: After the auction and before the season starts, franchises can negotiate trades with up to **2 different partner teams**, swapping 1-for-1 or 1-for-2 players plus optional remaining purse cash (configurable 2 / 5 / 10 minute timers).
- **Fan Pulse & Fantasy Points**:
  - **Fan Pulse** displayed cleanly on a **0–10** scale.
  - **Fantasy Points** normalized out of **100** across the player stage, database, squad inspector, and results dashboard.
- **Season Simulation & Awards**:
  - Simulates a 10-team league schedule with a full **IPL Points Table**, **Season Winner**, and **Runner-Up**.
  - Season Awards: **Biggest Steal**, **Worst Overpay**, **Highest Fantasy Point Squad**, and **Hottest Fan Pulse Squad**.

---

## Data & Assets

- **2016–2026 Player Auction Dataset**:
  - 300 IPL players mapped from historical CSV data into `src/data/playersData.ts` / `src/data/players.json`, with safe `null` defaults for missing numeric history fields, role/position metadata, pricing guardrails, scarcity indices, and authentic former-team RTM mappings (`src/data/formerTeams.ts`).
  - Built-in **Player Database** modal with search, filtering, and CSV import/export using `/public/sample_players_template.csv`.
- **Player Portraits & Logos**:
  - Local `.webp` player portraits served from `public/players/` with instant SVG silhouette & initials fallbacks when an image is unavailable.
  - Centralized local `.webp` team crests under `public/team-logos/`.
  - Image processing script available via `npm run images:process` (`scripts/processPlayerImages.mjs`).

---

## Setup & Run Instructions

### Prerequisites
- **Node.js 20+** (includes `npm`)

### Quick Start
```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure environment variables
cp .env.example .env

# 3. Run the full-stack dev server (Express + WebSockets + Vite on port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available `package.json` Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the development server (`tsx server.ts`) with Express, WebSockets, and Vite middleware on port 3000. |
| `npm run build` | Builds the production frontend bundle (`vite build`). |
| `npm run start` | Runs the production server (`NODE_ENV=production tsx server.ts`). |
| `npm run preview` | Previews the built Vite client bundle (`vite preview`). |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`). |
| `npm run clean` | Removes `dist` and `server.js`. |
| `npm run images:process` | Processes raw player images into optimized `.webp` portraits (`node scripts/processPlayerImages.mjs`). |

### Running Tests
```bash
npx --yes tsx --test src/game/rules.test.ts
```

---

## Persistence & Deployment

- **Zero-Config Local Store**: Runs out of the box with an atomic file-backed store (`data/db.json`) — no external database required to play locally.
- **Optional Supabase Support**: SQL migrations live in `supabase/migrations/` (`001_initial_schema.sql`, `002_app_sync.sql`) for optional email auth and cloud sync.
- **Hosting**: Because multiplayer rooms and AI timers run on a persistent Node.js WebSocket server (`ws`), deploy to a Node.js host with WebSocket support (e.g., Render, Railway, or Fly.io) using build command `npm install && npm run build` and start command `npm run start`.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.

---

## Author

Created and maintained by **[Giridhar Gedela](https://github.com/Giridhar-Gedela)**.
