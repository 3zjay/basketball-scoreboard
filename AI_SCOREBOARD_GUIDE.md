# Hoop Culture Optical Bridge Scanner Guide

The **Optical Bridge** (`/camera`) captures live pixel-cropped feeds of a physical gymnasium scoreboard directly from a smartphone browser and streams them into your Hoop Culture broadcast overlays with **100% native alpha transparency**—replacing legacy Tesseract OCR digit guessing.

Because overlays render the actual physical LED segments rather than guessed text, there are zero misread digits, zero flicker artifacts, and zero software installations required on the scanning phone.

---

## How Optical Bridge Works

1. A smartphone mounted on a tripod faces the physical gym scoreboard and opens **`/camera`**.
2. The browser captures clean rectangular crops for each enabled region (game clock, home score, away score, period, and optionally shot clock).
3. Background pixels are keyed out cleanly with **native alpha transparency** and optional **per-crop Black/White Invert** so LED digits float sharply inside broadcast overlays.
4. Cropped frames stream in real time (~12.5 FPS):
   - **Cloud Mode (Firebase RTDB)**: `https://scoreboard.hoopculture.ca/camera?user=<session>`
   - **Offline Local Mode (HTTPS `:3001`)**: `https://<HOST_IP>:3001/camera?user=<session>`

> [!IMPORTANT]
> Mobile browsers require a secure **HTTPS** context to access the rear camera. In offline local mode, `server.js` automatically generates self-signed SSL certificates (`key.pem` and `cert.pem`, when OpenSSL is available) and serves HTTPS on **port `3001`** specifically for `/camera`. Accept the certificate warning once on the phone browser to unlock the camera.

---

## Multi-Cam Roles

Assign each scanning phone a role depending on your gym layout:

| Role | What It Captures | Best Used For |
| :--- | :--- | :--- |
| **All-in-One** | Game clock, home score, away score, period, and shot clock (when visible) | Small gyms where one tripod sees the main board and shot clock together |
| **Cam 1 — Main Board** | Game clock, home score, away score, period, plus optional shot clock crop | Standard setups pairing a main board phone with either a digital shot clock or a second camera |
| **Cam 2 — Dedicated Shot Clock** | Shot clock crop only | Gyms where the shot clock is mounted above the backboard out of view of the main board |

Select the device role directly inside `/camera` before saving and starting the stream.

---

## Quick Setup (Phone + Control Board)

### Step 1 — Launch `/camera` on the Tripod Phone
1. Mount the smartphone steadily on a tripod aimed squarely at the physical scoreboard.
2. Open the Optical Bridge URL:
   - **Cloud**: `https://scoreboard.hoopculture.ca/camera?user=<session>`
   - **Local Offline**: `https://<HOST_IP>:3001/camera?user=<session>`
3. Grant camera permission and select the **Multi-Cam Role** (`All-in-One`, `Cam 1 Main Board`, or `Cam 2 Dedicated Shot Clock`).

### Step 2 — Align Crops (On-Phone or Remote `1280×720`)
You can align crop boxes either directly on the tripod phone or remotely from the scorer's table:

- **On-Phone**: Drag and resize each crop box around the physical LED digits, then toggle **Invert Black/White** per crop if a board uses dark-on-light or unusually bright backgrounds.
- **Remote Alignment from `/control` (`1280×720`)**:
  1. Open `/control?user=<session>` on the operator laptop or tablet.
  2. Open **Optical Scanner Remote Alignment** to view a live `1280×720` preview from any connected camera role.
  3. Switch between **Cam 1** and **Cam 2**, drag/resize crops precisely from the table, and adjust **Invert Black/White** per crop—changes push straight to the phone without touching the tripod.

### Step 3 — Enable Live Stream & Saver Mode
1. Start streaming on `/camera`. Live alpha-transparent crops appear in connected broadcast overlays (`/scripps`, `/nbc`, `/nbaoverlay2`, `/nbaoverlay`, `/fullscreen`) and displays when AI/Optical Sync is enabled on `/control`.
2. Tap **Saver Mode** on `/camera` for **8+ Hr Marathon Saver Mode**—dims/hides the phone video preview and UI chrome while continuing to stream crops, drastically reducing screen heat and battery drain across full tournament days.

---

## Per-Crop Black/White Invert

Each crop box stores its own independent invert setting (`invertStates`), persisted locally and synced with Remote Alignment:

- **Invert OFF (default)**: Standard bright LED digits on a dark scoreboard housing.
- **Invert ON**: Flips luminance per crop so high-contrast dark digits on backlit panels become crisp white digits over pure transparency.

Because invert is **per-crop**, you can invert an amber/white shot clock without affecting red/green game clock and score crops on the same board.

---

## Best Practices for 8+ Hour Tournament Days

- **Power**: Plug the scanning phone into a wall outlet or 20,000 mAh PD power bank.
- **8+ Hr Marathon Saver Mode**: Always enable **Saver Mode** once alignment is verified to keep the OLED/LCD cool and prevent thermal dimming.
- **Lock Exposure & Focus**: Tap the scoreboard on the phone view and avoid backlighting from gym windows or spotlights directly behind the board.
- **Manual Redundancy**: If a referee or spectator temporarily blocks the lens, toggle Optical Sync OFF from `/control` to fall back immediately to manual digits or the authoritative `/shotclock` timer.
- **HTTPS Offline Cert**: If `https://<HOST_IP>:3001` does not respond locally, generate certs manually in the repo root and restart `node server.js`:
  ```bash
  openssl req -nodes -new -x509 -keyout key.pem -out cert.pem -days 365 -subj "/CN=localhost"
  ```

---

## Local HTTP Endpoints (Optical Bridge)

`server.js` accepts camera payloads on both:
- `POST /api/stream?user=<session>` — primary Optical Bridge crop stream endpoint
- `POST /api/ocr?user=<session>` — compatible feed endpoint used by external webhooks

---

## Optional External Integration — ScoreSight Webhook

If you prefer using a laptop with a USB webcam/capture card and external OCR instead of the mobile Optical Bridge, [ScoreSight](https://github.com/royshil/scoresight) can push JSON payloads directly to this system:

1. Crop regions named `clock`, `homeScore`, `awayScore`, `period`, and optionally `shotClock`.
2. In ScoreSight's **API** tab, enable **"Send out API requests to external services"** with format **`JSON (Full)`**:
   - **Local Mode (`POST`)**: `http://localhost:3000/api/ocr?user=<session>`
   - **Cloud RTDB (`PUT`)**: `https://hoop-culture-scoreboard-default-rtdb.firebaseio.com/ocr/<session>.json`
3. Enable **AI Sync** in `/control`.
