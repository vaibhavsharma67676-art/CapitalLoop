# CAPITALLOOP — Multiplayer Strategy Board Game

**© 2026 Vaibhav Kumar Sharma. All rights reserved.**

A fast, server-authoritative multiplayer Monopoly-style browser game built with **React, TypeScript, Vite, Node.js, Express, and Socket.IO**. Optimized for mobile portrait phones, tablets, and desktop browsers.

---

## Playable Boards & Key Features

1. **Four Unique Playable Boards (Modular Single Engine)**
   - **Global World Edition**: 22 iconic cities across 8 countries (Brazil → USA) with SVG flags, 4 international airports, and 2 utilities.
   - **Corporate Empire Edition**: 22 global industries across Retail, Manufacturing, Telecom, Media, Automobiles, Energy, Banking, and Big Tech.
   - **Wealth & Luxury Empire**: 22 prestige assets across Estate Vineyards, Luxury Shopping, Alpine Retreats, Stadiums, Grand Hotels, Cruises, Resorts, and Private Islands.
   - **Global High-Stakes**: An international-cities variant with increased mid-to-late-game rent scaling.
2. **Three Game Modes**
   - **Private Rooms with Friends**: Unique 5-character invite codes, `/join/:code` links, host lock/kick controls, chat, and SHA-256 session reconnection.
   - **Quick Match with Pre-Game Setup**: Matches online players across any of the 4 boards and opens a 45-second settings confirmation & ready popup before starting.
   - **AI Bots (`Easy`, `Medium`, `Hard`, `Expert`)**: Mix bots and humans with identical server-enforced rules and fair cryptographic dice (`crypto.randomInt`).
3. **Polished Gameplay & UI/UX**
   - Mobile-portrait-first room creation settings with synchronized sliders + manual numeric inputs.
   - Glassmorphism board with larger property tiles, thicker bottom-edge owner color bars, progressive 1–4 houses & hotels, and full auto-scrolling center activity logs.
   - Server-synchronized countdown timers, automatic Vacation cash rewards, deterministic Bank Supply reconciliation, detailed live trade notifications with player highlighting, and instant Dark / Light theme switching.

---

## Local Development, Typecheck, Tests & Build

```bash
npm install
npm run typecheck
npm test
npm run build
npm start
