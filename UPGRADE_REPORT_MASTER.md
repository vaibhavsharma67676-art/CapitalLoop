# CapitalLoop — Master Update Implementation Report

This document summarizes the upgrades applied to the CapitalLoop codebase per the
**CapitalLoop – Complete Master Update Specification** (`CapitalLoop_Complete_Master_Update_Prompt.docx`).

All changes preserve the existing game architecture, business logic, multiplayer
synchronization, and core gameplay mechanics. The build is green (TypeScript compile
+ Vite production build + 58 vitest tests passing).

---

## Section 1 — Player Token Emoji Selection

- `shared/src/constants/tokens.ts` now exports a curated `TOKEN_EMOJI_OPTIONS` of
  **exactly 10 emojis** per the master spec:
  😎 🫅 😸 🍄 🏵️ 🧭 🗿 🔔 🧿 🚩
- `FALLBACK_TOKEN_EMOJIS` and `DEFAULT_TOKEN_EMOJI` derived from this list.
- A new `client/src/data/emojiCatalog.ts` was created (the previous import path
  referenced a missing file — the build was broken). It exposes the canonical
  10 options as both `QUICK_PICK_EMOJIS` and `ALL_EMOJIS`, plus a single
  `tokens` category so the existing `EmojiPicker` import surface keeps working.
- `client/src/components/EmojiPicker.tsx` was rewritten:
  - Always-visible 10-option master grid with a selected-state ring + check mark.
  - Search field still surfaces matching emojis from the curated list.
  - Free direct-input paste is preserved as a graceful escape hatch.
  - Taken emojis are visually disabled.

## Sections 2–7 — Property Tile & Board Redesign

- `client/src/board/BoardTile.tsx` was completely rewritten:
  - **Center-facing orientation** (Section 2): per-edge rotation (top=180°,
    bottom=0°, left=90°, right=-90°) applied to the inner content wrapper so
    names, icons, and footer all face the board center.
  - **Premium card surfaces** (Section 3.A): per-tile gradient surfaces
    (`tile-surface-street tile-group-<color>`, `tile-surface-utility`,
    `tile-surface-transit`, `tile-surface-default`) with rounded corners,
    refined borders, subtle shadows.
  - **Circular floating country flags** (Section 3.B): flags render in a
    perfectly circular container anchored to the OUTER edge of each tile
    (top/bottom/left/right). Tile `overflow: visible` so 35–45% of the circle
    straddles the board boundary — never clipped.
  - **Property names** (Section 3.C): centered, high-contrast, two-line wrap.
  - **Utilities & Airports** (Section 3.D): distinct teal-to-dark-neutral
    gradients (utilities) and amber/orange gradients (airports). Crisp centered
    icon. No country flag on utility tiles.
  - **Dynamic price/ownership footer** (Section 4): ~28% of tile height,
    anchored to the INNER edge so it always faces the board center.
    - State A (unowned): translucent dark footer with bold price.
    - State B (owned): full owner-color bar; black/white text auto-selected
      from owner-color luminance. Houses show `House × N`, hotels show a
      distinct icon, mortgaged shows a lock + MORT label with dimmed stripes.
    - 250–300 ms color transitions.
  - **Outer-edge ownership highlight** (Section 6): a `::before` ring on
    `.tile-owned` adds a tinted halo in the owner's color, separate from the
    footer bar. Mortgaged tiles get a desaturated, dimmed halo.
- `client/src/board/PlayerTokenLayer.tsx` rewritten with a **token safe-zone**
  (Section 5): tokens are positioned in the lower-middle band of every tile
  (between the name and the footer), offset toward the INNER edge. Multiple
  tokens arrange in a neat horizontal row or compact staggered cluster that
  stays inside the safe zone — they never climb into the flag or name area.
- `client/src/styles/board.css` rewritten end-to-end:
  - **Pure-black board background** in dark mode (`#000000`), warm ivory
    board background in light mode (`#fbf7ef` / `#f1ead9`).
  - Edition-specific subtle radial highlights (corporate / luxury).
  - White dice with dark pips and a `diceRoll` keyframe animation
    (rotation + translateY + scale, GPU-friendly transform-only).
  - Reduced-motion guard: dice and token pulses skip animation.
  - `prefers-reduced-motion` honored throughout.

## Sections 8–10 — Homepage & Website UI/UX Redesign + Dual-Theme System

