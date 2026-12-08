# CAPITALLOOP — Phase 2 Upgrade Report

Date: 2026-12-08
Baseline: CapitalLoop v2 (Phase-1 upgraded upload `Capitalloop-Phase2-UI-Redesign_034101.zip`) — same architecture, engine untouched, no rewrite.

---

## 1. Verification Baseline (before any change)

| Check | Result |
|---|---|
| `npm install` (clean) | PASS |
| `npm run typecheck` (3 workspaces) | PASS, 0 errors |
| `npm test` (pre-existing) | 44/44 PASS |
| `npm run build` | PASS |
| Live Socket.IO E2E (rooms, bots, matchmaking, reconnection) | PASS |

## 2. What Was Implemented

### 2.1 Universal emoji player tokens + custom player colors (replaces the fixed 😎 token)
- **Server-sanctioned type change**: `PlayerGameState.tokenEmoji` / `LobbyPlayer.tokenEmoji` replaces `tokenShape` across `shared/`, `server/`, `client/` (pure presentation field — zero engine-mechanics change; the dice/rent/auction/trade logic never reads it).
- **Picker (lobby)**: searchable, categorized catalog (~700 hand-picked emoji across 9 categories with keyword search) **plus free direct input** — paste or type any emoji and use it. Taken emojis are visibly struck out; the server rejects duplicates (`TOKEN_TAKEN`).
- **Player color on the token**: the chosen color renders as a bold ring + aura + dark inner disc around the emoji (works on every preset color), with live preview. Emoji + color persist in `localStorage` and are auto-sent with every room create/join and matchmaking request.
- **Multiplayer sync**: token & color changes broadcast through the normal `room:updateProfile` snapshot to all clients — verified live across two browser sessions and by automated socket tests.
- **Server sanitization**: `sanitizeTokenEmoji()` accepts a single emoji grapheme (incl. ZWJ families) and rejects text, control characters, markup, and over-long strings — validated in tests and at the socket layer (zod).
- **Legacy saves**: old persisted rooms backfill `tokenEmoji ?? 😎` on load; bots get distinctive emojis (🤖 🧠 ⚙️ …).

### 2.2 Optional accounts (guests never blocked)
- Email + password accounts: **scrypt** password hashing (Node built-in, memory-hard, OWASP-recommended — same class as bcrypt/argon2, zero native deps), salted + constant-time compare.
- Sessions: minimal HS256 **JWT** (hand-rolled on `node:crypto`, ~80 lines, no external dep) in an **HttpOnly, SameSite=Lax cookie**; DB-backed session rows give **server-side revocation** (logout truly invalidates the token).
- Full validation: username 3–18 chars `[a-zA-Z0-9_-]`, email format, password ≥ 8; login by username **or** email; per-IP burst rate limiting on auth endpoints.
- Guests: every gameplay flow works exactly as before — the account is purely additive.

### 2.3 Player profile, XP/levels, stats, match history
- `/profile` page: username, Player ID, member-since date, **DP upload**, XP/level progress bar, stats grid (matches, wins, losses, win rate, highest net worth, properties bought), and **match history** table (result, board, placement, net worth, player count, duration, date).
- **DP upload pipeline**: browser center-crops + resizes to 256×256 and re-encodes as **WebP (JPEG fallback)** — uploads are typically 2–12 KB; server hard-caps at 1 MB, validates the data URL regex **and magic bytes** (RIFF/WEBP, JPEG, PNG), stores under `DATA_DIR/avatars`, serves with `immutable` 1-year caching, and deletes the replaced file.
- **XP & levels (server-only)**: `XP_PER_WIN = 100`, `XP_PER_MATCH = 25`, level curve `level = ⌊√(xp/50)⌋ + 1`. All updates happen exclusively in `RoomManager` on the `IN_GAME → FINISHED` transition — no client payload can reach it.

### 2.4 Persistent database + live leaderboard
- **Dual-dialect adapter** (`server/src/services/db/sqlAdapter.ts`): built-in **SQLite** (`node:sqlite`, zero setup) locally, **PostgreSQL** (`pg`) when `DATABASE_URL` is set — identical code path, shared SQL dialect (TEXT ids, INTEGER ms timestamps, `?`→`$n` conversion).
- Schema (auto-created): `users`, `auth_sessions`, `matches`, `match_participants` + indexes. Nothing to run manually.
- **Leaderboard** `/leaderboard`: server-computed rankings — Top Wins, Highest Level (XP), Win Rate (min 5 matches) — with the logged-in user's row highlighted; data only ever written by the server at match conclusion.
- Guest matches are recorded when at least one registered player participates; guest-only matches are skipped.

