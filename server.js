// VexylClient Voice Relay
// ------------------------
// Prosty serwer WebSocket przekazujacy ramki Opus miedzy graczami,
// z filtrowaniem po dystansie (proximity chat) i wymiarze (dimension).
//
// Protokol:
//   Klient -> Serwer (JSON, tekstowa ramka):
//     {"type":"hello","playerId":"Steve","session":"mc.przyklad.pl:25565"}
//     {"type":"pos","x":123.4,"y":64.0,"z":-88.2,"dim":0}
//
//   Klient -> Serwer (binarna ramka): surowe dane Opus (jedna ramka audio, ~20ms)
//
//   Serwer -> Klient (binarna ramka):
//     [1 bajt: dlugosc ID nadawcy][ID nadawcy w UTF-8][dane Opus]
//
// "session" = adres serwera Minecraft, do ktorego podlaczony jest gracz.
// Gracze z rozne sesje (rozne serwery MC) nigdy sie nie slysza.

const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 3000;
const MAX_DISTANCE = parseFloat(process.env.MAX_DISTANCE || "48");

// sessions: Map<sessionKey, Map<playerId, WebSocket>>
const sessions = new Map();

function getSession(key) {
  if (!sessions.has(key)) sessions.set(key, new Map());
  return sessions.get(key);
}

function removeFromSession(ws) {
  if (!ws.session || !ws.playerId) return;
  const sess = sessions.get(ws.session);
  if (!sess) return;
  sess.delete(ws.playerId);
  if (sess.size === 0) sessions.delete(ws.session);
  console.log(`[-] ${ws.playerId} opuscil sesje ${ws.session}`);
}

const server = http.createServer((req, res) => {
  // Ten endpoint jest do "budzenia" instancji na Render (np. co 10 minut).
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocket.Server({ server });

wss.on("connection", (ws) => {
  ws.playerId = null;
  ws.session = null;
  ws.x = 0;
  ws.y = 0;
  ws.z = 0;
  ws.dim = 0;
  ws.isAlive = true;

  ws.on("pong", () => {
    ws.isAlive = true;
  });

  ws.on("message", (data, isBinary) => {
    if (!isBinary) {
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch (e) {
        return;
      }

      if (msg.type === "hello") {
        // Max 16 znakow - tyle ma nick w Minecraft
        ws.playerId = String(msg.playerId || "").slice(0, 16);
        ws.session = String(msg.session || "default");
        if (!ws.playerId) return;

        const sess = getSession(ws.session);
        sess.set(ws.playerId, ws);
        console.log(`[+] ${ws.playerId} dolaczyl do sesji ${ws.session}`);
        return;
      }

      if (msg.type === "pos") {
        ws.x = Number(msg.x) || 0;
        ws.y = Number(msg.y) || 0;
        ws.z = Number(msg.z) || 0;
        ws.dim = Number(msg.dim) || 0;
        return;
      }

      return;
    }

    // Binarna ramka = audio Opus od tego klienta
    if (!ws.playerId || !ws.session) return;
    const sess = sessions.get(ws.session);
    if (!sess) return;

    const idBuf = Buffer.from(ws.playerId, "utf8");
    const header = Buffer.from([idBuf.length]);
    const packet = Buffer.concat([header, idBuf, data]);

    // Log diagnostyczny raz na ok. 1 sekunde na nadawce (ramka = ~20ms,
    // wiec co 50-ta), zeby zobaczyc w logach Render dokladnie co sie dzieje
    // z kazda proba przekazania audio - bez zalewania logu co 20ms.
    ws.frameCount = (ws.frameCount || 0) + 1;
    const debugFrame = ws.frameCount % 50 === 1;

    if (debugFrame) {
      console.log(`[audio] ${ws.playerId} sesja="${ws.session}" pozycja=(${ws.x.toFixed(1)}, ${ws.y.toFixed(1)}, ${ws.z.toFixed(1)}) dim=${ws.dim} uczestnicy_sesji=${sess.size}`);
      if (sess.size <= 1) {
        console.log(`  [!] Jestes jedynym graczem w tej sesji - nikt inny nie jest polaczony pod session="${ws.session}"`);
      }
    }

    for (const [otherId, other] of sess) {
      if (otherId === ws.playerId) continue;

      if (other.readyState !== WebSocket.OPEN) {
        if (debugFrame) console.log(`  -> ${otherId}: POMINIETO (socket nie jest OPEN)`);
        continue;
      }
      if (other.dim !== ws.dim) {
        if (debugFrame) console.log(`  -> ${otherId}: POMINIETO (inny wymiar: ${other.dim} != ${ws.dim})`);
        continue;
      }

      const dx = other.x - ws.x;
      const dy = other.y - ws.y;
      const dz = other.z - ws.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > MAX_DISTANCE) {
        if (debugFrame) console.log(`  -> ${otherId}: POMINIETO (za daleko: ${dist.toFixed(1)} > ${MAX_DISTANCE} blokow, jego pozycja=(${other.x.toFixed(1)}, ${other.y.toFixed(1)}, ${other.z.toFixed(1)}))`);
        continue;
      }

      other.send(packet, { binary: true });
      if (debugFrame) console.log(`  -> ${otherId}: WYSLANO (dystans ${dist.toFixed(1)})`);
    }
  });

  ws.on("close", () => removeFromSession(ws));
  ws.on("error", () => removeFromSession(ws));
});

// Ping co 30s, zeby wykryc martwe polaczenia (np. gracz wywalil gre bez zamkniecia gniazda)
const interval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) {
      removeFromSession(ws);
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  });
}, 30000);

wss.on("close", () => clearInterval(interval));

server.listen(PORT, () => {
  console.log(`Voice relay dziala na porcie ${PORT} (max dystans: ${MAX_DISTANCE} blokow)`);
});
