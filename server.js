const http = require('http');
const fs   = require('fs');
const path = require('path');
const WebSocket = require('ws');
const crypto = require('crypto');

// --- Streamlabs Replay Buffer Integration ---
const STREAMLABS_TOKEN = process.env.STREAMLABS_TOKEN || '8183a35b168a986def8938bbfc456a988453c';
let streamlabsSocket = null;
let streamlabsAuth = false;

function connectToStreamlabs() {
  if (STREAMLABS_TOKEN === 'YOUR_API_TOKEN_HERE' || !STREAMLABS_TOKEN) {
    console.log('⚠️ Streamlabs API Token is not set. Auto-save replays for Streamlabs will be disabled.');
    return;
  }
  
  streamlabsSocket = new WebSocket('ws://127.0.0.1:59650/api/websocket');

  streamlabsSocket.on('open', () => {
    streamlabsSocket.send(JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "auth",
      params: {
        resource: "TcpServerService",
        args: [STREAMLABS_TOKEN]
      }
    }));
  });

  streamlabsSocket.on('message', (data) => {
    try {
      const res = JSON.parse(data);
      if (res.id === 1 && res.result === true) {
        streamlabsAuth = true;
        console.log('✅ Connected & Authenticated to Streamlabs Replay Buffer!');
      }
    } catch (e) {}
  });

  streamlabsSocket.on('close', () => {
    streamlabsAuth = false;
    setTimeout(connectToStreamlabs, 5000);
  });
  
  streamlabsSocket.on('error', () => {});
}

// --- OBS Studio Replay Buffer Integration (obs-websocket v5) ---
const OBS_PORT = process.env.OBS_PORT || 4455;
const OBS_PASSWORD = process.env.OBS_PASSWORD || '';
let obsSocket = null;
let obsAuth = false;

function generateAuthResponse(password, salt, challenge) {
  const sha256 = (data) => crypto.createHash('sha256').update(data).digest('base64');
  const secret = sha256(password + salt);
  return sha256(secret + challenge);
}

function connectToOBS() {
  obsSocket = new WebSocket(`ws://127.0.0.1:${OBS_PORT}`);

  obsSocket.on('open', () => {
    // Wait for the hello message op:0
  });

  obsSocket.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      const op = msg.op;

      if (op === 0) { // Hello
        const handshake = {
          op: 1,
          d: {
            rpcVersion: 1,
            eventSubscriptions: 0
          }
        };

        const auth = msg.d.authentication;
        if (auth) {
          if (OBS_PASSWORD) {
            handshake.d.authentication = generateAuthResponse(OBS_PASSWORD, auth.salt, auth.challenge);
          } else {
            console.log('⚠️ OBS WebSocket requires a password, but OBS_PASSWORD is not set. Replay triggers via OBS will fail.');
            return;
          }
        }

        obsSocket.send(JSON.stringify(handshake));
      } else if (op === 2) { // Identified
        obsAuth = true;
        console.log('✅ Connected & Authenticated to OBS Studio Replay Buffer!');
      }
    } catch (e) {}
  });

  obsSocket.on('close', () => {
    obsAuth = false;
    setTimeout(connectToOBS, 5000);
  });

  obsSocket.on('error', () => {});
}

function triggerSaveReplay() {
  // 1. Trigger Streamlabs
  if (streamlabsSocket && streamlabsAuth) {
    streamlabsSocket.send(JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "saveReplay",
      params: {
        resource: "StreamingService"
      }
    }));
    console.log('📡 Sent Replay Buffer Save Request to Streamlabs!');
  }

  // 2. Trigger OBS Studio
  if (obsSocket && obsAuth) {
    obsSocket.send(JSON.stringify({
      op: 6,
      d: {
        requestType: "SaveReplayBuffer",
        requestId: "scoreboard-replay-trigger"
      }
    }));
    console.log('📡 Sent Replay Buffer Save Request to OBS Studio!');
  }
}

connectToStreamlabs();
connectToOBS();
// --------------------------------------------

