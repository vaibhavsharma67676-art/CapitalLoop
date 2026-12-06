# CAPITALLOOP — 3D Multiplayer Property Trading Board Game

**© 2026 Vaibhav Kumar Sharma. All rights reserved.**

A fast, server-authoritative 3D multiplayer property trading browser game built with **React, TypeScript, Vite, Node.js, Express, and Socket.IO**. Optimized for mobile portrait phones, tablets, and desktop browsers.

---

## Playable Boards & Key Features

1. **Three Unique Playable Boards (Modular Single Engine)**
   - **Global World Edition**: 22 iconic cities across 8 countries (Brazil → USA) with crisp SVG flags, 4 international airports, and 2 utilities.
   - **Corporate Brands Empire**: 22 recognizable Indian & global brands with brand emblems and competitive rent payouts.
   - **Luxury & Prestige Brands**: 22 luxury & prestige icons with high-stakes property economics.
2. **Three Game Modes**
   - **Private Rooms with Friends**: Unique 5-character invite codes, `/join/:code` links, host lock/kick controls, chat, and SHA-256 session reconnection.
   - **Quick Match with Pre-Game Setup**: Matches online players across any of the 3 boards and opens a settings confirmation & ready popup before starting.
   - **AI Bots (`Easy`, `Medium`, `Hard`, `Expert`)**: Mix bots and humans with identical server-enforced rules and fair cryptographic dice (`crypto.randomInt`).
3. **Gameplay & UI/UX**
   - 3-minute (180s) default turn timer with real-time `+ Grant Time` support from other players.
   - Indebted players can review and accept incoming trades to raise cash and recover before bankruptcy.
   - Continuous step-by-step building downgrade (`Hotel → 3 Houses → 2 Houses → 1 House → Unimproved`) without forced popup closures.
   - 3D midnight-purple board styling with outer-track owner color bars, cute 3D cartoon tokens with tile-by-tile hopping, floating cash gain/loss indicators, and separate Music & SFX controls.

---

## Local Development, Typecheck, Tests & Build

```bash
npm install
npm run typecheck
npm test
npm run build
npm start
