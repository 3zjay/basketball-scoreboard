# Gym Operator's Quick Start Guide (Dual-Monitor Setup)

Get the Hoop Culture Scoreboard, dual venue displays, wireless shot clock, and OBS stream running in under 2 minutes.

---

## 1. Quick Start Visual Infographic

![Operator Setup Guide](/clean_gym_operator_guide.jpg)

---

## 2. Game-Day Step-by-Step

### Step 1: Connect the Docking Station
1. Plug the **USB-C Docking Station** into your laptop.
2. Verify both extended displays are active:
   - **Monitor 1 (Venue Scoreboard)**: Main display facing spectators.
   - **Monitor 2 (Shot Clock)**: Dedicated court-side shot clock monitor.

### Step 2: Launch the Server or Cloud Session
- **Cloud Mode (Fastest)**: No server install required—open **`https://scoreboard.hoopculture.ca/control?user=court_1`**.
- **Offline Local Mode**: Start **`ScoreboardLauncher.ps1`** (Windows) or run `node server.js`. The server opens **HTTP `:3000`** for displays/OBS and **HTTPS `:3001`** for offline phone cameras.

### Step 3: Open Venue Displays & OBS Studio
1. Open the displays in Chrome/Edge and move them to the extended monitors in fullscreen (`Ctrl + Cmd + F` on macOS, `F11` on Windows):
   - **Monitor 1**: `http://localhost:3000/display` *(or `/display2` / `/fullscreen`)*
   - **Monitor 2**: `http://localhost:3000/shotclock-display`
   *(Replace `http://localhost:3000` with `https://scoreboard.hoopculture.ca` for cloud mode and append `?user=court_1`.)*
2. Open **OBS Studio** and load your Browser Source overlay:
   - Scorebugs: `/scripps`, `/nbc`, `/nbaoverlay2`, `/nbaoverlay`, or `/fullscreen`
   - Optional camera frames: `/cam1`–`/cam5` (preview all 5 at `/frontcam?gallery=1`)

### Step 4: Connect Operator Tablets & Shot Clock Phone
Choose whichever connection matches your gym:

1. **Direct Cloud Session (Recommended when gym Wi-Fi/LTE works)**
   - **Main Controller**: `https://scoreboard.hoopculture.ca/control?user=court_1`
   - **Shot Clock Phone**: `https://scoreboard.hoopculture.ca/shotclock?user=court_1`
2. **Offline LAN or Cloudflare Quick Tunnel (`cloudflared`)**
   - On the same Wi-Fi/Hotspot: `http://<HOST_IP>:3000/control?user=court_1`
   - For remote access without LAN peering: start the **Cloudflare Quick Tunnel (`cloudflared`)** from the launcher/server and open the generated `https://*.trycloudflare.com/control?user=court_1` link.

### Step 5: Shot Clock & Bluetooth PA Speaker Tips
On **`/shotclock`** (installable via **Add to Home Screen** using `manifest-shotclock.json`):
- Use the **Period Selector** (`1ST–4TH`, `OT`, `2OT`, **Next Period**) to advance quarters right from the shot clock phone.
- **Screen Wake Lock** keeps the phone awake automatically during active games.
- **If using a Bluetooth PA speaker**:
  1. Tap the screen once after loading to arm the low-latency Web Audio horn (`/buzzer.mp3` PCM, 38ms leading silence trimmed).
  2. Leave **BT Keep-Alive (`20 Hz`, `-94 dB`)** set to **ON** so the speaker never clips the start of the horn after idle time.
  3. Adjust **BT Audio Lead** (`0–500ms`) if the speaker lags behind `0.0` (slider on `/shotclock`, pill on `/shotclock-display`, toggle on `/control`, or append `?btlead=200` to the URL).

### Step 6: Optional Optical Bridge Tripod Phone Setup
To pull live digits from a physical gym scoreboard directly into your broadcast overlays with alpha transparency:
1. Mount a spare smartphone on a tripod facing the gym scoreboard and plug it into power.
2. Open:
   - **Cloud**: `https://scoreboard.hoopculture.ca/camera?user=court_1`
   - **Offline Local**: `https://<HOST_IP>:3001/camera?user=court_1` *(accept the self-signed cert prompt once)*
3. Pick the role (**All-in-One**, **Cam 1 Main Board**, or **Cam 2 Dedicated Shot Clock**).
4. Align crops on the phone or via the **`1280×720` Remote Aligner** on `/control` (use **Invert Black/White** per crop if needed), start streaming, and tap **Saver Mode** for 8+ hour tournament days.

---

## 3. Live Game Control Reference

- **Scores**: Tap `+1 / +2 / +3` and `-1 / -2` on `/control` (or use `Q/W/E/A/S` Home, `U/I/O/J/K` Away).
- **Game Clock**: Start/Pause (`Spacebar` on laptop).
- **Shot Clock**: Start/Pause (`Enter`), Reset **24s** (`R`), Reset **14s** (`T`)—synced via authoritative server time across all screens.
- **Manual Buzzer**: Tap Buzzer (or press `B`).