let cloudflared = null;
try {
  cloudflared = require('cloudflared');
} catch (e) {
  console.log('cloudflared library is not installed or failed to load. Sharing will be disabled.');
}
let activeTunnel = null;
let activeTunnelUrl = '';

const PORT = process.env.PORT || 3000;

let states = {}; // userEmail -> state
let logos = {}; // userEmail -> { home: null, away: null }
const streamCache = {}; // userEmail -> { gameClockStream, homeScoreStream, ... }
let sseClients = {}; // userEmail -> [res, res, ...]
let gameTimers = {}; // userEmail -> interval
let shotTimers = {}; // userEmail -> interval

function getServerShotRemainingMs(st) {
  if (st.shotRunning && st.shotEndAt != null) {
    return Math.max(0, st.shotEndAt - Date.now());
  }
  if (st.shotRemainingMs != null) return Math.max(0, st.shotRemainingMs);
  return Math.max(0, (st.shotSeconds != null ? st.shotSeconds : 24) * 1000);
}

function getOrCreateUser(user) {
  const u = user || 'default';
  if (!states[u]) {
    states[u] = {
      homeScore: 0, awayScore: 0,
      homeFouls: 0, awayFouls: 0,
      homeAbbr: 'HOME', awayAbbr: 'AWAY',
      homeRecord: '0-0', awayRecord: '0-0',
      homeColor: '#f5c842', awayColor: '#c8102e',
      homeLogo: null, awayLogo: null,
      quarter: 1,
      gameSeconds: 600,
      shotSeconds: 24,
      shotRemainingMs: 24000,
      shotEndAt: null,
      shotUpdatedAt: 0,
      gameRunning: false,
      shotRunning: false,
      timerPresetSeconds: 600,
      rp1Title: 'BROADCAST', rp1Value: '',
      rp2Title: 'VENUE',     rp2Value: '',
      barColor: '#0d1117',
      possession: null,
      aiSyncEnabled: false,
    };
  }
  if (!logos[u]) {
    logos[u] = { home: null, away: null };
  }
  if (!streamCache[u]) {
    streamCache[u] = {};
  }
  if (!sseClients[u]) {
    sseClients[u] = [];
  }
  return u;
}

function fullState(u) {
  const user = getOrCreateUser(u);
  const st = states[user];
  const remMs = getServerShotRemainingMs(st);
  const shotSec = st.shotRunning ? Math.ceil(remMs / 1000) : (st.shotSeconds != null ? st.shotSeconds : Math.ceil(remMs / 1000));
  return {
    ...st,
    shotSeconds: shotSec,
    shotRemainingMs: remMs,
    shotEndAt: st.shotRunning ? (st.shotEndAt ?? null) : null,
    shotUpdatedAt: st.shotUpdatedAt || 0,
    serverTime: Date.now(),
    homeLogo: logos[user].home !== null ? logos[user].home : (st.homeLogo || null),
    awayLogo: logos[user].away !== null ? logos[user].away : (st.awayLogo || null),
  };
}

// ── SERVER-OWNED CLOCKS (PARTITIONED) ──────────────────────────────────────
function startGameClock(u) {
  const user = getOrCreateUser(u);
  if (gameTimers[user]) return;
  if (!(states[user].gameSeconds > 0)) return;
  states[user].gameRunning = true;
  gameTimers[user] = setInterval(() => {
    states[user].gameSeconds = Math.max(0, (states[user].gameSeconds || 0) - 1);
    if (states[user].gameSeconds <= 0) {
      states[user].gameSeconds = 0;
      stopGameClock(user);
      pushToAll(user, { type: 'state', data: fullState(user) });
      pushToAll(user, { type: 'buzz', kind: 'game' });
    } else {
      pushToAll(user, { type: 'state', data: fullState(user) });
    }
  }, 1000);
  pushToAll(user, { type: 'state', data: fullState(user) });
}

function stopGameClock(u) {
  const user = getOrCreateUser(u);
  if (gameTimers[user]) { clearInterval(gameTimers[user]); gameTimers[user] = null; }
  states[user].gameRunning = false;
}