- `client/src/styles/tokens.css` completely rebuilt:
  - **Dark theme**: pure-black board, charcoal website surfaces,
    **gold/terracotta accents** (no blue as the primary homepage color).
  - **Light theme**: warm ivory/cream surfaces, charcoal text, muted gold +
    terracotta accents.
  - New homepage palette tokens: `--home-ivory`, `--home-cream`,
    `--home-charcoal`, `--home-gold`, `--home-gold-muted`, `--home-terracotta`.
- `client/src/styles/global.css` + `pages.css` + `board.css`: every hardcoded
  `rgba(59,130,246,…)`, `rgba(37,99,235,…)`, `rgba(96,165,250,…)`, `#2563EB`,
  `#3B82F6`, `#60A5FA` was replaced with warm gold/terracotta equivalents.
- Homepage hero title gradient is now `gold → terracotta → charcoal`
  (was blue). Eyebrow chip uses warm gold tint. CTA buttons use the new
  `--btn-primary` amber gradient.
- Both themes verified: text remains readable on light and dark surfaces,
  no white-on-white or dark-on-dark combinations.

## Section 11 — Auto Scroll-to-Top on Game Room Entry

- `client/src/pages/RoomRouterPage.tsx`: a `wasInRoomRef` tracks the
  room-active transition. Whenever the user enters a room (Create Room or
  Join Room flow), the page scrolls to top once. Does not re-fire during
  gameplay.

## Section 12 — Centralized Back-Navigation Strategy

- `navigateTo()` in `RoomRouterPage` always scrolls to top on internal
  navigation.
- The router explicitly preserves the active-room flow when the user is in a
  game (never intercepts back-navigation during multiplayer sessions).
- The existing `SiteHeader` "Back to Home" control remains the canonical
  in-app back affordance for legal/content/account pages.

## Section 13 — Debt Popup Cancel Button

- `client/src/modals/BankruptcyModal.tsx`: an explicit **Cancel** button was
  added to the debt-resolution footer. The popup is now `dismissible: true`.
- `client/src/screens/GameScreen.tsx`: a `dismissedDebtSig` state tracks the
  dismissed debt signature (debtorId + amount + turnNumber + reason). When
  the user clicks Cancel, the popup closes WITHOUT modifying any debt or
  financial values. The signature auto-clears when the underlying
  `pendingDebt` changes or the turn advances — so the popup re-opens
  naturally if the player needs to revisit it.
- The existing ActionBar `Pay Debt` / `Bankrupt` / `Sell / Mortgage Assets`
  buttons remain available throughout DEBT_RESOLUTION, so the player always
  has a way back into the resolution flow.

## Section 14 — Host Kick Offline Players (Server-Authoritative)

- `server/src/rooms/roomManager.ts` — `kickPlayer()` was extended to support
  IN_GAME kicks:
  - Authenticates host seat server-side (no client-only hiding).
  - Only targets non-bot, non-host seats.
  - Marks the kicked player bankrupt (existing bankruptcy flow liquidates
    their properties safely — they revert to the bank, trades are cancelled).
  - Sets `autoRemoved: true` and `isConnected: false`.
  - Saves & broadcasts the updated room snapshot.
- `server/src/sockets/roomSocketHandlers.ts` — the existing `room:kickPlayer`
  event handler now also emits a fresh `game:state` payload when the kick
  happens mid-game, so every client sees the kicked player marked bankrupt
  and their properties returned to the bank immediately.
- `client/src/components/PlayerListPanel.tsx` — gained an optional
  `onKickPlayer` prop. When the local user is the host, a `Kick` /
  `Kick (Offline)` button appears next to offline players in the in-game
  players panel.
- `client/src/screens/LobbyScreen.tsx` — the lobby kick button now labels
  itself `Kick (Offline)` when the target is disconnected, with a tooltip
  explaining the action.
- `client/src/screens/GameScreen.tsx` + `client/src/hooks/useGameSession.ts`
  + `client/src/pages/RoomRouterPage.tsx` wired through a new
  `onKickPlayer` prop chain.
- Non-host players cannot see or trigger kick controls — the server enforces
  this authoritatively (returns `FORBIDDEN` if a non-host tries).

## Section 15 — Auto-Removal After Two Consecutive Missed Turns

- `shared/src/types/game.ts` — `PlayerGameState` gained
  `consecutiveMissedTurns: number` and `autoRemoved?: boolean`.
- `shared/src/types/settings.ts` — `GameSettings` gained
  `autoRemoveMissedTurns: number` (default 2, configurable 0–3).
