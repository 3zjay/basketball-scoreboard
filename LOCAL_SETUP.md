# Running the Scoreboard Locally (Windows)

The **Hoop Culture Scoreboard Studio** local server runs a full basketball scoreboard, synchronized shot clock, Optical Bridge camera scanner, and OBS broadcast graphics suite on a Windows PC—with **zero internet required** during games.

For cloud deployments without a local server, use **https://scoreboard.hoopculture.ca** (or see [README.md](./README.md)).

---

## Key Capabilities

- **Desktop Launcher GUI (`ScoreboardLauncher.ps1`)**: Dark-mode Windows Forms console for starting the server, viewing live SSE logs, toggling Mobile Hotspot, and launching screens.
- **Dual HTTP/HTTPS Local Server (`server.js`)**: Serves controls, venue displays, and OBS overlays over **HTTP `:3000`**, and automatically runs **HTTPS `:3001`** (with auto-generated self-signed `key.pem` / `cert.pem` via OpenSSL) for offline phone camera access on `/camera`.
- **Cloudflare Quick Tunnel (`cloudflared`)**: Built-in optional remote tunnel support for wireless court-side tablet access without ngrok.
- **Authoritative Server-Time Shot Clock**: Synchronizes the 24s shot clock across controllers, displays, and overlays using server timestamps (local Node.js server offline; Firebase `.info/serverTimeOffset` + `shotclock/<user>` in cloud mode) with a `100ms` local countdown, zero full-state overwrites, Screen Wake Lock, and `visibilitychange` catch-up.
- **Low-Latency Web Audio Buzzer & Bluetooth Sync**: Uses a pre-decoded `/buzzer.mp3` PCM horn (38ms leading silence trimmed), an inaudible `20 Hz` `-94 dB` Bluetooth speaker Keep-Alive tone, configurable **BT Audio Lead** (`0–500ms`), and hardened dedup/staleness checks to prevent phantom buzzers on load, tap, clock skew, or `game = 0`.
- **Optical Bridge Camera Scanner (`/camera`)**: Streams live pixel-cropped digits with native alpha transparency, per-crop Black/White Invert, multi-cam roles, remote `1280×720` alignment from `/control`, and 8+ hour Marathon Saver Mode. See [AI_SCOREBOARD_GUIDE.md](./AI_SCOREBOARD_GUIDE.md).
- **Replay Buffer Auto-Save**: Triggers instant replay saves on score increases via **OBS Studio WebSocket v5** (port `4455`) and **Streamlabs Desktop** (port `59650`).
- **PWA & Dominant Color Extraction**: Installable operator apps via `manifest.json` and `manifest-shotclock.json` (`sw.js`), plus automatic team primary color extraction from uploaded PNG/JPEG logos.

---

## Requirements & Installation