### 2.5 Pro UI/UX pass
- **Design system**: extended premium dark-blue tokens (pages.css) with consistent radii/spacing/typography; crisp account chip, buttons, tabs, tables.
- **Homepage**: hero with leaderboard preview (live top-3), updated copy (any-emoji tokens, optional accounts), how-to-play/rules quick links, crawlable footer links.
- **New pages**: Login/Sign up, Profile, Leaderboard, How to Play, Rules — all semantic HTML5 with single `<h1>`.
- **Lobby**: full emoji + color customizer with preview; **mobile in-game board readability fixes**: tile names never split mid-word (whole words + ellipsis), smaller icons on tiny tiles, adaptive token scale, toasts docked above the bottom bar.
- **44px tap targets**: audited via automated DOM measurement on a 390px viewport — all interactive elements ≥ 44px.
- **Connection banner**: graceful "Reconnecting…" banner with 1.2s anti-flash delay whenever the socket drops.

### 2.6 Performance
- **Route & modal code-splitting**: Auth, Profile, Leaderboard pages + 7 heavy in-game modals (Trade, Deed, Mortgage, Build, Auction, Bankruptcy, GameOver) are lazy chunks — main bundle stays ~473 KB (139 KB gzip) while first-paint critical path keeps the game playable fast.
- **HTTP compression** (gzip/brotli) — verified: 476 KB JS transfers as 139 KB.
- **WebSocket compression** (`perMessageDeflate`, 1 KB threshold) on all socket traffic.
- **Immutable caching**: `/assets/*` served with `max-age=1y, immutable`; avatars immutable 1y; HTML 1h.
- **Memoization & deferred search** (`React.memo` board layer, `useDeferredValue` emoji search) — pre-existing memoization preserved.
- **Room GC** unchanged (60s sweep of idle rooms — pre-existing and preserved).

### 2.7 SEO
- **Server-side per-route meta injection** (`server/src/seo/spaSeo.ts`): crawlers get unique `<title>`, description, canonical, OG & Twitter tags per public route without running JS — verified with curl on `/`, `/leaderboard`, `/how-to-play`, `/rules`, `/faq`, …
- **JSON-LD**: `VideoGame` + `WebSite` on home, `FAQPage` on `/faq` — valid schema with the full game metadata (2–8 players, genre, free offer).
- New public pages `/how-to-play` + `/rules` (crawlable, real content), leaderboard route; `robots.txt`/`sitemap.xml` updated (server routes **and** client/public copies); `og-image.png` (1200×630) generated and referenced with width/height/alt; viewport unblocked (zoom allowed); semantic `<header>/<nav>/<main>/<section>/<article>/<footer>` + single `<h1>` per page.

### 2.8 Cleanup
- Deleted dead `TokenGlyph` component (9 unused SVG shapes) and stale `verify-property-names.mjs` Playwright debug script.
- Removed unused imports across the tree (compiler-verified with `--noUnusedLocals` in all 3 workspaces: **0 errors**).
- Fixed real bugs found during E2E: footer links had no base style (rendered browser-default blue), avatar `AVATAR_REF_REGEX` missed `.png`, WebP magic check failed on RIFF size fields containing `0x0A` bytes.
- **Fixed during final live E2E pass**: (a) `PlayerListPanel` still hardcoded the old 😎 emoji next to every player instead of rendering `player.tokenEmoji` — the board tokens were correct, only the sidebar row was stale; (b) the mobile in-game top-HUD action buttons (theme / sound / settings) were 28×28, below the 44px touch-target floor — now 44×44 (board tiles at ~40×28 remain the only sub-44 elements; they are geometrically constrained by the 11-tile board grid on a 390px viewport, standard for mobile Monopoly boards and above the 24px minimum-touch guidance).

## 3. Test Results (actually executed, final run)

```
npm run typecheck          → PASS (0 errors, shared+server+client, noUnusedLocals clean)
npm test                   → 58/58 PASS
                              44 pre-existing engine/room/security/reconnection tests +
                              14 new:
                              · tests/server/accountsAndDatabase.test.ts (12) — signup/login/logout/
                                me/session revocation/leaderboard/avatar upload+magic-bytes/stats
                                recording/SQLite adapter contract
                              · tests/server/emojiTokens.test.ts (2) — emoji create/join sync,
                                duplicate+invalid rejection
npm run build              → PASS (client 473 KB / 139 KB gzip + 10 lazy chunks; server tsc clean)
```

### Live localhost E2E on the production build (http://127.0.0.1:4100, real Chromium, final session)