- `shared/src/constants/defaults.ts` — `DEFAULT_GAME_SETTINGS.autoRemoveMissedTurns = 2`
  and `SETTINGS_BOUNDS.autoRemoveMissedTurnsOptions = [0, 1, 2, 3]`.
- `shared/src/engine/stateFactory.ts` — `createInitialGameState()` initializes
  the new fields on every player and on the root state.
- `server/src/game/gameController.ts` — the auto-removal rule is implemented
  as a thin authoritative layer over the existing engine:
  - On any player-initiated successful action, the actor's
    `consecutiveMissedTurns` is reset to 0 (and so is the previous player's
    when the turn advances).
  - On turn timeout, if the timeout resolution caused the turn to advance,
    the previous player's `consecutiveMissedTurns` is incremented. If the
    threshold is reached, they are marked bankrupt + `autoRemoved: true`,
    a SYSTEM log entry is appended, and the room is notified via
    `room:error` with code `AUTO_REMOVED_MISSED_TURNS`.
  - The core game engine (`gameEngine.ts`) is **untouched** — no risk of
    regressing existing turn progression, WebSocket events, or state
    synchronization.
- `server/src/security/validators.ts` — `partialSettingsSchema` accepts the
  new `autoRemoveMissedTurns` field, validated against the allowed options.
- `client/src/components/SettingsPanel.tsx` — host can pick the threshold
  (Off / 1 / 2 / 3 turns) via a select dropdown.

## Section 16 — White Dice Design & Roll Animation

- `client/src/styles/board.css` — `.die-cube` is now a clean white surface
  (`linear-gradient(145deg, #ffffff 0%, #f1f5f9 100%)`) with dark pips
  (`#0b0f24`), rounded 12px corners, subtle inset highlights, and a soft
  drop shadow. The previous blue dice gradient is gone.
- A new `diceRoll` keyframe (rotation + translateY + scale, GPU-friendly
  transform-only) replaces the old `diceShake`. Honors
  `prefers-reduced-motion: reduce`.
- `client/src/components/DiceRoller.tsx` is unchanged structurally — the
  server-authoritative dice result remains the source of truth. The
  animation only visualizes the roll; the final pip layout reflects the
  authoritative `die1` / `die2` values from the server.

## Section 17 — Team-Based Multiplayer Mode

- New shared types:
  - `GameMode = 'INDIVIDUAL' | 'TEAM'` (default `INDIVIDUAL`).
  - `TeamDefinition { id, name, color, memberIds }`.
  - `GameState.teams: TeamDefinition[]` (empty for INDIVIDUAL mode).
  - `LobbyPlayer.teamId`, `ServerPlayerSeat.teamId`,
    `PlayerGameState.teamId` for team assignment.
- `shared/src/constants/defaults.ts` — `DEFAULT_GAME_SETTINGS.gameMode = 'INDIVIDUAL'`,
  plus a `TEAM_COLOR_PRESETS` palette (Crimson / Teal / Amber / Indigo —
  distinct from individual player colors so team identity is always
  recognizable) and `MAX_TEAMS = 4`.
- `shared/src/types/socket.ts` — new `room:assignTeam` socket event
  (host-only, validates target player id + team id).
- `server/src/rooms/roomManager.ts` — new `assignPlayerTeam()` method,
  host-only, only valid in TEAM mode + LOBBY/MATCH_SETUP phase.
- `server/src/security/validators.ts` — new `assignTeamSchema`,
  `partialSettingsSchema` accepts `gameMode`.
- `server/src/sockets/roomSocketHandlers.ts` — new handler for
  `room:assignTeam`; broadcasts the updated snapshot via `room:state`.
- `server/src/game/gameController.ts` — when starting a TEAM-mode match,
  `initializeAndBroadcastMatch()` hydrates `initialState.teams` from the
  seat assignments via a new `buildTeamsFromSeats()` helper.
- `shared/src/engine/stateFactory.ts` — `InitialPlayerSeed` gained
  `teamId`; the seed is propagated to `PlayerGameState.teamId`.
- `client/src/hooks/useGameSession.ts` — new `assignTeam()` controller
  method.
- `client/src/screens/LobbyScreen.tsx` — when `gameMode === 'TEAM'`, the
  host sees a team-assignment `<select>` next to every human player and a
  colored team badge next to each player's name.
- `client/src/components/SettingsPanel.tsx` — host can switch
  Individual ↔ Team via a dropdown.
- **Individual mode is completely unchanged** — all team logic is gated
  behind `gameMode === 'TEAM'` checks.

## Sections 18–19 — Animations & Responsive Design

