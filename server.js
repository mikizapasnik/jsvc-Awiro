const { WebSocketServer } = require('ws');
const http = require('http');

const PORT = process.env.PORT || 3000;

// userId -> ws connection
const clients = new Map();
// callId -> { caller, callee, state }
const calls = new Map();

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, clients: clients.size, calls: calls.size }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Awiro Signal Server');
});

const wss = new WebSocketServer({ server });

function send(ws, data) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(data));
  }
}

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

wss.on('connection', (ws) => {
  let userId = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      // ── REGISTER ─────────────────────────────────────────
      case 'register': {
        userId = msg.userId;
        if (!userId) return;
        // Kick old connection if exists
        const old = clients.get(userId);
        if (old && old !== ws) {
          send(old, { type: 'kicked' });
          old.terminate();
        }
        clients.set(userId, ws);
        log('registered', userId, '| total:', clients.size);
        send(ws, { type: 'registered', userId });
        break;
      }

      // ── CALL REQUEST ─────────────────────────────────────
      case 'call': {
        const { to, offer, callId } = msg;
        const target = clients.get(to);
        if (!target) {
          send(ws, { type: 'call_failed', reason: 'offline', callId });
          return;
        }
        calls.set(callId, { caller: userId, callee: to, state: 'ringing' });
        log('call', userId, '->', to, callId);
        send(target, { type: 'incoming_call', from: userId, offer, callId });
        send(ws, { type: 'call_ringing', callId });
        break;
      }

      // ── CALL ANSWER ──────────────────────────────────────
      case 'answer': {
        const { callId, answer } = msg;
        const call = calls.get(callId);
        if (!call) return;
        call.state = 'active';
        const callerWs = clients.get(call.caller);
        log('answer', userId, 'for call', callId);
        send(callerWs, { type: 'call_answered', answer, callId });
        break;
      }

      // ── ICE CANDIDATE ────────────────────────────────────
      case 'ice': {
        const { callId, candidate, to } = msg;
        const target = clients.get(to);
        send(target, { type: 'ice', candidate, callId, from: userId });
        break;
      }

      // ── CALL END / REJECT ────────────────────────────────
      case 'end_call':
      case 'reject_call': {
        const { callId } = msg;
        const call = calls.get(callId);
        if (!call) return;
        const otherUser = call.caller === userId ? call.callee : call.caller;
        const otherWs = clients.get(otherUser);
        log(msg.type, callId);
        send(otherWs, { type: msg.type, callId });
        calls.delete(callId);
        break;
      }

      // ── PING ─────────────────────────────────────────────
      case 'ping':
        send(ws, { type: 'pong' });
        break;
    }
  });

  ws.on('close', () => {
    if (!userId) return;
    clients.delete(userId);
    log('disconnected', userId, '| total:', clients.size);

    // End any active calls
    for (const [callId, call] of calls.entries()) {
      if (call.caller === userId || call.callee === userId) {
        const otherUser = call.caller === userId ? call.callee : call.caller;
        const otherWs = clients.get(otherUser);
        send(otherWs, { type: 'end_call', callId });
        calls.delete(callId);
      }
    }
  });

  ws.on('error', (err) => {
    console.error('ws error', userId, err.message);
  });
});

server.listen(PORT, () => {
  log(`Awiro signal server listening on port ${PORT}`);
});
