# Stadium Scoreboard Setup Guide: Dual-Monitor & Docking Station

This guide covers setting up the **Hoop Culture Scoreboard Studio** with a **USB-C Docking Station** driving two venue displays (Venue Scoreboard + Shot Clock), an **OBS Studio** broadcast stream, wireless tablet/phone controls, and optional **Optical Bridge** camera sync.

---

## 1. System Architecture Diagram

![Docking Station System Architecture](/docking_station_wifi_setup_diagram.jpg)

---

## 2. Hardware Connections

1. **Docking Station**: Connect the main **USB-C cable** from the docking station to your laptop.
2. **Monitor 1 (Venue Scoreboard)**: Connect HDMI from the docking station to the primary spectator scoreboard screen or projector.
3. **Monitor 2 (Player Shot Clock)**: Connect a second HDMI/DisplayPort cable from the docking station to the court-side shot clock monitor.
4. **Capture Card (Optional)**: Plug your HDMI-to-USB camera capture card into the docking station for OBS live video.
5. **Network**: Connect via Ethernet (recommended) or gym Wi-Fi. For zero-internet gyms, use your laptop Mobile Hotspot.

---

## 3. Software Configuration

### Step 1: Extend Displays (Do Not Mirror)
- **macOS**: **System Settings → Displays → Arrange...** — configure both external monitors as **Extended Displays**.
- **Windows**: **Settings → System → Display** — set multiple displays to **Extend these displays**.

### Step 2: Start Local Server (or Use Cloud Mode)
- **Cloud Mode**: Skip local server setup and use **`https://scoreboard.hoopculture.ca`** (append `?user=<session>` to every URL).
- **Local Server Mode**: Run **`ScoreboardLauncher.ps1`** (Windows), **`start.bat`**, or `node server.js`:
  - **HTTP `:3000`** serves controls, venue displays, and OBS overlays.
  - **HTTPS `:3001`** serves `/camera` securely with auto-generated self-signed SSL certs for offline mobile camera access.

### Step 3: Open and Position Venue Displays
Drag each window to its assigned monitor and enter fullscreen (`Ctrl + Cmd + F` on macOS, `F11` on Windows). Replace `http://localhost:3000` with `https://scoreboard.hoopculture.ca` when operating in cloud mode.

| Monitor | URL | Notes |
| :--- | :--- | :--- |
| **Monitor 1 (Venue Scoreboard)** | `http://localhost:3000/display` *(or `/display2`)* | Primary or alternate gym scoreboard layout |
| **Monitor 2 (Shot Clock)** | `http://localhost:3000/shotclock-display` | Authoritative server-time shot clock with clickable **BT Audio Lead** pill (`0–500ms`) |

### Step 4: Configure OBS Studio Overlays
1. Launch **OBS Studio** on your laptop display and add your camera capture source.
2. Add a **Browser Source** (`1920×1080`) above the camera layer using any scorebug route:
   - **`/scripps`** — Stadium Pill Chrome & Gold *(Vercel aliases: `/scripps-overlay`, `/overlay3`, `/pill`)*
   - **`/nbc`** — NBC NBA Network Bug
   - **`/nbaoverlay2`** — NBA Bar V2
   - **`/nbaoverlay`** — NBA Bar V1
   - **`/fullscreen`** — Minimal Fullscreen Bar
3. *(Optional)* Add a standalone transparent front-cam frame above your talent/commentary camera: **`/cam1`–`/cam5`** (preview all 5 at **`/frontcam?gallery=1`**). Add `?aspect=9:16` for vertical cams or `?fit=full` to fill the OBS source bounds.
4. Confirm OBS Replay Buffer is started if using automatic score-triggered replay saves (WebSocket v5, port `4455`).

### Step 5: Connect Court-Side Tablets & Shot Clock Phone
- **Direct Cloud Session (Recommended on Wi-Fi/LTE)**:
  - Main Control Board: **`https://scoreboard.hoopculture.ca/control?user=court_1`**
  - Shot Clock Operator: **`https://scoreboard.hoopculture.ca/shotclock?user=court_1`**
- **Offline Local Mode**:
  - Same LAN/Hotspot: **`http://<HOST_IP>:3000/control?user=court_1`** and **`/shotclock?user=court_1`**
  - Remote Access (replaces legacy ngrok): Start **Cloudflare Quick Tunnel (`cloudflared`)** and open the provided `https://*.trycloudflare.com/control?user=court_1` URL.

### Step 6: Bluetooth PA Speaker Sync (Keep-Alive & Lead Offset)
For instant, unclipped horn playback on Bluetooth PA speakers:
1. Tap the display/controller once after page load to arm the pre-decoded Web Audio `/buzzer.mp3` PCM horn (38ms leading silence trimmed).
2. Keep **BT Keep-Alive (`20 Hz`, `-94 dB`)** toggled **ON** in `/shotclock` so wireless speakers stay awake during silent play.
3. If the speaker lags visually behind `0.0`, configure **BT Audio Lead** (`0–500ms`):
   - Slider on **`/shotclock`**
   - Clickable pill on **`/shotclock-display`**
   - Toggle on **`/control`**
   - Query parameter shortcut: **`?btlead=200`** (e.g., `http://localhost:3000/shotclock-display?btlead=200`)

### Step 7: Optional Physical Scoreboard Sync (Optical Bridge)
To stream real LED digits from a physical gym scoreboard into your overlays with native alpha transparency (no Tesseract OCR required):
1. Mount a smartphone facing the scoreboard and open **`https://scoreboard.hoopculture.ca/camera?user=court_1`** (cloud) or **`https://<HOST_IP>:3001/camera?user=court_1`** (offline HTTPS).
2. Assign a Multi-Cam Role (**All-in-One**, **Cam 1 Main Board**, or **Cam 2 Dedicated Shot Clock**).
3. Align crops remotely at `1280×720` from **`/control`** (adjust **Invert Black/White** per crop if needed) and turn on **Saver Mode** for 8+ hour tournament days. See [AI_SCOREBOARD_GUIDE.md](./AI_SCOREBOARD_GUIDE.md).