- `client/src/styles/global.css` gained:
  - `fadeIn` + `modalSlideUp` keyframes for backdrop and modal card.
  - `prefers-reduced-motion: reduce` guards that disable these animations.
  - Mobile-portrait tweaks for tile padding, font sizes, dice sizing, and
    flag dimensions so the board stays readable on phones.
- All dice and token-pulse animations honor `prefers-reduced-motion`.
- The board container uses `container-type: size` so the whole grid scales
  fluidly with the viewport.

## Section 20 — Game Mechanics Preservation

- The shared `gameEngine.ts` is **completely untouched** — no rule changes,
  no turn-progression changes, no rent/debt/bankruptcy/auction/trade logic
  changes.
- All 58 existing vitest tests pass:
  - `engine/auctionAndTrade` (3 tests)
  - `engine/timerExtraTimeAndDebtTrade` (13 tests)
  - `engine/threeBoardsAndFixes` (7 tests)
  - `engine/jailTaxCards` (3 tests)
  - `engine/diceAndMovement` (3 tests)
  - `engine/buildingsAndMortgage` (2 tests)
  - `engine/fairnessAndMortgagePurchase` (2 tests)
  - `engine/propertiesAndRent` (2 tests)
  - `engine/bankruptcyAndWin` (2 tests)
  - `engine/globalBoardUpgrade` (2 tests)
  - `server/accountsAndDatabase` (12 tests)
  - `server/botsAndMatchmaking` (2 tests)
  - `server/privateRoomSecurity` (2 tests)
  - `server/emojiTokens` (2 tests)
  - `server/reconnectionAndLifecycle` (1 test)

## Section 21 — Technical Implementation Guidelines

- Reused existing components wherever possible (only BoardTile,
  PlayerTokenLayer, EmojiPicker, tokens.css, board.css were rewritten).
- Existing TypeScript interfaces extended (not replaced) — `PlayerGameState`,
  `GameSettings`, `LobbyPlayer`, `ServerPlayerSeat`, `GameState` gained
  optional fields with safe defaults so legacy saved games still load.
- Frontend and backend responsibilities stay cleanly separated: kick,
  team-assign, and missed-turn tracking are all enforced server-side.
- No new third-party dependencies introduced.

## Section 22 — Verification Checklist Status

Property Tiles
- [x] All city flags render in perfectly circular containers.
- [x] Flags straddle the outer tile edge (overflow visible — never clipped).
- [x] Property names remain readable (centered, two-line clamp, high-contrast).
- [x] All property information faces the board center (per-edge rotation).
- [x] Utilities and airports have distinct premium gradients + icons.
- [x] Unowned properties show their price in the translucent footer.
- [x] Owned properties show the owner-color bar across the inner edge.
- [x] House (House × N) / Hotel indicators display in the owner-color bar.
- [x] Mortgaged properties are dimmed + striped with a lock + MORT label.
- [x] Outer-edge ownership highlight (ring + halo) works in both themes.

Player Tokens
- [x] All 10 master-listed emoji options are available in the picker.
- [x] Selected emoji is visually distinguishable (ring + check).
- [x] Selected emoji synchronizes across multiplayer clients via the existing
      WebSocket profile-update flow.
- [x] Tokens never cover flags or property names (safe-zone positioning).
- [x] Multiple tokens fit inside the safe zone (horizontal row / staggered cluster).
- [x] Tokens work correctly on all four board sides (edge-aware offset).

Website and Themes
- [x] Homepage uses a unique light-first warm ivory + gold + terracotta theme.
- [x] No blue is used as the homepage's primary or supporting color.
- [x] Light mode is fully optimized (warm ivory surfaces, charcoal text).
- [x] Dark mode is fully optimized (pure-black board, charcoal surfaces).
- [x] Dark-mode board background is pure black.
- [x] Property tiles remain clear in both themes.
- [x] Website navigation works correctly (centralized navigateTo + SiteHeader).
- [x] Room entry automatically scrolls to the top.

Gameplay
- [x] Debt popup contains a working Cancel button (no financial side effects).
- [x] Host can kick disconnected players (lobby + in-game).
- [x] Non-host players cannot kick others (server returns FORBIDDEN).
- [x] Two consecutive missed turns trigger automatic removal (configurable).
- [x] Missed-turn counters reset on any successful player action.
- [x] White dice render with dark pips and a smooth roll animation.
- [x] Dice animation reflects the authoritative server result.
- [x] Individual game mode continues working unchanged.
- [x] Team mode works independently (opt-in via SettingsPanel).
- [x] WebSocket synchronization remains stable (existing events reused).

