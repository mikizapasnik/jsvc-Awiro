const { WebSocketServer } = require('ws');
const http = require('http');

const PORT = process.env.PORT || 3000;
const clients = new Map();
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
    try { ws.send(JSON.stringify(data)); } catch(e) {}
  }
}

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

// Heartbeat — detect dead connections
setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) { ws.terminate(); return; }
    ws.isAlive = false;
    ws.ping();
  });
}, 25000);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  let userId = null;

  ws.on('message', (raw) => {
    ws.isAlive = true;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      case 'register': {
        const newId = msg.userId;
        if (!newId) return;
        // If same socket re-registers (e.g. after Render restart recovery)
        // just update the map without killing anything
        const existing = clients.get(newId);
        if (existing && existing !== ws) {
          // Different socket for same user — close the old one gracefully
          existing.isAlive = false;
          try { existing.close(1000, 'replaced'); } catch(e) {}
        }
        userId = newId;
        clients.set(userId, ws);
        log('registered', userId, '| total:', clients.size);
        send(ws, { type: 'registered', userId });
        break;
      }

      case 'call': {
        const { to, offer, callId } = msg;
        const target = clients.get(to);
        if (!target || target.readyState !== 1) {
          send(ws, { type: 'call_failed', reason: 'offline', callId });
          return;
        }
        calls.set(callId, { caller: userId, callee: to, state: 'ringing' });
        log('call', userId, '->', to, callId);
        send(target, { type: 'incoming_call', from: userId, offer, callId });
        send(ws, { type: 'call_ringing', callId });
        break;
      }

      case 'answer': {
        const { callId, answer } = msg;
        const call = calls.get(callId);
        if (!call) return;
        call.state = 'active';
        log('answer', userId, 'for call', callId);
        send(clients.get(call.caller), { type: 'call_answered', answer, callId });
        break;
      }

      case 'ice': {
        const { callId, candidate, to } = msg;
        send(clients.get(to), { type: 'ice', candidate, callId, from: userId });
        break;
      }

      case 'end_call':
      case 'reject_call': {
        const { callId } = msg;
        const call = calls.get(callId);
        if (!call) return;
        const otherUser = call.caller === userId ? call.callee : call.caller;
        log(msg.type, callId);
        send(clients.get(otherUser), { type: msg.type, callId });
        calls.delete(callId);
        break;
      }

      case 'ping':
        send(ws, { type: 'pong' });
        break;
    }
  });

  ws.on('close', () => {
    if (!userId) return;
    // Only remove from map if this socket is still the current one
    if (clients.get(userId) === ws) {
      clients.delete(userId);
      log('disconnected', userId, '| total:', clients.size);
      for (const [callId, call] of calls.entries()) {
        if (call.caller === userId || call.callee === userId) {
          const other = call.caller === userId ? call.callee : call.caller;
          send(clients.get(other), { type: 'end_call', callId });
          calls.delete(callId);
        }
      }
    }
  });

  ws.on('error', (err) => {
    console.error('ws error', userId, err.message);
  });
});

server.listen(PORT, () => {
  log(`Awiro signal server on port ${PORT}`);
});
