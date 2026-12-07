# CAPITALLOOP — Phase 1 Upgrade Report

Date: 2026-12-07
Baseline: CapitalLoop v1.0 (uploaded Captialloop.zip) — unchanged architecture, no rewrite.

---

## 1. What Was Verified First (Audit + Regression Baseline)

| Check | Command | Result |
|---|---|---|
| Typecheck (3 workspaces) | `npm run typecheck` | PASS, 0 errors |
| Existing test suite | `npm test` | 31/31 PASS (before changes) |
| Production build | `npm run build` | PASS |
| Live multiplayer E2E (real Socket.IO) | room create / join / ready / start / roll / chat / out-of-turn guard | PASS |
| Railway/Docker compatibility | `Dockerfile`, `docker-compose.yml`, `docs/DEPLOYMENT.md` | Preserved, untouched |

## 2. Phase 1 Items Implemented

### 2.1 Three-minute turn timer (default 180s)
- `shared/src/constants/defaults.ts` — `turnTimerSeconds` default 60 → **180**; options extended to `[0,30,45,60,90,120,180,240]`.
- Server remains authoritative (`computeTurnDeadline`, `GameTimerManager`, `resolveTurnTimeout` — all pre-existing and preserved).
- Client countdown already server-clock-synced (`useTurnTimer.ts`) — refresh-safe by design.
- Turn change resets the deadline (pre-existing `advanceToNextPlayerTurn`).

### 2.2 Extra-Time Grant System (new mechanic)
- New action `GRANT_EXTRA_TIME` (`shared/src/types/actions.ts`, validated in `server/src/security/validators.ts`).
- Engine rules (`shared/src/engine/gameEngine.ts`):
  - Only **non-active** players may grant; the active player cannot extend their own timer.
  - Each grant = **+15s** (`EXTRA_TIME_GRANT_SECONDS`).
  - Each player may grant **once per turn**; total capped at **+90s per turn** (`EXTRA_TIME_MAX_PER_TURN_SECONDS`).
  - Not allowed during auctions (auctions have their own timer) or when the timer is disabled.
  - Grants are logged (`SYSTEM` log) and emit an `EXTRA_TIME_GRANTED` domain event.
  - State field `turnTimeExtensions` resets automatically when the turn passes; old persisted rooms are backfilled on load (`server/src/rooms/roomManager.ts`).
- Client (`client/src/components/GrantExtraTimeButton.tsx`): clock icon button in the mobile HUD and on the desktop board header (next to the countdown pill). Hidden for the active player, after a player has granted, or when the cap is reached. Toast notifications confirm grants; the activity log shows who granted whom.
- E2E verified over real sockets: grant accepted, self-grant rejected, duplicate rejected, deadline extended, log synchronized.

### 2.3 Timer expiration behavior (documented + explicit event)
- Pre-existing safe auto-resolution preserved (auto-roll / auto-decline / auto-flat-tax / auto-ack / auto-pay-or-bankrupt / auto-end-turn; never skips mid-transaction phases destructively).
- Added explicit `TURN_TIMEOUT` domain event + a clear `SYSTEM` log entry ("Turn timer expired — acting for X") and a warning toast for the timed-out player.

### 2.4 Trade acceptance while in debt
- Audit finding: the engine **already allowed** accepting trades in `DEBT_RESOLUTION` (only auctions blocked them); `TradeModal` did not disable Accept either.
- Strengthened and locked in with engine tests: debtor accepts a cash gift trade → cash transfers correctly → **debt is NOT forgiven** → `PAY_DEBT` settles it afterward; non-debtor cannot pay on the debtor's behalf.

### 2.5 Continuous building selling
- Audit finding: engine + `BuildAssetsModal` already supported repeated sells and hotel→4-houses downgrade with half-cost refunds, even-building order, and limited-supply checks.
- Fixed the real gap: **selling was UI-blocked during Debt Resolution** (`canBuildPhase` excluded it). The modal now allows the debtor to sell buildings while resolving debt, with a clear hint bar.
- Engine tests cover hotel downgrade (+half hotel cost), consecutive same-turn sells, supply consistency, and rejection when the player doesn't own the buildings.

### 2.6 Specific error messages (Part 15, engine level)
- `NOT_YOUR_TURN` messages for roll/buy/decline/end-turn now name the active player: *"It's Aarav's turn right now. Please wait for your turn."* (helper `notYourTurnMessage`).
- Grant-specific rejections explain the exact rule (self-grant, once-per-turn, cap, auctions, disabled timer).

### 2.7 Animations (Part 3 — GPU-friendly, non-blocking)
New `client/src/styles/animations.css` (all decorative; server state remains the only truth):
- Step-by-step **token walking** along the shortest path (`PlayerTokenLayer` — 95ms hop timer, hop bounce, respects formation grouping while moving).
- **Ownership bar pulse** on purchase/build; **cash balance flash** (green/red) in the player panel on money movement.
- **House/hotel pop-in**, turn-pill transition, modal & event-banner entrances, **winner crown pop**, player-row join animation.
- Full **`prefers-reduced-motion`** support (all animations disabled for users who request it).

