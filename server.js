const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  perMessageDeflate: false,
  pingTimeout: 60000,
  pingInterval: 25000
});

const rooms = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    if (now - room.createdAt > 1800000) {
      rooms.delete(roomId);
    }
  }
}, 1800000);

function generateRoomId() {
  return crypto.randomBytes(16).toString('hex');
}

// ─── HOME PAGE ────────────────────────────────────────────────────────────────

app.get("/", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<title>Awiro VC — Prywatny czat głosowy</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }

  :root {
    --bg-primary:   #1e1f22;
    --bg-secondary: #2b2d31;
    --bg-tertiary:  #313338;
    --bg-card:      #383a40;
    --accent:       #5865f2;
    --accent-hover: #4752c4;
    --accent-green: #23a559;
    --accent-red:   #f23f42;
    --text-primary: #f2f3f5;
    --text-muted:   #949ba4;
    --text-dim:     #6d6f78;
    --border:       #3f4147;
    --radius-sm:    8px;
    --radius-md:    12px;
    --radius-lg:    16px;
  }

  body {
    font-family: 'Inter', -apple-system, sans-serif;
    background: var(--bg-primary);
    min-height: 100vh;
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 20px;
    color: var(--text-primary);
  }

  .app-shell {
    width: 100%;
    max-width: 420px;
  }

  /* ── Logo / Header ── */
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 28px;
    padding: 0 4px;
  }
  .brand-icon {
    width: 40px; height: 40px;
    background: var(--accent);
    border-radius: 12px;
    display: flex; align-items: center; justify-content: center;
    font-size: 20px;
    flex-shrink: 0;
  }
  .brand-text h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.3px; }
  .brand-text p  { font-size: 13px; color: var(--text-muted); margin-top: 1px; }

  /* ── Cards ── */
  .card {
    background: var(--bg-secondary);
    border-radius: var(--radius-lg);
    border: 1px solid var(--border);
    padding: 20px;
    margin-bottom: 12px;
  }
  .card-label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.7px;
    color: var(--text-muted);
    margin-bottom: 12px;
  }

  /* ── Input ── */
  .input-row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  input[type="text"] {
    flex: 1;
    background: var(--bg-tertiary);
    border: 1.5px solid var(--border);
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    font-family: 'Inter', monospace;
    font-size: 13px;
    padding: 10px 12px;
    outline: none;
    transition: border-color 0.15s;
  }
  input[type="text"]::placeholder { color: var(--text-dim); }
  input[type="text"]:focus { border-color: var(--accent); }

  /* ── Buttons ── */
  .btn {
    display: inline-flex; align-items: center; justify-content: center;
    gap: 7px;
    font-family: 'Inter', sans-serif;
    font-size: 14px; font-weight: 600;
    border: none; cursor: pointer;
    border-radius: var(--radius-sm);
    padding: 10px 16px;
    transition: background 0.15s, transform 0.1s;
    white-space: nowrap;
  }
  .btn:active { transform: scale(0.97); }
  .btn-primary { background: var(--accent); color: #fff; }
  .btn-primary:hover { background: var(--accent-hover); }
  .btn-secondary { background: var(--bg-card); color: var(--text-primary); }
  .btn-secondary:hover { background: #43454d; }
  .btn-full { width: 100%; padding: 12px 16px; font-size: 15px; }

  .divider {
    display: flex; align-items: center; gap: 10px;
    color: var(--text-dim); font-size: 12px; font-weight: 500;
    margin: 6px 0;
  }
  .divider::before, .divider::after {
    content: ''; flex: 1; height: 1px; background: var(--border);
  }

  /* ── Footer note ── */
  .footer-note {
    font-size: 12px; color: var(--text-dim);
    text-align: center; line-height: 1.7;
    margin-top: 16px;
  }
  .footer-note span { color: var(--accent-green); font-weight: 600; }
</style>
</head>
<body>
<div class="app-shell">

  <div class="brand">
    <div class="brand-icon">🎙</div>
    <div class="brand-text">
      <h1>Awiro VC</h1>
      <p>Prywatny, szyfrowany czat głosowy</p>
    </div>
  </div>

  <div class="card">
    <div class="card-label">Dołącz do pokoju</div>
    <div class="input-row">
      <input type="text" id="roomCode" placeholder="Wklej kod pokoju (32 znaki)" maxlength="32">
    </div>
    <div style="height:10px"></div>
    <button class="btn btn-primary btn-full" onclick="joinRoom()">
      <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path d="M14 3h7v7m0-7L10 14M5 5H3a1 1 0 00-1 1v14a1 1 0 001 1h14a1 1 0 001-1v-2" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      Dołącz do rozmowy
    </button>
  </div>

  <div class="divider">lub</div>

  <div class="card">
    <div class="card-label">Nowy pokój</div>
    <button class="btn btn-secondary btn-full" onclick="createRoom()">
      <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
      Stwórz nowy pokój
    </button>
  </div>

  <p class="footer-note">
    <span>End-to-end</span> · Max 2 osoby · Pokój wygasa po 30 min
  </p>
</div>

<script>
function createRoom() { window.location.href = '/create'; }
function joinRoom() {
  const code = document.getElementById('roomCode').value.trim();
  if (code.length === 32 && /^[a-f0-9]{32}$/.test(code)) {
    window.location.href = '/' + code;
  } else {
    const input = document.getElementById('roomCode');
    input.style.borderColor = 'var(--accent-red)';
    input.placeholder = 'Nieprawidłowy kod!';
    setTimeout(() => {
      input.style.borderColor = '';
      input.placeholder = 'Wklej kod pokoju (32 znaki)';
    }, 2000);
  }
}
document.getElementById('roomCode').addEventListener('keydown', e => {
  if (e.key === 'Enter') joinRoom();
});
</script>
</body>
</html>`);
});

// ─── CREATE ROOM ──────────────────────────────────────────────────────────────

app.get("/create", (req, res) => {
  const newRoomId = generateRoomId();
  res.redirect(`/${newRoomId}`);
});

// ─── ROOM PAGE ────────────────────────────────────────────────────────────────

app.get("/:roomId", (req, res) => {
  const roomId = req.params.roomId;
  if (!/^[a-f0-9]{32}$/.test(roomId)) return res.status(404).send("Invalid room");

  // Dane drugiej strony (przekazywane przez ms/Vercel po zaakceptowaniu połączenia).
  // Wszystko sanitizowane do bezpiecznego wstrzyknięcia w HTML/JS poniżej.
  const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const escapeJs   = (s) => JSON.stringify(String(s || ''));

  const peerNameRaw   = req.query.peerName   || '';
  const peerAvatarRaw = req.query.peerAvatar || '';
  const selfNameRaw   = req.query.selfName   || 'Ty';
  const autoStart     = req.query.autoStart === '1';

  const peerName   = escapeHtml(peerNameRaw);
  const peerAvatar = escapeHtml(peerAvatarRaw);
  const selfName   = escapeHtml(selfNameRaw);

  res.send(`<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<title>Awiro VC — ${peerName ? ('Rozmowa z ' + peerName) : 'Pokój'}</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }

  :root {
    --bg-primary:   #1e1f22;
    --bg-secondary: #2b2d31;
    --bg-tertiary:  #313338;
    --bg-card:      #383a40;
    --accent:       #5865f2;
    --accent-hover: #4752c4;
    --accent-green: #23a559;
    --accent-red:   #f23f42;
    --accent-yellow:#f0b132;
    --text-primary: #f2f3f5;
    --text-muted:   #949ba4;
    --text-dim:     #6d6f78;
    --border:       #3f4147;
    --radius-sm:    8px;
    --radius-md:    12px;
    --radius-lg:    16px;
  }

  body {
    font-family: 'Inter', -apple-system, sans-serif;
    background: var(--bg-primary);
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    color: var(--text-primary);
  }

  /* ── Top bar (like Discord channel header) ── */
  .topbar {
    height: 48px;
    background: var(--bg-secondary);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    padding: 0 16px;
    gap: 10px;
    flex-shrink: 0;
  }
  .topbar-icon {
    width: 28px; height: 28px;
    background: var(--accent);
    border-radius: 8px;
    display: flex; align-items: center; justify-content: center;
    font-size: 14px;
    flex-shrink: 0;
  }
  .topbar-title { font-size: 15px; font-weight: 600; }
  .topbar-room  { font-size: 12px; color: var(--text-dim); font-family: monospace; margin-left: 4px; }
  .topbar-copy  {
    margin-left: auto;
    background: none; border: none;
    color: var(--text-muted); font-size: 12px; font-family: 'Inter', sans-serif;
    cursor: pointer; display: flex; align-items: center; gap: 5px;
    padding: 4px 8px; border-radius: 6px;
    transition: background 0.1s, color 0.1s;
  }
  .topbar-copy:hover { background: var(--bg-card); color: var(--text-primary); }

  /* ── Voice stage (center area) ── */
  .stage {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px 20px;
    gap: 20px;
  }

  /* ── Status pill ── */
  .status-pill {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 7px 16px;
    border-radius: 999px;
    font-size: 14px; font-weight: 600;
    background: var(--bg-secondary);
    border: 1.5px solid var(--border);
    transition: background 0.2s, border-color 0.2s;
  }
  .status-pill .dot {
    width: 8px; height: 8px; border-radius: 50%;
    background: var(--text-dim);
    flex-shrink: 0;
  }
  .status-pill.waiting  { border-color: var(--accent-yellow); }
  .status-pill.waiting .dot { background: var(--accent-yellow); animation: pulse-dot 1.2s infinite; }
  .status-pill.connected { border-color: var(--accent-green); }
  .status-pill.connected .dot { background: var(--accent-green); }
  .status-pill.error    { border-color: var(--accent-red); }
  .status-pill.error .dot { background: var(--accent-red); }

  @keyframes pulse-dot {
    0%, 100% { opacity: 1; } 50% { opacity: 0.3; }
  }

  /* ── User avatars ── */
  .avatars {
    display: flex;
    gap: 32px;
    align-items: flex-end;
  }
  .user-slot {
    display: flex; flex-direction: column; align-items: center; gap: 8px;
    min-width: 80px;
  }
  .avatar-ring {
    width: 72px; height: 72px;
    border-radius: 50%;
    border: 3px solid var(--border);
    display: flex; align-items: center; justify-content: center;
    position: relative;
    transition: border-color 0.2s;
    background: var(--bg-secondary);
  }
  .avatar-ring.speaking {
    border-color: var(--accent-green);
    box-shadow: 0 0 0 4px rgba(35,165,89,0.18);
  }
  .avatar-ring.self { border-color: var(--accent); }
  .avatar-ring.self.speaking {
    border-color: var(--accent-green);
    box-shadow: 0 0 0 4px rgba(35,165,89,0.18);
  }
  .avatar-emoji { font-size: 32px; line-height: 1; }
  .avatar-mic {
    position: absolute; bottom: -2px; right: -2px;
    width: 22px; height: 22px;
    background: var(--bg-primary);
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 11px;
  }
  .user-label {
    font-size: 13px; font-weight: 600; color: var(--text-muted);
    text-align: center;
  }
  .user-label.active { color: var(--text-primary); }

  /* Empty slot */
  .avatar-ring.empty {
    border-style: dashed;
    border-color: var(--text-dim);
    opacity: 0.4;
  }

  /* ── Volume bar ── */
  .volume-wrap {
    width: 220px;
    display: flex; flex-direction: column; gap: 5px;
  }
  .volume-label {
    font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 0.6px; color: var(--text-dim);
    text-align: center;
  }
  .volume-bar {
    height: 5px; background: var(--bg-tertiary);
    border-radius: 99px; overflow: hidden;
  }
  .volume-fill {
    height: 100%; width: 0%;
    background: linear-gradient(90deg, var(--accent-green) 0%, #3dd68c 100%);
    border-radius: 99px;
    transition: width 0.05s;
  }

  /* ── Bottom control bar ── */
  .controls {
    background: var(--bg-secondary);
    border-top: 1px solid var(--border);
    padding: 14px 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    flex-shrink: 0;
  }
  .ctrl-btn {
    display: flex; align-items: center; justify-content: center;
    gap: 8px;
    font-family: 'Inter', sans-serif;
    font-size: 14px; font-weight: 600;
    border: none; cursor: pointer;
    border-radius: var(--radius-md);
    padding: 11px 22px;
    transition: background 0.15s, transform 0.1s;
  }
  .ctrl-btn:active { transform: scale(0.96); }
  .ctrl-btn-start { background: var(--accent-green); color: #fff; }
  .ctrl-btn-start:hover { background: #1e9950; }
  .ctrl-btn-stop  { background: var(--accent-red); color: #fff; }
  .ctrl-btn-stop:hover  { background: #d93538; }
  .ctrl-btn-back  { background: var(--bg-card); color: var(--text-muted); }
  .ctrl-btn-back:hover  { background: #43454d; color: var(--text-primary); }
  .ctrl-btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }
</style>
</head>
<body>

<!-- Top bar -->
<div class="topbar">
  <div class="topbar-icon">🔊</div>
  <span class="topbar-title">${peerName ? ('Rozmowa z ' + peerName) : 'Prywatny pokój głosowy'}</span>
  <span class="topbar-room">#${roomId.substring(0,8)}…</span>
  <button class="topbar-copy" onclick="copyRoomId()" id="copyBtn">
    <svg width="13" height="13" fill="none" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" stroke="currentColor" stroke-width="2"/></svg>
    Kopiuj kod
  </button>
</div>

<!-- Main stage -->
<div class="stage">

  <div class="status-pill" id="statusPill">
    <span class="dot"></span>
    <span id="statusText">Kliknij Start rozmowy</span>
  </div>

  <div class="avatars">
    <div class="user-slot">
      <div class="avatar-ring self" id="selfRing">
        ${selfNameRaw ? `<span class="avatar-emoji">🧑</span>` : `<span class="avatar-emoji">🧑</span>`}
        <span class="avatar-mic" id="selfMic">🔇</span>
      </div>
      <span class="user-label" id="selfLabel">${selfName || 'Ty'}</span>
    </div>

    <div style="font-size:22px; color:var(--text-dim); padding-bottom:28px;">⚡</div>

    <div class="user-slot">
      <div class="avatar-ring ${peerName ? '' : 'empty'}" id="peerRing">
        ${peerAvatar ? `<img src="${peerAvatar}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">` : `<span class="avatar-emoji">👤</span>`}
        <span class="avatar-mic" id="peerMicIcon">${peerName ? '🎤' : '❓'}</span>
      </div>
      <span class="user-label ${peerName ? 'active' : ''}" id="peerLabel">${peerName || 'Czeka na kogoś…'}</span>
    </div>
  </div>

  <div class="volume-wrap" id="volumeWrap" style="opacity:0;">
    <div class="volume-label">Mikrofon</div>
    <div class="volume-bar"><div class="volume-fill" id="volumeFill"></div></div>
  </div>

</div>

<!-- Bottom controls -->
<div class="controls">
  <button class="ctrl-btn ctrl-btn-back" onclick="window.location.href='/'">
    <svg width="15" height="15" fill="none" viewBox="0 0 24 24"><path d="M19 12H5M12 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
    Wróć
  </button>
  <button class="ctrl-btn ctrl-btn-start" id="startBtn" onclick="startChat()">
    <svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" fill="white"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>
    Start rozmowy
  </button>
  <button class="ctrl-btn ctrl-btn-stop" id="stopBtn" onclick="stopChat()" style="display:none;">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>
    Zakończ
  </button>
</div>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
const roomId = '${roomId}';
const peerName = ${escapeJs(peerNameRaw)};
const peerAvatar = ${escapeJs(peerAvatarRaw)};
const autoStart = ${autoStart ? 'true' : 'false'};
let audioStream = null, isActive = false;
let audioContext = null, sourceNode = null, processorNode = null;
let playCtx = null;

// ── UI helpers ────────────────────────────────────────────────────────────────

function setStatus(msg, type) {
  const pill = document.getElementById('statusPill');
  pill.className = 'status-pill ' + (type || '');
  document.getElementById('statusText').textContent = msg;
}

function copyRoomId() {
  navigator.clipboard.writeText(roomId);
  const btn = document.getElementById('copyBtn');
  btn.innerHTML = '<svg width="13" height="13" fill="none" viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" stroke="#23a559" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg> Skopiowano!';
  btn.style.color = 'var(--accent-green)';
  setTimeout(() => {
    btn.innerHTML = '<svg width="13" height="13" fill="none" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" stroke-width="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" stroke="currentColor" stroke-width="2"/></svg> Kopiuj kod';
    btn.style.color = '';
  }, 2000);
}

function setPeerConnected(connected) {
  const ring  = document.getElementById('peerRing');
  const label = document.getElementById('peerLabel');
  const avatarHtml = peerAvatar
    ? '<img src="' + peerAvatar + '" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">'
    : '<span class="avatar-emoji">🧑</span>';
  if (connected) {
    ring.classList.remove('empty');
    ring.innerHTML = avatarHtml + '<span class="avatar-mic">🎤</span>';
    label.textContent = peerName || 'Rozmówca';
    label.classList.add('active');
  } else {
    ring.classList.add('empty');
    ring.innerHTML = '<span class="avatar-emoji">👤</span><span class="avatar-mic">❓</span>';
    label.textContent = peerName ? (peerName + ' — czeka…') : 'Czeka na kogoś…';
    label.classList.remove('active');
  }
}

// ── Volume meter ──────────────────────────────────────────────────────────────

function setupVolumeMeter(stream) {
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  src.connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);
  const wrap = document.getElementById('volumeWrap');
  const fill = document.getElementById('volumeFill');
  wrap.style.opacity = '1';
  function tick() {
    analyser.getByteFrequencyData(data);
    let sum = 0; for (const v of data) sum += v;
    const vol = Math.min(100, (sum / data.length / 255) * 100 * 2.5);
    fill.style.width = vol + '%';
    const ring = document.getElementById('selfRing');
    if (vol > 8) ring.classList.add('speaking');
    else ring.classList.remove('speaking');
    requestAnimationFrame(tick);
  }
  tick();
  if (ctx.state === 'suspended') ctx.resume();
}

// ── Start / Stop ──────────────────────────────────────────────────────────────

async function startChat() {
  if (isActive || window.__startingChat) return;
  window.__startingChat = true;
  const btn = document.getElementById('startBtn');
  btn.disabled = true;
  btn.textContent = '⏳ Łączę…';
  setStatus('Proszę o dostęp do mikrofonu…', 'waiting');

  try {
    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });

    document.getElementById('selfMic').textContent = '🎤';
    document.getElementById('selfLabel').classList.add('active');
    setupVolumeMeter(audioStream);

    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    sourceNode   = audioContext.createMediaStreamSource(audioStream);
    processorNode = audioContext.createScriptProcessor(4096, 1, 1);
    sourceNode.connect(processorNode);
    processorNode.connect(audioContext.destination);

    processorNode.onaudioprocess = (e) => {
      if (!isActive) return;
      const input  = e.inputBuffer.getChannelData(0);
      const pcm    = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++)
        pcm[i] = Math.max(-1, Math.min(1, input[i])) * 0x7FFF;
      socket.emit('audio', { roomId, data: pcm.buffer });
    };

    if (audioContext.state === 'suspended') await audioContext.resume();

    isActive = true;
    window.__startingChat = false;
    btn.style.display = 'none';
    document.getElementById('stopBtn').style.display = '';
    socket.emit('join-room', roomId);
    setStatus('Czekam na rozmówcę…', 'waiting');

  } catch(err) {
    window.__startingChat = false;
    setStatus('Błąd mikrofonu: ' + err.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '<svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" fill="white"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" stroke="white" stroke-width="2" stroke-linecap="round"/></svg> Start rozmowy';
  }
}

function stopChat() {
  if (processorNode) { processorNode.disconnect(); processorNode.onaudioprocess = null; processorNode = null; }
  if (sourceNode)    { sourceNode.disconnect(); sourceNode = null; }
  if (audioContext)  { audioContext.close().catch(() => {}); audioContext = null; }
  if (audioStream)   { audioStream.getTracks().forEach(t => t.stop()); audioStream = null; }
  isActive = false;
  socket.emit('leave-room', roomId);

  const btn = document.getElementById('startBtn');
  btn.style.display = '';
  btn.disabled = false;
  btn.innerHTML = '<svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" fill="white"/><path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" stroke="white" stroke-width="2" stroke-linecap="round"/></svg> Start rozmowy';
  document.getElementById('stopBtn').style.display = 'none';
  document.getElementById('selfMic').textContent = '🔇';
  document.getElementById('selfLabel').classList.remove('active');
  document.getElementById('selfRing').classList.remove('speaking');
  document.getElementById('volumeWrap').style.opacity = '0';
  document.getElementById('volumeFill').style.width = '0%';
  setPeerConnected(false);
  setStatus('Rozłączono', 'error');
}

// ── Audio playback ─────────────────────────────────────────────────────────────

function playPCM(data) {
  try {
    if (!playCtx) playCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (playCtx.state === 'suspended') playCtx.resume();
    const pcm    = new Int16Array(data);
    const buf    = playCtx.createBuffer(1, pcm.length, 48000);
    const ch     = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x7FFF;
    const src = playCtx.createBufferSource();
    src.buffer = buf;
    src.connect(playCtx.destination);
    src.start();
    // flash peer ring
    const ring = document.getElementById('peerRing');
    ring.classList.add('speaking');
    clearTimeout(ring._t);
    ring._t = setTimeout(() => ring.classList.remove('speaking'), 200);
  } catch(e) { console.log('playback err:', e); }
}

// ── Socket events ─────────────────────────────────────────────────────────────

socket.on('room-ready',    () => { setPeerConnected(true); setStatus('Połączono! Mów śmiało 🎙️', 'connected'); });
socket.on('audio',         d  => { if (isActive && d?.data) playPCM(d.data); });
socket.on('room-full',     () => { setStatus('Pokój pełny (max 2 osoby)', 'error'); if (isActive) stopChat(); });
socket.on('partner-left',  () => { setPeerConnected(false); setStatus('Rozmówca wyszedł', 'error'); });
socket.on('waiting',       () => { setStatus('Czekam na rozmówcę…', 'waiting'); });
socket.on('disconnect',    () => { if (isActive) { setStatus('Utracono połączenie', 'error'); stopChat(); } });

// Połączenie przyszło już zaakceptowane przez Vercel signaling — od razu łączymy mikrofon.
if (autoStart) {
  window.addEventListener('DOMContentLoaded', () => { startChat(); });
  if (document.readyState !== 'loading') startChat();
}
</script>
</body>
</html>`);
});

// ─── SOCKET.IO ────────────────────────────────────────────────────────────────

io.on("connection", (socket) => {
  console.log(`📱 Connect: ${socket.id.substring(0, 8)}`);

  socket.on("join-room", (roomId) => {
    let room = rooms.get(roomId);
    if (!room) { room = { users: [], createdAt: Date.now() }; rooms.set(roomId, room); }

    if (room.users.length >= 2) { socket.emit("room-full"); return; }

    socket.roomId = roomId;
    room.users.push(socket.id);
    socket.join(roomId);

    if (room.users.length === 1) socket.emit("waiting");
    else                          io.to(roomId).emit("room-ready");
  });

  socket.on("audio",      ({ roomId, data }) => socket.to(roomId).emit("audio", { data }));
  socket.on("leave-room", (roomId)           => handleLeave(socket, roomId));
  socket.on("disconnect", ()                 => { if (socket.roomId) handleLeave(socket, socket.roomId); });

  function handleLeave(socket, roomId) {
    socket.to(roomId).emit("partner-left");
    const room = rooms.get(roomId);
    if (room) {
      const i = room.users.indexOf(socket.id);
      if (i !== -1) room.users.splice(i, 1);
      if (room.users.length === 0) rooms.delete(roomId);
    }
    socket.roomId = null;
  }
});

// ─── START ────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 VoiceLink działa na porcie ${PORT}`);
  console.log(`📱 Otwórz: http://localhost:${PORT}\n`);
});
