# CAPITALLOOP — Multiplayer Strategy Board Game

**© 2026 Vaibhav Kumar Sharma. All rights reserved.**

A fast, server-authoritative multiplayer Monopoly-style browser game built with **React, TypeScript, Vite, Node.js, Express, and Socket.IO**. Optimized for mobile portrait phones, tablets, and desktop browsers.

---

## Playable Boards & Key Features

1. **Three Unique Playable Boards (Modular Single Engine)**
   - **Global World Edition**: 22 iconic cities across 8 countries (Brazil → USA) with SVG flags, 4 international airports, and 2 utilities.
   - **Corporate Empire Edition**: 22 global industries across Retail, Manufacturing, Telecom, Media, Automobiles, Energy, Banking, and Big Tech.
   - **Wealth & Luxury Empire**: 22 prestige assets across Estate Vineyards, Luxury Shopping, Alpine Retreats, Stadiums, Grand Hotels, Cruises, Resorts, and Private Islands.
2. **Three Game Modes**
   - **Private Rooms with Friends**: Unique 5-character invite codes, `/join/:code` links, host lock/kick controls, chat, and SHA-256 session reconnection.
   - **Quick Match with Pre-Game Setup**: Matches online players across any of the 3 boards and opens a 45-second settings confirmation & ready popup before starting.
   - **AI Bots (`Easy`, `Medium`, `Hard`, `Expert`)**: Mix bots and humans with identical server-enforced rules and fair cryptographic dice (`crypto.randomInt`).
3. **Universal Emoji Player Tokens**
   - Every player picks **any emoji** as their board token — searchable, categorized picker plus free direct emoji input.
   - Chosen **player color** renders as a vibrant colored ring + aura around the emoji token; emoji and color sync live to all clients.
4. **Optional Player Accounts (Zero-Friction Guests)**
   - Play everything as a guest — or sign up free (email + password) for XP levels, persistent stats, match history and leaderboard rank. Login is never required to play.
   - Custom profile picture upload with automatic client-side compression (square 256×256 WebP/JPEG) and strict server-side validation.
5. **Live Server-Validated Leaderboard**
   - Wins, XP and levels are written **only by the game server** the moment a match officially concludes — clients can never report their own results.
   - Sort by Top Wins, Highest Level or Win Rate; your own rank is highlighted.
6. **Polished Gameplay & UI/UX**
   - Mobile-portrait-first layouts, 44px+ tap targets, glassmorphism board, progressive houses & hotels, auto-scrolling activity log, dark/light themes.
   - Server-synchronized turn timers with extra-time grants, Vacation pot, auctions, trading (even while in debt), mortgages, bankruptcy and instant reconnection.

---

## Local Development, Typecheck, Tests & Build

```bash
npm install
npm run typecheck
npm test
npm run build
npm start          # serves the built client + API on http://localhost:4000
```

Local runs use the built-in **SQLite** database (`./data/capitalloop.db`) — zero setup.
Set `DATABASE_URL` to a PostgreSQL URL to run on Postgres instead (see `.env.example`).

## Deployment (Railway / Docker)

```bash
npm install && npm run build && npm start   # or: docker compose up --build
```

Environment variables: see `.env.example` — notably `DATABASE_URL` (Postgres plugin URL),
`JWT_SECRET` (required in production for sessions that survive restarts), and
`CLIENT_ORIGIN` (your public URL).
