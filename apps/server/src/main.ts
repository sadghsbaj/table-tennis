import type { IncomingMessage } from "node:http";

import { WebSocket, WebSocketServer } from "ws";
import type { Update } from "@table-tennis/game";

import { Room } from "./room";

const rooms = new Map<string, Room>();
// Abnormal WebSocket termination or a deliberate interruption in the lab.
const interruptions = new Set([1006, 4001]);
const server = new WebSocketServer({
  host: "127.0.0.1",
  port: Number(process.env.PORT ?? 8787),
  path: "/lab/socket",
  maxPayload: 8192,
  verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
    URL.canParse(origin) && new URL(origin).host === req.headers.host,
});

server.on("listening", () => {
  const address = server.address();
  if (typeof address === "object" && address) {
    if (process.send)
      process.send(address.port);
    else
      process.stdout.write("Duel server listening on loopback port " + address.port + "\n");
  }
});

function monitor(socket: WebSocket): () => void {
  let alive = true;
  const heartbeat = setInterval(
    () => {
      if (!alive)
        return socket.terminate();
      alive = false;
      socket.ping();
    },
    // Retire a half-open connection before the client watchdog retries.
    2500,
  );
  socket.on("pong", () => {
    alive = true;
  });
  return () => clearInterval(heartbeat);
}

function send(socket: WebSocket, message: Update): void {
  if (socket.bufferedAmount > 128 * 1024)
    socket.terminate();
  else if (socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(message));
}

server.on("connection", (socket, req) => {
  const query = new URL(req.url ?? "/", "http://localhost").searchParams;
  const id = query.get("room") ?? "";
  const side = query.get("side");
  if (!/^[a-f0-9]{24}$/.test(id) || side !== "home" && side !== "away") {
    socket.close(1008, "Invalid room");
    return;
  }
  const room = rooms.get(id) ?? new Room();
  if (!room.join(side, (message) => send(socket, message))) {
    socket.close(1008, "Seat occupied");
    return;
  }
  rooms.set(id, room);
  const stopHeartbeat = monitor(socket);
  socket.on("message", (data) => {
    try {
      if (Buffer.isBuffer(data) && room.receive(side, JSON.parse(data.toString("utf8"))))
        return;
    } catch {
      // Ignore malformed commands and release their seat.
    }
    socket.close(1008, "Invalid command");
  });
  socket.on("error", () => socket.terminate());
  socket.on("close", (code) => {
    stopHeartbeat();
    room.leave(side, interruptions.has(code));
    if (room.expired(performance.now()))
      rooms.delete(id);
  });
});

setInterval(
  () => {
    const now = performance.now();
    for (const [id, room] of rooms) {
      if (room.expired(now))
        rooms.delete(id);
      else
        room.advance(now);
    }
  },
  1000 / 60,
);
process.on("disconnect", () => process.exit());