function startShotClock(u) {
  const user = getOrCreateUser(u);
  if (shotTimers[user]) { clearInterval(shotTimers[user]); shotTimers[user] = null; }
  const st = states[user];
  const remMs = getServerShotRemainingMs(st);
  if (remMs <= 0) return;
  const now = Date.now();
  st.shotRunning = true;
  st.shotRemainingMs = remMs;
  st.shotEndAt = now + remMs;
  st.shotSeconds = Math.ceil(remMs / 1000);
  st.shotUpdatedAt = now;

  let lastPushedSec = st.shotSeconds;
  shotTimers[user] = setInterval(() => {
    const tNow = Date.now();
    const leftMs = st.shotEndAt != null ? Math.max(0, st.shotEndAt - tNow) : 0;
    st.shotRemainingMs = leftMs;
    const sec = Math.ceil(leftMs / 1000);
    st.shotSeconds = sec;

    if (leftMs <= 0 || (st.shotEndAt != null && tNow >= st.shotEndAt)) {
      st.shotSeconds = 0;
      st.shotRemainingMs = 0;
      st.shotEndAt = null;
      st.shotUpdatedAt = tNow;
      stopShotClock(user);
      pushToAll(user, { type: 'state', data: fullState(user) });
      pushToAll(user, { type: 'buzz', kind: 'shot', timestamp: tNow });
    } else if (sec !== lastPushedSec) {
      lastPushedSec = sec;
      pushToAll(user, { type: 'state', data: fullState(user) });
    }
  }, 100);
  pushToAll(user, { type: 'state', data: fullState(user) });
}

function stopShotClock(u) {
  const user = getOrCreateUser(u);
  if (shotTimers[user]) { clearInterval(shotTimers[user]); shotTimers[user] = null; }
  const st = states[user];
  const now = Date.now();
  if (st.shotRunning && st.shotEndAt != null) {
    const remMs = Math.max(0, st.shotEndAt - now);
    st.shotRemainingMs = remMs;
    st.shotSeconds = Math.ceil(remMs / 1000);
  }
  st.shotRunning = false;
  st.shotEndAt = null;
  st.shotUpdatedAt = now;
}
// ──────────────────────────────────────────────────────────────────────────

