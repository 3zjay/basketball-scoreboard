# Hoop Culture Scoreboard Studio v2.5

Production-grade basketball scoreboard, authoritative shot clock, Optical Bridge camera scanner, and OBS broadcast graphics suite for the Hoop Culture Network.

- **Production URL**: [https://scoreboard.hoopculture.ca](https://scoreboard.hoopculture.ca)
- **Local Server**: `http://localhost:3000` (HTTP) and `https://localhost:3001` (HTTPS for offline phone camera)

---

## Core Architecture & Features

- **Tri-Mode Redundancy**:
  - **Offline Local Mode (`server.js`)**: Node.js HTTP (`:3000`) + HTTPS (`:3001`) server with SSE real-time syncing and Windows Mobile Hotspot support.
  - **Serverless Cloud (`scoreboard.hoopculture.ca`)**: Static hosting on Vercel backed by **Firebase Realtime Database** for cross-venue sync and **`BroadcastChannel`** (`0–1ms`) for same-device tabs/OBS sources.
  - **Full-Stack Cloud**: Deploy `node server.js` to any Node.js host for persistent SSE + server clock ownership.
- **Authoritative Server-Time 24s Shot Clock (`shotclock/<user>`)**: Syncs across all controllers, venue displays, and broadcast overlays via Firebase `.info/serverTimeOffset` with a `100ms` local countdown—eliminating `647KB` full-state overwrites and leader freezes. Includes **Screen Wake Lock**, `visibilitychange` catch-up, dedicated PWA manifest (`manifest-shotclock.json`), and **Period selector** (`1ST–4TH`, `OT`, `2OT`, Next Period) on `/shotclock`.
- **Low-Latency Web Audio Buzzer & Bluetooth Audio Sync**: Pre-decoded `/buzzer.mp3` PCM horn (38ms leading silence trimmed), toggleable inaudible `20 Hz` `-94 dB` Bluetooth speaker **Keep-Alive**, configurable **BT Audio Lead** (`0–500ms` via slider on `/shotclock`, pill on `/shotclock-display`, toggle on `/control`, or `?btlead=200`), and hardened buzz dedup/staleness checks eliminating phantom buzzers on load, tap, clock skew, or `game = 0`.
- **Optical Bridge Camera Scanner (`/camera`)**: Live pixel-crop streaming directly into overlays with 100% native alpha transparency (replacing legacy Tesseract OCR digit guessing), per-crop Black/White Invert, Multi-Cam Roles (`All-in-One`, `Cam 1 Main Board`, `Cam 2 Dedicated Shot Clock`), `1280×720` Remote Alignment modal from `/control`, and **8+ Hr Marathon Saver Mode**. See [AI_SCOREBOARD_GUIDE.md](./AI_SCOREBOARD_GUIDE.md).
- **5 Standalone Transparent Camera Overlays (`/cam1`–`/cam5`)**: Transparent OBS camera frame overlays designed to layer above any camera source alongside scorebugs.
- **Automatic Instant Replay Triggers**: Saves active replay buffers automatically whenever a score increases via **OBS Studio WebSocket v5** (port `4455`) and **Streamlabs Desktop** (port `59650`).
- **Cloudflare Quick Tunnel (`cloudflared`)**: Built-in remote access tunnel in local mode (replaces legacy ngrok).
- **Dominant Color Extraction**: Team logos automatically extract brand primary colors and theme overlays in real time.

---

## Quick Start

### Cloud Mode (Zero Install)
1. Open **[https://scoreboard.hoopculture.ca](https://scoreboard.hoopculture.ca)** (Landing Hub).
2. Sign in with an authorized Google account and launch **`/control?user=<session>`**.
3. Super-admins (`admin@hoopculture.ca`) manage authorized operators at **`/admin`**.

### Offline Local Mode (Windows / macOS)
1. Install Node.js (LTS) and run `npm install` (installs `ws` and `cloudflared`).
2. Launch **`ScoreboardLauncher.ps1`** (recommended GUI on Windows), **`start.bat`**, **`start.ps1`**, or `node server.js`.
3. See [LOCAL_SETUP.md](./LOCAL_SETUP.md) for hotspot setup, firewall notes, and HTTPS `:3001` SSL certificates.

---

## Application Routes

Append `?user=<session>` to isolate concurrent courts (default: `default`).

### Portal & Operator Consoles

| Page | Route | Purpose |
| :--- | :--- | :--- |
| **Landing Hub** | `/` *(or `/landing`)* | Entry portal, mode overview, and navigation |
| **Scoreboard Control Board** | `/control` | Full operator console (scores, clocks, fouls, Remote Aligner, BT Sync toggle, logos) |
| **LAN Launcher** | `/launcher` | Local network addresses, QR links, and screen shortcuts |
| **Shot Clock Controller** | `/shotclock` | Dedicated shot clock app (`manifest-shotclock.json`), Period selector (`1ST–4TH`, `OT`, `2OT`, Next Period), BT Keep-Alive, BT Audio Lead slider |
| **Optical Bridge Scanner** | `/camera` | Mobile pixel-crop scanner (`https://<HOST_IP>:3001/camera` offline) |
| **Admin Panel** | `/admin` | Operator Google whitelist console |
| **Login** | `/login` | Operator authentication screen |

### Venue Displays

| Display | Route | Purpose |
| :--- | :--- | :--- |
| **Venue Display 1** | `/display` | Primary gym monitor / projector scoreboard |
| **Venue Display 2** | `/display2` | Alternate theme gym monitor / projector scoreboard |
| **Shot Clock Display** | `/shotclock-display` | Dedicated court-side shot clock monitor with BT Audio Lead pill (`0–500ms`) |

---

## OBS Browser Source Overlays

Add each URL in OBS as a **Browser Source** (`1920×1080`). All overlays use native alpha transparency.

### Scorebugs (5 Styles)

| Scorebug | Route | Aliases | Description |
| :--- | :--- | :--- | :--- |
| **Stadium Pill Bug** | `/scripps` | `/scripps-overlay`, `/overlay3`, `/pill` *(Vercel)* | Rounded chrome & gold stadium pill scorebug |
| **NBC NBA Network Bug** | `/nbc` | — | Network-style lower broadcast scorebug |
| **NBA Bar V2** | `/nbaoverlay2` | — | Modern floating NBA bar scorebug |
| **NBA Bar V1** | `/nbaoverlay` | — | Classic floating NBA bar scorebug |
| **Minimal Fullscreen Bar** | `/fullscreen` | `/overlay` | Minimal fullscreen broadcast graphic / bar |

### Standalone Transparent Camera Frames (5 Styles)

| Frame | Route | Style Name |
| :--- | :--- | :--- |
| **Cam Frame 1** | `/cam1` | Fire & Steel Arena Pro |
| **Cam Frame 2** | `/cam2` | Stadium Pill Chrome & Gold (matches `/scripps`) |
| **Cam Frame 3** | `/cam3` | Network Gold & Crimson |
| **Cam Frame 4** | `/cam4` | Hardwood Street & Ember |
| **Cam Frame 5** | `/cam5` | Minimalist Pro Viewfinder |
| **5-Style Gallery** | `/frontcam?gallery=1` | Side-by-side preview of all 5 frames (alias `/front-cam`) |

#### Camera Frame Hotkeys & Query Parameters

| Hotkey | Action |
| :--- | :--- |
| <kbd>1</kbd>–<kbd>5</kbd> | Switch frame style live |
| <kbd>G</kbd> | Toggle 5-style gallery view |
| <kbd>F</kbd> | Toggle Full OBS Source Bounds (`?fit=full`) |
| <kbd>H</kbd> | Show / hide customization HUD |

| Query Parameter | Example | Effect |
| :--- | :--- | :--- |
| `aspect` | `?aspect=9:16` | Frame ratio (`16:9`, `4:3`, `1:1`, `9:16`) |
| `fit` | `?fit=full` | Fill entire OBS Browser Source bounds |
| `pos` | `?pos=br` | Corner anchor (`br`, `bl`, `tr`, `tl`) |
| `top` | `?top=COURTSIDE%20CAM` | Top camera label text |
| `bottom` | `?bottom=HOOP%20CULTURE` | Primary bottom nameplate text |
| `sub` | `?sub=LIVE%20BROADCAST` | Secondary sub-tag text |
| `mirror` | `?mirror=1` | Mirror browser webcam preview (selfie flip) |
| `labels` | `?labels=0` | Hide bottom nameplate bar |

---

## Operator Keyboard Shortcuts (`/control`)

Deactivated automatically while typing in text inputs:

| Key | Home (Left) | Away (Right) |
| :--- | :--- | :--- |
| **Score +1** | <kbd>Q</kbd> | <kbd>U</kbd> |
| **Score +2** | <kbd>W</kbd> | <kbd>I</kbd> |
| **Score +3** | <kbd>E</kbd> | <kbd>O</kbd> |
| **Score -1** | <kbd>A</kbd> | <kbd>J</kbd> |
| **Score -2** | <kbd>S</kbd> | <kbd>K</kbd> |
| **Buzzer** | <kbd>B</kbd> | — |

| Key | Clock Action |
| :--- | :--- |
| <kbd>Spacebar</kbd> | Start / Pause Game Clock |
| <kbd>Enter</kbd> | Start / Pause Shot Clock |
| <kbd>R</kbd> | Reset Shot Clock to **24** seconds |
| <kbd>T</kbd> | Reset Shot Clock to **14** seconds |

---

## Replay Automation (OBS Studio & Streamlabs)

Whenever a score increases on `/control` (or via incoming updates), `server.js` automatically fires a replay buffer save request:

1. **OBS Studio (WebSocket v5)**:
   - Enable **Tools → WebSocket Server Settings** (default port `4455`).
   - Optionally set environment variables `OBS_PORT` and `OBS_PASSWORD`.
   - Start the **Replay Buffer** in OBS.
2. **Streamlabs Desktop**:
   - Copy your token from **Settings → Remote Control → Show Details**.
   - Set environment variable `STREAMLABS_TOKEN` (or configure `server.js`).
   - Start the **Replay Buffer** in Streamlabs.

Restart `node server.js` and look for `Connected & Authenticated to OBS Studio Replay Buffer!` or `Connected & Authenticated to Streamlabs Replay Buffer!`.

---

## Documentation Index

- [LOCAL_SETUP.md](./LOCAL_SETUP.md) — Local Windows server, hotspot, HTTPS `:3001`, Cloudflare tunnel, and BT audio setup
- [AI_SCOREBOARD_GUIDE.md](./AI_SCOREBOARD_GUIDE.md) — Optical Bridge camera scanner, Multi-Cam Roles, `1280×720` Remote Alignment, Saver Mode
- [quick_start_operator_guide.md](./quick_start_operator_guide.md) — Fast game-day operator checklist
- [docking_station_operator_guide.md](./docking_station_operator_guide.md) — Dual-monitor USB-C docking station setup
