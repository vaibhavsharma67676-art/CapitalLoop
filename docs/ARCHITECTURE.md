# CapitalLoop Architecture

## 1. Monorepo Overview

CapitalLoop is an npm-workspaces TypeScript monorepo split into three focused packages:

- **`shared/` (`@capitalloop/shared`)**: Zero-dependency domain types, 3 playable board definitions (`classicMetro` Global World Edition, `corporateEmpire` Corporate Empire Edition, and `luxuryEmpire` Wealth & Luxury Empire), card decks, gameplay rule modules, deterministic Bank Supply reconciliation, and the pure `applyGameAction` state reducer.
- **`server/` (`@capitalloop/server`)**: Express + Socket.IO authoritative multiplayer server featuring isolated Private Rooms, optional Quick Matchmaking with a pre-game `MATCH_SETUP` settings confirmation stage, server-side AI bots (`EASY`, `MEDIUM`, `HARD`, `EXPERT`), SHA-256 session tokens, Zod validation, cryptographic RNG (`crypto.randomInt`), sliding-window rate limiting, server-synchronized turn/auction timers, and serialized atomic disk persistence (with IP addresses scrubbed before disk writes).
- **`client/` (`@capitalloop/client`)**: React 18 + Vite mobile-portrait-first SPA with Glassmorphism board tiles, bottom-edge player ownership color bars, progressive 1–4 houses & hotel SVG icons, 3-board visual selector, synchronized slider + manual numeric inputs, inline non-blocking card/trade/vacation notifications, server-clock-synced countdown timers, and live Dark/Light theme switching.

## 2. Room Isolation & Session Security

1. **Private Room Isolation**: Private rooms are never listed publicly or exposed to the Quick Match queue; only single-code invite validation (`/api/rooms/:roomCode/validate`) exists.
2. **Unambiguous 5-Character Codes**: Generated via `crypto.randomInt` over a 32-character alphabet excluding `0/O/1/I`.
3. **Access Guards**: `room:join` rejects unknown codes, locked rooms, active games, full rooms, Quick Match tables, and kicked IPs (tracked in server memory).
4. **Per-Seat Session Tokens**: On create/join/match, the server issues a 256-bit random `sessionToken` and stores only `sha256(sessionToken)`, verified with `crypto.timingSafeEqual`.
5. **State Sanitization**: `sanitizeGameState()` strips hidden card deck order before broadcasting `ClientGameState` to human clients and AI bots alike.

## 3. Authoritative Game Loop & Deployment Topology

```text
Client emits game:action (with roomCode, playerId, sessionToken)
  -> Zod schema validation + Socket sliding-window rate limiter
  -> RoomManager verifies seat token hash
  -> GameController runs shared applyGameAction(state, actorId, action, cryptoRng)
  -> Bank supply reconciled & serialized snapshot persisted atomically to disk
  -> Sanitized state + domain events + serverNow broadcast to Socket.IO room
  -> GameTimerManager & BotRunner reschedule turn, auction, and AI timers