const ROUTES = {
  '/':                   'landing.html',
  '/index.html':         'landing.html',
  '/launcher':           'launcher.html',
  '/control':            'basketball-scoreboard.html',
  '/landing':            'landing.html',
  '/login':              'login.html',
  '/admin':              'admin.html',
  '/overlay':            'basketball-fullscreen.html',
  '/fullscreen':         'basketball-fullscreen.html',
  '/nbaoverlay':         'basketball-nbaoverlay.html',
  '/nbaoverlay2':        'basketball-nbaoverlay2.html',
  '/nbc':                'basketball-nba-nbc.html',
  '/scripps':            'basketball-scripps.html',
  '/scripps-overlay':    'basketball-scripps.html',
  '/overlay3':           'basketball-scripps.html',
  '/pill':               'basketball-scripps.html',
  '/frontcam':           'basketball-frontcam.html',
  '/front-cam':          'basketball-frontcam.html',
  '/cam1':               'basketball-frontcam.html',
  '/cam2':               'basketball-frontcam.html',
  '/cam3':               'basketball-frontcam.html',
  '/cam4':               'basketball-frontcam.html',
  '/cam5':               'basketball-frontcam.html',
  '/display':            'scoreboard-display.html',
  '/camera':             'camera.html',
  '/display2':           'scoreboard-display2.html',
  '/shotclock':          'shotclock-control.html',
  '/shotclock-display':  'shotclock-display.html',
  '/manifest.json':      'manifest.json',
  '/manifest-shotclock.json': 'manifest-shotclock.json',
  '/sw.js':              'sw.js',
  '/icon-192.png':       'icon-192.png',
  '/icon-512.png':       'icon-512.png',
  '/buzzer.mp3':         'buzzer.mp3',
  '/hoop-culture-logo.jpg': 'hoop-culture-logo.jpg',
  '/hoop-culture-logo2.png': 'hoop-culture-logo2.png',
  '/hoop-culture-logo-enhanced.png': 'hoop-culture-logo-enhanced.png',
  '/hoop-culture-logo-opt.png': 'hoop-culture-logo-opt.png',
  '/hoop-culture-logo-512.png': 'hoop-culture-logo-512.png',
  '/hoop-culture-logo-256.png': 'hoop-culture-logo-256.png',
  '/brand-logo-fallback.png': 'brand-logo-fallback.png',
  '/marketing-workflow.png': 'marketing-workflow.png',
  '/marketing-workflow-dark.png': 'marketing-workflow-dark.png',
  '/marketing-workflow-ai-dark.png': 'marketing-workflow-ai-dark.png',
  '/marketing-workflow-mobile-ocr.jpg': 'marketing-workflow-mobile-ocr.jpg',
  '/workflow-gameday-pro.jpg': 'workflow-gameday-pro.jpg',
  '/workflow-cloud-vercel.jpg': 'workflow-cloud-vercel.jpg',
  '/workflow-offline-local.jpg': 'workflow-offline-local.jpg',
  '/workflow-backup-onrender.jpg': 'workflow-backup-onrender.jpg',
  '/workflow-optical-bridge.jpg': 'workflow-optical-bridge.jpg',
  '/promo-broadcast-studio-beta.jpg': 'promo-broadcast-studio-beta.jpg',
  '/firebase-config.js': 'firebase-config.js',
  '/LOCAL_SETUP.md': 'LOCAL_SETUP.md',
  '/AI_SCOREBOARD_GUIDE.md': 'AI_SCOREBOARD_GUIDE.md',
  '/README.md': 'README.md',
  '/OBS_SETUP_GUIDE.md': 'OBS_SETUP_GUIDE.md',
  '/LOCAL_SETUP.txt': 'LOCAL_SETUP.md',
  '/AI_SCOREBOARD_GUIDE.txt': 'AI_SCOREBOARD_GUIDE.md',
  '/README.txt': 'OBS_SETUP_GUIDE.md',
  '/clear-logos':        'clear-logos.html',
  '/clear-logos.html':   'clear-logos.html',
  '/quick_start_operator_guide.md': 'quick_start_operator_guide.md',
  '/docking_station_operator_guide.md': 'docking_station_operator_guide.md',
  '/clean_gym_operator_guide.jpg': 'clean_gym_operator_guide.jpg',
  '/docking_station_wifi_setup_diagram.jpg': 'docking_station_wifi_setup_diagram.jpg',
};

function pushToAll(u, payload) {
  const user = getOrCreateUser(u);
  const msg = 'data: ' + JSON.stringify(payload) + '\n\n';
  sseClients[user] = sseClients[user].filter(res => {
    if (!res || res.writableEnded || res.destroyed) return false;
    try { res.write(msg); return true; } catch(e) { return false; }
  });
}

function readBody(req) {
  return new Promise(resolve => {
    let b = '';
    req.on('data', d => b += d);
    req.on('end', () => resolve(b));
  });
}

