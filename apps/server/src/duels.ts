import type { IncomingMessage, Server } from "node:http";

import { WebSocket, WebSocketServer } from "ws";
import type { Update } from "@table-tennis/game";

import { Room } from "./room";

// Abnormal WebSocket termination or a deliberate interruption in the lab.
const interruptions = new Set([1006, 4001]);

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

function connect(
  rooms: Map<string, Room>,
  socket: WebSocket,
  req: IncomingMessage,
  user: string,
): void {
  socket.on("error", () => socket.terminate());
  const query = new URLSearchParams(req.url?.split("?", 2)[1]);
  const id = query.get("room") ?? "";
  const side = query.get("side");
  if (!/^[a-f0-9]{24}$/.test(id) || side !== "home" && side !== "away") {
    socket.close(1008, "Invalid room");
    return;
  }
  if (!rooms.has(id) && rooms.size >= 32) {
    socket.close(1008, "Room limit reached");
    return;
  }
  const room = rooms.get(id) ?? new Room();
  if (!room.join(side, (message) => send(socket, message), user)) {
    socket.close(1008, "Seat occupied");
    return;
  }
  rooms.set(id, room);
  const stopHeartbeat = monitor(socket);
  listen(socket, room, side);
  socket.on("close", (code) => {
    stopHeartbeat();
    room.leave(side, interruptions.has(code));
    if (room.expired(performance.now()))
      rooms.delete(id);
  });
}

export function attachDuels(
  http: Server,
  identify: (req: IncomingMessage) => string | undefined,
): () => void {
  const rooms = new Map<string, Room>();
  const server = new WebSocketServer({
    server: http,
    path: "/lab/socket",
    maxPayload: 8192,
    perMessageDeflate: false,
    verifyClient: ({ req }: { req: IncomingMessage }) => !!identify(req),
  });
  // Keep the clock through a brief disconnect, but let an empty Pi sleep.
  let stopClock: (() => void) | undefined;
  function advance(): void {
    const now = performance.now();
    for (const [id, room] of rooms) {
      if (room.expired(now))
        rooms.delete(id);
      else
        room.advance(now);
    }
    if (!rooms.size) {
      stopClock?.();
      stopClock = undefined;
    }
  }
  server.on("connection", (socket, req) => {
    const user = identify(req);
    if (!user)
      return socket.terminate();
    connect(rooms, socket, req, user);
    if (rooms.size && !stopClock) {
      const timer = setInterval(advance, 1000 / 60);
      stopClock = () => clearInterval(timer);
    }
  });
  return () => {
    stopClock?.();
    server.close();
    for (const socket of server.clients)
      socket.terminate();
  };
}

function listen(socket: WebSocket, room: Room, side: "home" | "away"): void {
  socket.on("message", (data) => {
    try {
      if (Buffer.isBuffer(data) && room.receive(side, JSON.parse(data.toString("utf8"))))
        return;
    } catch {
      // Ignore malformed commands and release their seat.
    }
    socket.close(1008, "Invalid command");
  });
}