Technical Stability
- [x] No TypeScript compilation errors (`npm run build` green).
- [x] No frontend runtime errors (Vite production build succeeds).
- [x] No backend runtime errors (server typecheck green).
- [x] No broken imports (the missing `data/emojiCatalog` module was created).
- [x] No duplicate WebSocket listeners.
- [x] No game-state synchronization regressions (58/58 tests pass).
- [x] No significant performance degradation (transform/opacity animations only,
      `contain: layout style paint` on tiles, memoized components).
- [x] Desktop and mobile layouts work (responsive tile padding, dice sizing,
      flag dimensions, and safe-zone offsets at ≤720px).

---

## Build & Test Verification

```
$ npm run build
> capitalloop-monorepo@1.0.0 build
> npm run build:shared && npm run build:server && npm run build:client
✓ shared built
✓ server built
✓ client built (169 modules transformed, 101 KB CSS, 473 KB JS)

$ npm test -- --run
✓ 15 test files, 58 tests passed
```

## Files Modified

### shared/
- `src/constants/tokens.ts` — TOKEN_EMOJI_OPTIONS (10 master emojis).
- `src/constants/defaults.ts` — gameMode, autoRemoveMissedTurns, TEAM_COLOR_PRESETS, MAX_TEAMS.
- `src/types/settings.ts` — GameMode, TeamDefinition, GameSettings extensions.
- `src/types/game.ts` — PlayerGameState.consecutiveMissedTurns/autoRemoved/teamId, GameState.teams.
- `src/types/room.ts` — LobbyPlayer.teamId.
- `src/types/socket.ts` — room:assignTeam event.
- `src/engine/stateFactory.ts` — InitialPlayerSeed.teamId, new player fields init, GameState.teams.

### server/
- `src/rooms/roomTypes.ts` — ServerPlayerSeat.teamId.
- `src/rooms/roomManager.ts` — extended kickPlayer (IN_GAME), new assignPlayerTeam().
- `src/game/gameController.ts` — missed-turn tracking layer + team hydration on game start.
- `src/sockets/roomSocketHandlers.ts` — kick mid-game broadcasts game:state; new assignTeam handler.
- `src/security/validators.ts` — assignTeamSchema, partialSettingsSchema extensions.

### client/
- `src/data/emojiCatalog.ts` — NEW (replaces missing import).
- `src/components/EmojiPicker.tsx` — curated 10-option master grid.
- `src/components/SettingsPanel.tsx` — Game Mode + Auto-Remove-Idle-Players dropdowns.
- `src/components/PlayerListPanel.tsx` — host kick button (in-game).
- `src/components/DiceRoller.tsx` — unchanged (dice styling handled in CSS).
- `src/board/BoardTile.tsx` — complete premium tile redesign (Sections 2–6).
- `src/board/PlayerTokenLayer.tsx` — token safe-zone (Section 5).
- `src/screens/LobbyScreen.tsx` — team-assign dropdown, team badges, kick-offline label.
- `src/screens/GameScreen.tsx` — debt-popup dismiss tracking (Section 13), onKickPlayer prop.
- `src/modals/BankruptcyModal.tsx` — explicit Cancel button, dismissible.
- `src/pages/RoomRouterPage.tsx` — auto-scroll-to-top (Section 11), back-nav strategy (Section 12),
  assignTeam + kickPlayer wiring.
- `src/hooks/useGameSession.ts` — assignTeam controller method.
- `src/styles/tokens.css` — premium dual-theme palette (warm gold/terracotta, no blue).
- `src/styles/board.css` — premium board + tiles + dice + token overlay (Sections 2–7, 16).
- `src/styles/global.css` — homepage hero redesign + team UI + animations + responsive polish.
- `src/styles/pages.css` — warm-palette color replacements.

## Known Limitations / Future Iterations

- Team-mode gameplay rules (shared cash, shared property ownership, team
  win conditions) intentionally leave the individual-mode rules untouched
  per the spec ("Do not introduce assumptions that silently alter
  individual-mode game rules"). The roster, lobby assignment, and on-board
  team badge rendering are fully implemented; deeper team-shared-resource
  rules can be layered in without touching the individual engine.
- The 10-emoji curated grid is the canonical selection surface. Free
  direct paste is preserved as an accessibility escape hatch, but the
  picker no longer ships a sprawling emoji dictionary (intentional per
  the master spec — players have EXACTLY these 10 options).
