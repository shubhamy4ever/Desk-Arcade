# Desk Arcade

[![Download Latest APK](https://img.shields.io/badge/Download-Android%20APK-FF6B4A?style=for-the-badge&logo=android&logoColor=white)](https://github.com/shubhamy4ever/Desk-Arcade/releases/latest)

Offline-first LAN & Pass-and-Play party game hub built with **Vite + React + TypeScript + Tailwind CSS + Capacitor (Android)**.

**77 games included** (all bot-ready) — zero internet, zero cloud backend, zero external APIs, ₹0 forever.

---

## Download & Play (Friends / End Users)

### Android (Host or Guest)
1. Go to [**Releases → Latest**](https://github.com/shubhamy4ever/Desk-Arcade/releases/latest).
2. Download the attached **`Desk-Arcade-*.apk`** file.
3. Open it on your Android phone (allow *"Install unknown apps"* when prompted).
4. Tap **Host Party** to start a local LAN room + QR code.

### iPhone / Any Browser Guest (No Install Needed!)
- Just connect to the host's Wi-Fi or **Mobile Hotspot** (Mobile Data can stay **OFF**!).
- Scan the QR code on the host phone with your camera — Desk Arcade opens straight in Safari/Chrome!

---

## Key Features
- **4 Ways to Play:**
  - **Host Party / Join Room (LAN):** Embedded Android HTTP + WebSocket server + local QR code.
  - **Pass & Play (1 Phone):** Share one device with a privacy handoff curtain and multi-touch split corners for reflex games.
  - **Play vs Bots (Solo):** Instant offline matches with `Chill / Normal / Smart` bot skill.
- **Warm Tabletop Hub:** Mobile-first `★ Top Picks` tab, 2-column visual tiles, Game Preview & Options sheets, **Party Cup** multi-round tournaments (`3 / 5 / 7` rounds, `+3 / +2 / +1` scoring), and portal-safe modals.
- **Universal Last Move Bar & Activity Logs:** Clear `YOUR TURN` badge on mobile, live Last Move callout across all 77 games, and dual-tab Match/Debug log drawer.
- **Opt-In Offline Audio & Haptics:** Procedural Web Audio synthesis (zero external `.mp3` files), volume slider, silent by default.
- **Stealth / Boss-Key Toggle:** Header eye-off icon (`Esc` on desktop) swaps to a decoy dark-mode build log while keeping the room live.
- **LAN Hardening:** Configurable turn timers, Host AFK auto-act for disconnected players, safe mid-match kick-to-bot conversion, Wake Lock, and `no-store` HTML caching for instant guest updates.

---

## Publishing a New APK Release (Maintainers)

GitHub Actions automatically builds and attaches the `.apk` to **Releases** whenever you push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

You can also run it manually anytime from **Actions → Release Android APK → Run workflow**.

---

## Local Desktop Workflow

```bash
npm install
npm run build
npm run dev:lan
```

- Open `http://localhost:8080` (or the printed LAN URL) across multiple tabs/devices.
- Run checks: `npx tsc --noEmit && npm test && npm run build`

## Build the Android APK Locally

```bash
npm run build:apk
```
*(Runs `npm run build && npx cap sync android && cd android && ./gradlew :app:assembleDebug` — requires `ANDROID_HOME` and JDK 21+.)*
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`