### 2.8 Information pages (Part 6)
`AboutLegalModal` expanded from 4 to 5 tabs:
- **About** — concept, modes, fairness (kept, trimmed label).
- **How to Play** — 22-step illustrated walkthrough matching the actual UI flow.
- **Game Rules** — engine-accurate complete rules: turn sequence, extra-time rules, dice/movement, rent math, building (even-building, supply, direct hotel), trading (incl. debt), mortgages/debt/bankruptcy, taxes/Vacation pot/Prison, multiplayer fairness.
- Privacy / Terms — preserved.

### 2.9 Homepage polish (Part 17, incremental — structure preserved)
- New hook line + 4 highlight chips (boards, bots, crypto dice, private rooms).
- Three-card feature strip (fair play, mobile-first, strategy economy) above the footer.
- No dead links; all existing CTAs untouched. Verified by mobile (390px) and desktop (1600px) screenshots.

## 3. Test Results (actually executed)

- `npm run typecheck` — **PASS** (0 errors, all 3 workspaces)
- `npm test` — **44/44 PASS** (31 pre-existing + 13 new in `tests/engine/timerExtraTimeAndDebtTrade.test.ts`)
- `npm run build` — **PASS** (client bundle 416 KB / gzip 118 KB)
- Live E2E over Socket.IO — default timer 180s confirmed in room state; grant/self-grant/duplicate-grant behavior confirmed; deadline extended; log broadcast.
- Playwright UI checks — homepage (mobile + desktop), bot-match creation, in-game board with live 180s countdown, Rules modal with new tabs. Screenshots reviewed.

## 4. Files Changed

**Modified (15):**
- `shared/src/constants/limits.ts` — extra-time constants
- `shared/src/constants/defaults.ts` — 180s default + new timer options
- `shared/src/types/actions.ts` — `GRANT_EXTRA_TIME`
- `shared/src/types/events.ts` — `EXTRA_TIME_GRANTED`, `TURN_TIMEOUT`
- `shared/src/types/game.ts` — `turnTimeExtensions`
- `shared/src/engine/stateFactory.ts` — init `turnTimeExtensions`
- `shared/src/engine/gameEngine.ts` — grant action, timeout event/log, name-aware turn errors, reset on turn pass
- `server/src/security/validators.ts` — validate new action
- `server/src/rooms/roomManager.ts` — backfill old persisted states
- `client/src/assets/icons.tsx` — `ClockIcon`
- `client/src/board/BoardTile.tsx` — owner-bar pulse key
- `client/src/board/GameBoard.tsx` — grant button (desktop header)
- `client/src/board/PlayerTokenLayer.tsx` — walking animation
- `client/src/components/PlayerListPanel.tsx` — cash flash
- `client/src/hooks/useGameSession.ts` — grant/timeout toasts
- `client/src/main.tsx` — import animations.css
- `client/src/modals/AboutLegalModal.tsx` — guide + rules content
- `client/src/modals/BuildAssetsModal.tsx` — selling during debt resolution
- `client/src/modals/GameOverModal.tsx` — winner animation class
- `client/src/screens/GameScreen.tsx` — grant button (mobile HUD)
- `client/src/screens/HomeScreen.tsx` — hero chips + features
- `client/src/styles/global.css` — homepage sections
- `client/src/styles/tokens.css` — grant button styles

**New (3):**
- `client/src/components/GrantExtraTimeButton.tsx`
- `client/src/styles/animations.css`
- `tests/engine/timerExtraTimeAndDebtTrade.test.ts`

**Removed (0):** — no working feature was deleted.

**Added to package:** `package-lock.json` (reproducible installs; was absent in the upload).

## 5. Deployment (Railway) — unchanged from your working setup

```bash
npm install && npm run build && npm start   # or: docker compose up --build
```

Environment variables: see `.env.example` (no new variables were introduced — extra-time values are code constants; see `shared/src/constants/limits.ts`).

## 6. Known Limitations / Not in This Phase

Honestly not yet implemented (per master roadmap):
- **Phase 2**: accounts/Google login, persistent profiles, ELO & leaderboards, match history/replay, spectator mode, friends.
- **Phase 3**: Redis / multi-instance scaling, persistent database (current file persistence preserved), tournaments.
- **Part 10**: chat profanity filter (rate limits exist; word filtering not yet added).
- **Part 14**: Hindi/English i18n framework (error messages are English-only for now).
- **Part 16**: sounds are still the synthesized Web Audio set (functional; asset-based SFX not swapped in).
- Token walking animation shows intermediate hops based on state diffs; card "teleport" moves take the shortest visual path (cosmetic only).

## 7. Rollback

The upload `Captialloop.zip` is the pre-upgrade baseline; all changes are additive and file-scoped — reverting means restoring those files. Engine state field `turnTimeExtensions` is optional on load (`??=` backfill), so downgrading the server against new saves is also safe.