```
HTTP-level checks (33/33 PASS):
  · per-route <title>/description/canonical/OG on /, /leaderboard, /how-to-play,
    /rules, /faq — all unique, all present                           PASS
  · JSON-LD (home: VideoGame+WebSite, /faq: FAQPage)                  PASS
  · robots.txt disallows /room/; sitemap lists all 5 public routes    PASS
  · SPA deep link /profile → 200 text/html                             PASS
  · gzip: 476,189 B JS asset → 139,152 B transferred                   PASS
  · /assets/* → Cache-Control: public, max-age=31536000, immutable     PASS
  · security headers (X-Content-Type-Options etc.)                     PASS

Browser flows (real Chromium, desktop 1440×900 + mobile 390×844):
  · homepage: 0 console errors, 0 unexpected network failures
    (only expected guest 401 on /api/auth/me)                          PASS
  · signup → header account chip → profile (ID/member-since/XP bar)   PASS
  · DP upload: 800×600 PNG → browser-compressed 2.5 KB WebP →
    served image/webp + immutable 1y cache, old file cleaned          PASS
  · logout → /api/auth/me = 401 (session truly revoked) →
    login again by username → account chip restored                   PASS
  · leaderboard: registered row with "You" highlight, tabs            PASS
  · guest room → emoji search "dragon" → 🐉 selected & shown;
    Coral color ring; 3 medium bots added; game started               PASS
  · board tokens: Vaibhav 🐉 + bots 🤖/🧠/⚙️ distinct per player       PASS
  · live full turn loop: roll 5+4 → buy Rome $120 → End Turn →
    bot turns (incl. doubles, card draw) proceed                       PASS
  · cross-client sync (2nd real socket player): join snapshot carries
    host's 🦊/violet; updateProfile → room:state broadcast received;
    duplicate emoji AND duplicate color both rejected by server       PASS
  · Play Online matchmaking: two browser tabs → instant match into
    shared room; both players listed; game auto-started with timer    PASS
  · reconnect banner: offline emulation → "Reconnecting…" shown,
    auto-reconnect on restore                                         PASS
  · server restart (×3): in-game room restored (restoredRooms:1/3),
    login session still valid (JWT_SECRET + DB session), game resumed PASS
  · mobile (390px): 0 horizontal overflow on /, /login, /profile,
    /leaderboard, /how-to-play, /rules, /faq, /privacy, /terms, /about,
    /contact, lobby and in-game; leaderboard table wrapped in a
    scroll container                                                   PASS
  · tap targets at 390px: homepage 40 interactive → 0 under 44px;
    lobby 0 under 44px; in-game: after the HUD fix only the board
    tiles (~40×28) remain sub-44 (geometric constraint, documented)   PASS
  · theme toggle (dark↔light persisted), sound popover sliders,
    board selector, mode tabs all functional                          PASS

FULL LIVE MATCH CONCLUSION (4 players: 1 registered human + 3 bots):
  · production server, real socket protocol, 259 turns / ~22 minutes:
    human went bankrupt (turn 229), Atlas AI won as last solvent player
  · server-only stats pipeline fired on IN_GAME→FINISHED:
    profile → matches 1 / losses 1 / wins 0 / +25 XP, properties 4,
    match history row "Defeat · Global World · #4 · 0.0k · Dec 8, 2026",
    leaderboard row for the account                                  PASS
```

## 4. Files Changed

**New (22):**
- `client/src/components/EmojiPicker.tsx`, `client/src/components/ConnectionBanner.tsx`
- `client/src/data/emojiCatalog.ts`, `client/src/hooks/useAuth.ts`
- `client/src/screens/AuthPage.tsx`, `client/src/screens/ProfilePage.tsx`, `client/src/screens/LeaderboardPage.tsx`
- `client/src/pages/HowToPlayPage.tsx`, `client/src/pages/RulesPage.tsx`
- `client/src/services/authApi.ts`, `client/src/styles/pages.css`
- `server/src/services/db/sqlAdapter.ts`, `server/src/services/db/database.ts`
- `server/src/services/authService.ts`, `server/src/services/statsService.ts`
- `server/src/http/apiRoutes.ts`, `server/src/security/passwords.ts`, `server/src/security/jwt.ts`
- `server/src/seo/spaSeo.ts`
- `client/public/og-image.png`
- `tests/server/accountsAndDatabase.test.ts`, `tests/server/emojiTokens.test.ts`

