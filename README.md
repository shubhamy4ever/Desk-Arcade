# Desk Arcade

Offline-first LAN multiplayer party game hub built with **Vite + React + TypeScript + Tailwind CSS + Capacitor (Android)**.

**61 games included** (**48+ bot-ready 🤖**) — Chain Reaction, Bluff / Cheat, 51 games across Waves 1–8, plus **Exploding Kittens**, **Skull & Roses**, **Jenga Tower**, **Taco Cat Goat Cheese Pizza**, **Coup**, **Love Letter**, **Liar's Dice**, and **Neon Hide & Seek**. Zero internet, zero cloud backend, zero external APIs, ₹0 forever.

---

## Key Features (Wave 0 Shell + Upgrades)
- **3 Ways to Play:**
  - **Host / Join over LAN:** Embedded Android HTTP + WebSocket server + scannable QR code (iPhone friends join right in Safari — no app needed!).
  - **Solo vs Bots:** Instant offline single-player mode with no server needed, `+ Bot` / `Fill Bots`, and **Bot Pace** (`Chill / Normal / Smart`).
  - **Pass & Play (1 Phone):** Share one phone locally with `+ Player` seats and a privacy handoff curtain (*"Pass Phone Privately → Tap to Reveal"*).
- **Fast Lobby Discovery:** Search bar, ★ **Favorites** (persisted in `localStorage`), **Recently Played** chips, **🎲 Random Game** spinner, Engine & Play Style pills, and **Bot Ready** filter.
- **Stealth / Boss-Key Toggle:** Discrete top-bar eye-off icon (and `Esc` on desktop) swaps to a decoy dark-mode build log / spreadsheet while keeping WebSockets alive.
- **Opt-In Sound Effects & Haptics:** Strictly **silent by default** for desk-stealth; toggle synthesized offline Web Audio SFX (`Volume` icon in header or Home checkbox) and haptic pulses for hangout nights.
- **Configurable Turn Timer:** `Off / 15s / 25s / 40s` with automatic fallback move on expiry + Host **Force Skip Turn**.
- **Session Leaderboard & Match Stats:** Tracks wins, games played, win streaks, match duration, and crown badge across rematches & game switches.
- **Silent Quick-Pings, Chat & Game Log:** Preset chips (`Wait 2m`, `Your turn`, `GG`, `Rematch?`), collapsible chat drawer, and spoiler-free match history log.
- **Persistent Preferences & LAN Hardening:** Haptics, SFX, Reduced Motion, Keep Screen On (Wake Lock), `env(safe-area-inset-*)`, `no-store` caching on `index.html`, and back-press room confirmation.

---

## 61 Games by Wave
- **Core (2):** Chain Reaction, Bluff / Cheat
- **Bonus Tabletop Classics (8):** Exploding Kittens, Skull & Roses, Jenga Tower, Taco Cat Goat Cheese Pizza, Coup, Love Letter, Liar's Dice, Neon Hide & Seek
- **Wave 1 — Grid (10):** School Bingo (6 variants + power-ups), Neon Dots & Boxes, Minesweeper Battle, Quoridor, Colour Flood Wars, Ultimate Tic-Tac-Toe, 5×5 Card Chess (Onitama), SOS, Connect 4, Micro-Tactics
- **Wave 2 — Cards (10):** Bhabhi / Thulla, Joker / Donkey, Least Count, UNO House Rules, Satte Pe Satta, Call Break, Dehla Pakad / Mendikot, Court Piece / Rang, Teen Patti (Virtual Chips Only), Sequence
- **Wave 3 — Simultaneous Reveal (4):** Hand Cricket, Trump Cards (3 starter packs + custom JSON loader), 3v3 Elemental Battle (18 creatures), Name Place Animal Thing
- **Wave 4 — Board & Dice (5):** Ludo (Quick Mode), Snakes & Ladders (Chaos Mode), Business India Turbo, Ashta Chamma (Chowka Bara), Tambola / Housie
- **Wave 5 — 2D Physics (`matter-js@0.20.0`, 3):** Classroom Pen Fight, Carrom, Pocket Tanks
- **Wave 6 — Hidden Role & Party (6):** Raja Mantri Chor Sipahi, Silent Undercover, Hostel Mafia, Caption / Meme Clash, Atlas Word Chain, Chor–Police (Scotland Yard)
- **Wave 7 — Word, Drawing & Quick Strategy (6):** Draw & Guess, Easy Word Bomb (3 modes + lenient group mode), Wordle Race, Battleship, Othello / Reversi, Multiplayer Snake Battle
- **Wave 8 — Party Classics (7):** Taboo, Dumb Charades (Acting + Emoji), Just One, Password, Who Am I?, Two Truths & a Lie, Antakshari Helper

---

## Local Desktop Workflow

```bash
npm install
npm run build
npm run dev:lan
```

- Open `http://localhost:8080` (or the printed LAN URL) in multiple tabs/devices.
- Run checks: `npx tsc --noEmit && npm test && npm run build`

## Build the Android APK

```bash
npm run build:apk
```
*(Runs `npm run build && npx cap sync android && cd android && ./gradlew :app:assembleDebug` — requires `ANDROID_HOME` and JDK 21+.)*
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`