const requestHandler = async (req, res) => {
  const reqUrl = new URL(req.url, 'http://localhost');
  const pathname = reqUrl.pathname;
  const user = getOrCreateUser(reqUrl.searchParams.get('user') || 'default');

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // GET /api/tunnel/status
  if (req.method === 'GET' && pathname === '/api/tunnel/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      active: !!activeTunnel,
      url: activeTunnelUrl
    }));
    return;
  }

  // POST /api/tunnel/start
  if (req.method === 'POST' && pathname === '/api/tunnel/start') {
    readBody(req).then(async (body) => {
      try {
        if (!cloudflared) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'cloudflared library is not loaded on this server.' }));
          return;
        }

        if (activeTunnel) {
          try {
            activeTunnel.stop();
          } catch(e) {}
          activeTunnel = null;
          activeTunnelUrl = '';
        }

        const localUrl = `http://localhost:${PORT}`;
        activeTunnel = cloudflared.Tunnel.quick(localUrl);

        // Wait for the URL event or a timeout
        const urlPromise = new Promise((resolve, reject) => {
          activeTunnel.once('url', (url) => resolve(url));
          activeTunnel.once('error', (err) => reject(err));
          activeTunnel.once('exit', (code) => reject(new Error(`Tunnel exited with code ${code}`)));
        });

        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Cloudflare Tunnel connection timed out.')), 12000);
        });

        activeTunnelUrl = await Promise.race([urlPromise, timeoutPromise]);

        // Register exit/close cleanup
        activeTunnel.on('exit', () => {
          activeTunnel = null;
          activeTunnelUrl = '';
        });

        console.log(`[cloudflared] Secure tunnel started successfully: ${activeTunnelUrl}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ url: activeTunnelUrl }));
      } catch (err) {
        console.error('[cloudflared] Failed to start tunnel:', err.message);
        if (activeTunnel) {
          try { activeTunnel.stop(); } catch(e) {}
          activeTunnel = null;
        }
        activeTunnelUrl = '';
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // POST /api/tunnel/stop
  if (req.method === 'POST' && pathname === '/api/tunnel/stop') {
    if (activeTunnel) {
      try {
        activeTunnel.stop();
        console.log('[cloudflared] Secure tunnel stopped.');
      } catch (err) {
        console.error('[cloudflared] Error stopping tunnel:', err.message);
      }
      activeTunnel = null;
      activeTunnelUrl = '';
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // POST /cmd — clock commands from the control panel
  if (req.method === 'POST' && pathname === '/cmd') {
    readBody(req).then(b => {
      try {
        const { cmd, seconds } = JSON.parse(b);
        states[user].lastManualTime = Date.now();

        if (cmd === 'game_start') {
          if (!states[user].gameRunning) startGameClock(user);

        } else if (cmd === 'game_stop') {
          if (states[user].gameRunning) {
            stopGameClock(user);
            pushToAll(user, { type: 'state', data: fullState(user) });
          }

        } else if (cmd === 'game_reset') {
          stopGameClock(user);
          states[user].gameSeconds = seconds || states[user].timerPresetSeconds || 600;
          pushToAll(user, { type: 'state', data: fullState(user) });

        } else if (cmd === 'game_set') {
          if (!states[user].gameRunning) {
            states[user].gameSeconds = seconds != null ? seconds : (states[user].gameSeconds || 600);
            pushToAll(user, { type: 'state', data: fullState(user) });
          }

        } else if (cmd === 'shot_start') {
          if (!states[user].shotRunning) startShotClock(user);

        } else if (cmd === 'shot_stop') {
          if (states[user].shotRunning) {
            stopShotClock(user);
            pushToAll(user, { type: 'state', data: fullState(user) });
          }

        } else if (cmd === 'shot_reset') {
          const wasRunning = !!states[user].shotRunning;
          if (shotTimers[user]) { clearInterval(shotTimers[user]); shotTimers[user] = null; }
          const resetSec = seconds != null ? Math.max(0, parseInt(seconds, 10) || 24) : 24;
          const now = Date.now();
          states[user].shotRunning = false;
          states[user].shotSeconds = resetSec;
          states[user].shotRemainingMs = resetSec * 1000;
          states[user].shotEndAt = null;
          states[user].shotUpdatedAt = now;
          if (wasRunning && resetSec > 0) {
            startShotClock(user);
          } else {
            pushToAll(user, { type: 'state', data: fullState(user) });
          }

        } else if (cmd === 'shot_set') {
          const now = Date.now();
          const setSec = Math.max(0, parseInt(seconds, 10) || 0);
          const remMs = setSec * 1000;
          states[user].shotSeconds = setSec;
          states[user].shotRemainingMs = remMs;
          if (setSec === 0) {
            if (shotTimers[user]) { clearInterval(shotTimers[user]); shotTimers[user] = null; }
            states[user].shotRunning = false;
            states[user].shotEndAt = null;
          } else if (states[user].shotRunning) {
            states[user].shotEndAt = now + remMs;
          } else {
            states[user].shotEndAt = null;
          }
          states[user].shotUpdatedAt = now;
          pushToAll(user, { type: 'state', data: fullState(user) });

        } else if (cmd === 'shot_adjust') {
          const now = Date.now();
          const delta = parseInt(seconds, 10) || 0;
          const curMs = getServerShotRemainingMs(states[user]);
          const remMs = Math.max(0, curMs + delta * 1000);
          states[user].shotRemainingMs = remMs;
          states[user].shotSeconds = Math.ceil(remMs / 1000);
          if (remMs === 0) {
            if (shotTimers[user]) { clearInterval(shotTimers[user]); shotTimers[user] = null; }
            states[user].shotRunning = false;
            states[user].shotEndAt = null;
          } else if (states[user].shotRunning) {
            states[user].shotEndAt = now + remMs;
          } else {
            states[user].shotEndAt = null;
          }
          states[user].shotUpdatedAt = now;
          pushToAll(user, { type: 'state', data: fullState(user) });

        } else if (cmd === 'reset_all') {
          stopGameClock(user);
          stopShotClock(user);
          const preset = states[user].timerPresetSeconds || 600;
          states[user] = {
            homeScore: 0, awayScore: 0,
            homeFouls: 0, awayFouls: 0,
            homeAbbr: states[user].homeAbbr || 'HOME',
            awayAbbr: states[user].awayAbbr || 'AWAY',
            homeRecord: states[user].homeRecord || '0-0',
            awayRecord: states[user].awayRecord || '0-0',
            homeColor: states[user].homeColor || '#f5c842',
            awayColor: states[user].awayColor || '#c8102e',
            quarter: 1,
            gameSeconds: preset,
            shotSeconds: 24,
            shotRemainingMs: 24000,
            shotEndAt: null,
            shotUpdatedAt: Date.now(),
            gameRunning: false,
            shotRunning: false,
            timerPresetSeconds: preset,
            rp1Title: states[user].rp1Title || 'BROADCAST',
            rp1Value: states[user].rp1Value || '',
            rp2Title: states[user].rp2Title || 'VENUE',
            rp2Value: states[user].rp2Value || '',
            barColor: states[user].barColor || '#0d1117',
            possession: null,
            aiSyncEnabled: states[user].aiSyncEnabled || false,
          };
          pushToAll(user, { type: 'state', data: fullState(user) });
        }
      } catch(e) {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // POST /api/stream — Optical Bridge camera stream & live state sync
  if (req.method === 'POST' && pathname === '/api/stream') {
    readBody(req).then(b => {
      try {
        getOrCreateUser(user);
        states[user].aiSyncEnabled = true;

        const incoming = JSON.parse(b);

        if (incoming.gameClockStream) streamCache[user].gameClockStream = incoming.gameClockStream;
        if (incoming.homeScoreStream) streamCache[user].homeScoreStream = incoming.homeScoreStream;
        if (incoming.awayScoreStream) streamCache[user].awayScoreStream = incoming.awayScoreStream;
        if (incoming.periodStream) streamCache[user].periodStream = incoming.periodStream;
        if (incoming.shotClockStream) streamCache[user].shotClockStream = incoming.shotClockStream;
        if (incoming.fullFrame) streamCache[user].fullFrame = incoming.fullFrame;
        if (incoming.crops) streamCache[user].crops = incoming.crops;
        if (incoming.aspectRatio) streamCache[user].aspectRatio = incoming.aspectRatio;
        if (incoming.streamActive !== undefined) streamCache[user].streamActive = incoming.streamActive;

        pushToAll(user, { type: 'stream', data: incoming });
      } catch(e) {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, ok: true }));
    });
    return;
  }

  // POST /api/ocr — camera sync feed endpoint
  if (req.method === 'POST' && pathname === '/api/ocr') {
    readBody(req).then(b => {
      try {
        getOrCreateUser(user);
        states[user].aiSyncEnabled = true;
          
        const incoming = JSON.parse(b);

        if (incoming.gameClockStream) streamCache[user].gameClockStream = incoming.gameClockStream;
        if (incoming.homeScoreStream) streamCache[user].homeScoreStream = incoming.homeScoreStream;
        if (incoming.awayScoreStream) streamCache[user].awayScoreStream = incoming.awayScoreStream;
        if (incoming.periodStream) streamCache[user].periodStream = incoming.periodStream;
        if (incoming.shotClockStream) streamCache[user].shotClockStream = incoming.shotClockStream;
        if (incoming.fullFrame) streamCache[user].fullFrame = incoming.fullFrame;
        if (incoming.crops) streamCache[user].crops = incoming.crops;
        if (incoming.aspectRatio) streamCache[user].aspectRatio = incoming.aspectRatio;
        if (incoming.streamActive !== undefined) streamCache[user].streamActive = incoming.streamActive;

        pushToAll(user, { type: 'stream', data: incoming });
      } catch(e) {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, ok: true }));
    });
    return;
  }

  // POST /update — non-clock state (scores, names, colors, period, etc.)
  if (req.method === 'POST' && pathname === '/update') {
    readBody(req).then(b => {
      try {
        const incoming = JSON.parse(b);
        delete incoming.gameRunning;
        delete incoming.shotRunning;
        delete incoming.gameSeconds;
        delete incoming.shotSeconds;
        delete incoming.shotRemainingMs;
        delete incoming.shotEndAt;
        delete incoming.shotUpdatedAt;

        // Store old scores for replay comparison
        const prevHomeScore = states[user].homeScore || 0;
        const prevAwayScore = states[user].awayScore || 0;

        states[user] = { ...states[user], ...incoming };

        // Check if score went up
        try {
          const newHomeScore = states[user].homeScore || 0;
          const newAwayScore = states[user].awayScore || 0;
          if (newHomeScore > prevHomeScore || newAwayScore > prevAwayScore) {
            triggerSaveReplay();
          }
        } catch (err) {
          console.error("⚠️ Replay trigger check failed:", err);
        }
      } catch(e) {}
      pushToAll(user, { type: 'state', data: fullState(user) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // POST /buzz — broadcast buzzer sound
  if (req.method === 'POST' && pathname === '/buzz') {
    readBody(req).then(b => {
      let kind = 'game';
      try { kind = JSON.parse(b).kind || 'game'; } catch(e) {}
      pushToAll(user, { type: 'buzz', kind, timestamp: Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // POST /logo/home or /logo/away
  if (req.method === 'POST' && (pathname === '/logo/home' || pathname === '/logo/away')) {
    const side = pathname === '/logo/home' ? 'home' : 'away';
    readBody(req).then(b => {
      try { const d = JSON.parse(b); logos[user][side] = d.logo; } catch(e) {}
      pushToAll(user, { type: 'state', data: fullState(user) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // DELETE /logo — wipe ALL logo data from server memory for a user
  if (req.method === 'DELETE' && pathname === '/logo') {
    if (logos[user]) { logos[user].home = null; logos[user].away = null; }
    if (states[user]) { states[user].homeLogo = null; states[user].awayLogo = null; states[user].homeLogoThumb = null; states[user].awayLogoThumb = null; }
    pushToAll(user, { type: 'state', data: fullState(user) });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
    return;
  }

  // GET /events — SSE stream for all clients
  if (pathname === '/events') {
    res.writeHead(200, {
      'Content-Type':  'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection':    'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('\n');
    const uState = fullState(user);
    if (Object.keys(uState).length) {
      res.write('data: ' + JSON.stringify({ type: 'state', data: uState }) + '\n\n');
    }
    if (streamCache[user] && Object.keys(streamCache[user]).length) {
      res.write('data: ' + JSON.stringify({ type: 'stream', data: streamCache[user] }) + '\n\n');
    }
    sseClients[user].push(res);
    const cleanup = () => {
      clearInterval(ping);
      sseClients[user] = sseClients[user].filter(c => c !== res);
    };
    const ping = setInterval(() => {
      if (res.writableEnded || res.destroyed) { cleanup(); return; }
      try { res.write(': ping\n\n'); } catch(e) { cleanup(); }
    }, 20000);
    req.on('close', cleanup);
    res.on('error', cleanup);
    res.on('close', cleanup);
    return;
  }

  // GET /api/ip — returns server local network IP for phone camera QR code matching
  if (pathname === '/api/ip') {
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    let ip = '127.0.0.1';
    
    // Look for active WiFi, Ethernet, or Hotspot network interfaces
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          // Prioritize standard local subnet ranges (192.168.x.x, 10.x.x.x, 172.x.x.x)
          if (net.address.startsWith('192.168.') || net.address.startsWith('10.') || net.address.startsWith('172.')) {
            ip = net.address;
          }
        }
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ip }));
    return;
  }

  // POST /api/server/stop — shuts down the server process
  if (pathname === '/api/server/stop' && req.method === 'POST') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, message: 'Server is shutting down...' }));
    console.log('Shutdown request received. Exiting server process...');
    setTimeout(() => {
      process.exit(0);
    }, 1000);
    return;
  }



  // GET /state — initial snapshot
  if (pathname === '/state') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(fullState(user)));
    return;
  }

  // Serve static files — match on pathname only, so ?user= query params don't break routing
  const fileName = ROUTES[pathname];
  if (fileName) {
    const filePath = path.join(__dirname, fileName);
    if (fs.existsSync(filePath)) {
      const ext = path.extname(fileName);
      const types = { '.html':'text/html', '.json':'application/json', '.js':'application/javascript', '.png':'image/png', '.jpg':'image/jpeg', '.mp3':'audio/mpeg', '.md':'text/markdown' };
      res.writeHead(200, { 
        'Content-Type': types[ext] || 'text/plain',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
      });
      res.end(fs.readFileSync(filePath));
      return;
    }
  }

  res.writeHead(404); res.end('Not found');
};

// HTTP and HTTPS Dual Server Boot
const keyPath = path.join(__dirname, 'key.pem');
const certPath = path.join(__dirname, 'cert.pem');

// Automatically generate self-signed certificates on macOS/Linux if missing
if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
  try {
    const { execSync } = require('child_process');
    console.log('Generating self-signed SSL certificates for local offline camera scanner...');
    execSync('openssl req -nodes -new -x509 -keyout key.pem -out cert.pem -days 365 -subj "/CN=localhost"', { stdio: 'ignore' });
    console.log('SSL certificates generated successfully!');
  } catch (err) {
    console.warn('Auto-generation of self-signed certs failed. Offline camera scanner may not be available on port 3001:', err.message);
  }
}

const https = require('https');

// 1. Always boot the HTTP server on PORT (3000) so local Control Panel and OBS don't break with SSL issues
http.createServer(requestHandler).listen(PORT, '0.0.0.0', () => {
  console.log('Scoreboard HTTP server running on http://0.0.0.0:' + PORT);
});

// 2. If SSL certs are present, also boot the HTTPS server on PORT + 1 (3001) for the Phone Camera Scanner
if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
  try {
    const options = {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath)
    };
    const PORT_HTTPS = parseInt(PORT, 10) + 1;
    const httpsServer = https.createServer(options, requestHandler);
    httpsServer.on('error', (err) => {
      console.warn('HTTPS server warning:', err.message);
    });
    httpsServer.listen(PORT_HTTPS, '0.0.0.0', () => {
      console.log('Secure HTTPS server (for phone camera) running on https://0.0.0.0:' + PORT_HTTPS);
    });
  } catch (err) {
    console.warn('Could not start secondary HTTPS server:', err.message);
  }
} else {
  console.log('\nTo run securely over local IP (allowing phone camera access offline):');
  console.log('1. Run this command on your laptop to generate self-signed SSL certs:');
  console.log('   openssl req -nodes -new -x509 -keyout key.pem -out cert.pem -days 365 -subj "/CN=localhost"');
  console.log('2. Restart this server (npm run dev). It will open a secure port 3001 for your phone camera.');
}
// Trigger GitHub sync
// Force Github update for logo
// Base64 Inline Fix for Vercel Image Corruption