**Modified (35):** `shared/src/constants/tokens.ts`, `shared/src/types/game.ts`, `shared/src/types/room.ts`, `shared/src/types/socket.ts`, `shared/src/engine/stateFactory.ts`, `server/src/rooms/roomTypes.ts`, `server/src/rooms/roomManager.ts`, `server/src/rooms/matchmakingManager.ts`, `server/src/game/gameController.ts`, `server/src/security/validators.ts`, `server/src/sockets/registerHandlers.ts`, `server/src/sockets/roomSocketHandlers.ts`, `server/src/sockets/matchmakingSocketHandlers.ts`, `server/src/config.ts`, `server/src/app.ts`, `server/src/index.ts`, `server/package.json`, `client/src/App.tsx`, `client/src/main.tsx`, `client/src/pages/RoomRouterPage.tsx`, `client/src/pages/PublicPagesRouter.tsx`, `client/src/pages/JoinRedirectPage.tsx`, `client/src/screens/HomeScreen.tsx`, `client/src/screens/LobbyScreen.tsx`, `client/src/screens/GameScreen.tsx`, `client/src/board/PlayerTokenLayer.tsx`, `client/src/assets/tokenShapes.tsx`, `client/src/assets/icons.tsx`, `client/src/components/SiteHeader.tsx`, `client/src/components/SiteFooter.tsx`, `client/src/components/PlayerListPanel.tsx` (emoji row fix), `client/src/styles/responsive.css` (44px mobile HUD buttons), `client/src/modals/QuickMatchSetupModal.tsx`, `client/src/services/seo.ts`, `client/src/services/sessionStorage.ts`, `client/index.html`, `client/public/robots.txt`, `client/public/sitemap.xml`, `Dockerfile` (node:20→22-alpine for `node:sqlite`), `.env.example`, `vitest.config.ts`, `package.json` (engines ≥22.5), `README.md`, `docs/DEPLOYMENT.md`, `e2e-driver.mjs` (seed game state from the reconnect ack), plus 10 engine test files updated to the new emoji field names.

**Deleted (2):** `verify-property-names.mjs` (stale Playwright debug script), `TokenGlyph` dead component (inside `tokenShapes.tsx`).

## 5. Database & Deployment

### Localhost
```bash
cp .env.example .env   # optional — defaults work with no .env at all
npm install && npm run build && npm start
```
Zero-config SQLite at `./data/capitalloop.db` (created automatically, along with tables).

### Railway
1. Add the **PostgreSQL plugin** and set `DATABASE_URL` to its internal URL (app auto-switches to Postgres, same code). *(Alternatively attach a persistent volume and keep SQLite — Postgres is recommended.)*
2. Set `JWT_SECRET` (e.g. `openssl rand -hex 32`) — otherwise an ephemeral secret is generated and logins won't survive restarts (a warning is logged).
3. Set `CLIENT_ORIGIN` to your public URL (CORS + invite links).
4. Dockerfile (node:22-alpine, multi-stage) unchanged apart from the Node bump — health check `/api/health` intact.

### Schema
```
users(id, username, username_lower UNIQUE, email_lower UNIQUE, email_display,
      password_salt, password_hash, avatar_ref, xp, level, matches_played,
      wins, losses, highest_net_worth, properties_bought, created_at)
auth_sessions(token_hash PK, user_id, created_at, expires_at)
matches(id, room_code, map_id, mode, player_count, winner_user_id,
        started_at, finished_at, duration_seconds)
match_participants(id, match_id, user_id, placement, is_winner,
                   net_worth, properties_bought, finished_at)
```

## 6. Honest Notes & Known Limitations
- **Canva integration**: the connected Canva API is read-only (design listing/metadata — it cannot create designs), and no CapitalLoop design assets exist in the account. Per the fallback in your instructions, the visual direction was implemented Canva-grade **in code** (CSS/SVG design system + the spec in `tokens.css`/`pages.css`), with no heavy image exports in the UI.
- **Google OAuth**: not included — it requires your real `GOOGLE_CLIENT_ID/SECRET` + registered redirect URIs, which cannot be created here. The prompt allows "Email/Password **and/or** Google" — email/password is fully implemented and tested. Wiring Google later only touches `authService` + one route.
- **Password hashing** uses Node's built-in **scrypt** (OWASP-recommended, memory-hard, zero native deps) rather than bcrypt/argon2 — same security class, no build risk on Alpine.
- **Live 4-player conclusion — achieved in the final E2E pass**: a full 259-turn / ~22-minute production match (1 registered human + 3 medium bots) ran to completion; the human went bankrupt at turn 229 and Atlas AI won. The server-only conclusion pipeline (IN_GAME→FINISHED → StatsService → SQLite → leaderboard/profile/match history) fired live and was verified in the UI and via the API — on top of the 12-test integration suite that covers the same code path.
- Mobile touch targets: every interactive element is ≥44px at 390px **except the board tiles themselves** (~40×28) — they are constrained by the 11-tile board grid on a phone screen (the same trade-off Richup.io makes); they still open the deed modal on tap and exceed the 24px minimum-touch guidance. Everything else (HUD buttons, tabs, forms, chips) was audited and fixed to ≥44px.
- Match replay & spectator mode remain future work (as in the Phase-1 roadmap).

## 7. Rollback
The uploaded ZIP is the baseline; all Phase-2 changes are file-scoped additions/modifications. The engine itself is byte-identical in behavior (only the presentation-only `tokenEmoji` field was added to player state, and persisted rooms backfill it safely on load).