1. Install [Node.js (LTS)](https://nodejs.org) on your Windows PC.
2. From the repository folder, install dependencies:
   ```bash
   npm install
   ```
   Runtime dependencies used by `server.js`:
   - `ws` — WebSocket client for OBS Studio (v5) and Streamlabs replay triggers
   - `cloudflared` — Cloudflare Quick Tunnel for remote tablet access (replaces legacy ngrok)
   *(Optional)* Install **OpenSSL** if you want `server.js` to auto-generate self-signed certificates (`key.pem` and `cert.pem`) for HTTPS `:3001` offline phone camera scanning.

---

## Starting the Server

### Option 1 — Desktop Launcher GUI (Recommended)
1. Right-click **`ScoreboardLauncher.ps1`** and select **Run with PowerShell**.
2. Click **`START SERVER`**.
3. Monitor live logs in the console panel and click any button to open operator consoles, venue displays, or OBS overlays.

### Option 2 — Console Scripts / CLI
- **PowerShell**: Right-click **`start.ps1`** → **Run with PowerShell**
- **Batch**: Double-click **`start.bat`** (or **`START SCOREBOARD.bat`**)
- **Terminal**:
  ```bash
  node server.js
  ```
  Expected output:
  - `Scoreboard HTTP server running on http://0.0.0.0:3000`
  - `Secure HTTPS server (for phone camera) running on https://0.0.0.0:3001` *(when SSL certs are present)*

> [!TIP]
> All startup scripts resolve paths dynamically (`$PSScriptRoot` / `%~dp0`), so the folder is portable across drives and machines.

---

## Offline Network & Tablet Setup

Connect operator tablets, shot clock phones, and camera phones to the same local network as the host laptop.

1. **Enable Mobile Hotspot**: Click **`ENABLE HOTSPOT`** in `ScoreboardLauncher.ps1` (or enable Windows Mobile Hotspot in Settings).
2. **Connect Devices**: Join your iPad, Android tablet, or phone to the laptop hotspot or dedicated gym router.
3. **Open the Control Board**: Use the host IP shown in the Launcher (for example, `http://192.168.137.1:3000`):
   - **Main Control Board**: `http://<HOST_IP>:3000/control?user=court_1`
   - **LAN Launcher**: `http://<HOST_IP>:3000/launcher`
   - **Shot Clock Controller**: `http://<HOST_IP>:3000/shotclock?user=court_1`
   - **Optical Bridge Camera Scanner (HTTPS required on mobile)**: `https://<HOST_IP>:3001/camera?user=court_1`
     Accept the self-signed certificate warning once on the phone browser to grant camera access offline.
4. **Install as a PWA (Optional)**:
   - On iOS Safari, tap **Share** → **Add to Home Screen**.
   - `/shotclock` uses `manifest-shotclock.json` for a dedicated fullscreen Shot Clock icon and keeps the screen awake via the Screen Wake Lock API.

---

## Screens & Routes

Use `?user=<session>` on every route to isolate concurrent courts (default: `default`). Replace `http://localhost:3000` with `https://scoreboard.hoopculture.ca` when running in cloud mode.

### Portal & Controls

| Screen | Route | Recommended Device / Usage |
| :--- | :--- | :--- |
| **Landing Hub** | `/` *(or `/landing`)* | Public entry page, navigation hub, and session launcher |
| **Scoreboard Control Board** | `/control` | Primary laptop/tablet operator console (scores, clocks, fouls, logos, Remote Aligner, BT Sync toggle) |
| **LAN Launcher** | `/launcher` | Local network links, QR codes, and multi-screen launcher |
| **Shot Clock Controller** | `/shotclock` | Dedicated phone/tablet (`manifest-shotclock.json`); includes Period selector (`1ST`–`4TH`, `OT`, `2OT`, Next Period), BT Keep-Alive toggle, and BT Audio Lead slider (`0–500ms`) |
| **Optical Bridge Scanner** | `/camera` | Phone camera streaming cropped digits (use `https://<HOST_IP>:3001/camera` locally) |
| **Admin Panel** | `/admin` | Operator whitelist management (cloud mode; super-admin access) |
| **Login** | `/login` | Google Sign-In screen for cloud operator sessions |

### Venue Displays

| Screen | Route | Recommended Device / Usage |
| :--- | :--- | :--- |
| **Venue Display 1** | `/display` | Secondary monitor or gym projector (primary theme) |
| **Venue Display 2** | `/display2` | Secondary monitor or gym projector (alternate theme) |
| **Shot Clock Display** | `/shotclock-display` | Court-side shot clock monitor; includes BT Audio Lead pill (`0–500ms`) and Web Audio horn |

### Broadcast Scorebug Overlays (OBS Browser Sources)

| Overlay | Route | Notes |
| :--- | :--- | :--- |
| **Stadium Pill Bug** | `/scripps` | Cloud aliases on Vercel: `/scripps-overlay`, `/overlay3`, `/pill` |
| **NBC NBA Network Bug** | `/nbc` | Network-style lower broadcast bug |
| **NBA Bar V2** | `/nbaoverlay2` | Updated floating scoreboard bar |
| **NBA Bar V1** | `/nbaoverlay` | Classic floating scoreboard bar |
| **Minimal Fullscreen Bar** | `/fullscreen` *(or `/overlay`)* | Fullscreen graphic / bottom broadcast bar |

### Standalone Transparent Camera Frames

| Camera Frame | Route | Style |
| :--- | :--- | :--- |
| **Camera Frame 1** | `/cam1` | Fire & Steel Arena Pro |
| **Camera Frame 2** | `/cam2` | Stadium Pill Chrome & Gold (matches `/scripps`) |
| **Camera Frame 3** | `/cam3` | Network Gold & Crimson |
| **Camera Frame 4** | `/cam4` | Hardwood Street & Ember |
| **Camera Frame 5** | `/cam5` | Minimalist Pro Viewfinder |
| **5-Style Gallery** | `/frontcam?gallery=1` | Side-by-side preview of all 5 transparent frames (alias `/front-cam`) |

Useful camera frame query parameters: `?aspect=16:9|4:3|1:1|9:16`, `?fit=full`, `?pos=br|bl|tr|tl`, `?top=`, `?bottom=`, `?sub=`, `?mirror=1`, `?labels=0`, `?preview=1`, `?webcam=1`. Press `1–5` (style), `G` (gallery), `F` (fit full), or `H` (toggle HUD).

---

## Shot Clock, Web Audio Buzzer & Bluetooth PA Sync

When routing game or shot clock buzzer audio through a Bluetooth PA speaker, standard Bluetooth codecs introduce buffering delay and idle sleep clipping.

1. **Activate Audio Once**: Tap the screen on `/shotclock`, `/shotclock-display`, or `/control` after loading to unlock the Web Audio context and pre-decode `/buzzer.mp3` PCM (38ms leading silence trimmed).
2. **BT Keep-Alive (`20 Hz`, `-94 dB`)**: Enabled by default on `/shotclock` (toggleable via **BT Keep-Alive**). Keeps Bluetooth PA speakers awake so the start of the horn is never clipped after quiet possessions.
3. **BT Audio Lead (`0–500ms`)**: Pre-fires the shot clock horn early to compensate for wireless latency:
   - Slider (`0–500ms`, `25ms` steps) on **`/shotclock`**
   - Clickable pill on **`/shotclock-display`**
   - Toggle button on **`/control`**
   - URL parameter on any of those routes: **`?btlead=200`** (for example, `http://localhost:3000/shotclock-display?btlead=200`)
4. **Hardened Buzz Logic**: Timestamp-based deduplication and staleness checks prevent phantom horns on page load, manual taps, device clock skew, or when the game clock is already at `0`.

---

## OBS Studio Integration

1. Under **Sources**, click **`+`** → **Browser**.
2. Enter the local URL (e.g., `http://localhost:3000/scripps?user=court_1` or `http://localhost:3000/cam2?aspect=9:16&pos=br`).
3. Set **Width** to `1920` and **Height** to `1080` (matching your canvas resolution).
4. Leave Custom CSS empty; all overlays and camera frames render with native transparent backgrounds.

> [!IMPORTANT]
> **Recommended Hardware Encoder**: In **OBS Settings → Output**, set **Video Encoder** to **`Intel QSV H.264`** (or Apple Silicon hardware H.264 on Mac) to keep CPU usage low alongside Node.js.

### Local Replay Buffer Auto-Save (Optional)
- **OBS Studio (WebSocket v5)**: Enable WebSocket server on port `4455`, set `OBS_PORT` / `OBS_PASSWORD` environment variables if password-protected, and start the OBS Replay Buffer.
- **Streamlabs Desktop**: Set `STREAMLABS_TOKEN` environment variable (or update `server.js`) and start the Streamlabs Replay Buffer.

---

## Operator Keyboard Shortcuts

Active on `/control` whenever focus is outside text inputs:

| Key | Home (Left) | Away (Right) |
| :--- | :--- | :--- |
| **Score +1** | <kbd>Q</kbd> | <kbd>U</kbd> |
| **Score +2** | <kbd>W</kbd> | <kbd>I</kbd> |
| **Score +3** | <kbd>E</kbd> | <kbd>O</kbd> |
| **Score -1** | <kbd>A</kbd> | <kbd>J</kbd> |
| **Score -2** | <kbd>S</kbd> | <kbd>K</kbd> |
| **Manual Buzzer** | <kbd>B</kbd> | — |

| Key | Clock Action |
| :--- | :--- |
| <kbd>Spacebar</kbd> | Start / Pause Game Clock |
| <kbd>Enter</kbd> | Start / Pause Shot Clock |
| <kbd>R</kbd> | Reset Shot Clock to **24** seconds |
| <kbd>T</kbd> | Reset Shot Clock to **14** seconds |

---

## Troubleshooting

- **Phone camera blocked on `/camera` locally**: Mobile browsers require HTTPS for `getUserMedia`. Use `https://<HOST_IP>:3001/camera` instead of `:3000`. If port `3001` is not listening, install OpenSSL or generate `key.pem` and `cert.pem` in the repo root and restart `node server.js`:
  ```bash
  openssl req -nodes -new -x509 -keyout key.pem -out cert.pem -days 365 -subj "/CN=localhost"
  ```
- **Tablets cannot connect**: Allow Node.js through Windows Firewall on **Private** networks when prompted.
- **Cloudflare Quick Tunnel instead of LAN IP**: Launch the tunnel from the server UI/launcher (`cloudflared`) when Wi-Fi client isolation blocks peer-to-peer LAN traffic.
- **Laptop sleeps mid-game**: Set **Control Panel → Power Options → Choose what closing the lid does** to **Do nothing** while plugged in.
