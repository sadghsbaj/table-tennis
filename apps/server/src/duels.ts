import type { IncomingMessage, Server } from "node:http";

import { WebSocket, WebSocketServer } from "ws";
import type { Command, SocialAction, SocialState, Team, Update } from "@table-tennis/game";

import { LobbyDirectory, type Presence } from "./lobby";
import { Room } from "./room";

type Rooms = Map<string, Room>;

function monitor(socket: WebSocket, interval: number): void {
  let alive = true;
  const timer = setInterval(
    () => {
      if (!alive)
        return socket.terminate();
      alive = false;
      socket.ping();
    },
    interval,
  );
  socket.on("pong", () => {
    alive = true;
  });
  socket.once("close", () => clearInterval(timer));
}

function send(socket: WebSocket, message: Update | SocialState): void {
  if (socket.bufferedAmount > 128 * 1024)
    socket.terminate();
  else if (socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(message));
}

function listen<T>(socket: WebSocket, receive: (value: T) => boolean): void {
  socket.on("message", (data) => {
    try {
      if (Buffer.isBuffer(data) && receive(JSON.parse(data.toString("utf8"))))
        return;
    } catch {
      // Ignore malformed commands and release their seat.
    }
    socket.close(1008, "Invalid command");
  });
}

function displayName(req: IncomingMessage): string {
  const name = req.headers["x-auth-name"];
  if (typeof name !== "string")
    return "Player";
  // Node exposes the original HTTP header bytes as Latin-1.
  const text = Buffer.from(name, "latin1").toString("utf8");
  return (text.includes("\ufffd") ? name : text).trim().slice(0, 64) || "Player";
}

function presence(directory: LobbyDirectory, socket: WebSocket, user: string, name: string): void {
  const link: Presence = {
    publish: (state) => send(socket, state),
    replace: () => socket.close(4009, "Active in another tab"),
  };
  directory.connect(user, name, link, Date.now());
  let since = Date.now();
  let count = 0;
  listen<SocialAction>(socket, (action) => {
    const now = Date.now();
    if (now - since > 1000) {
      count = 0;
      since = now;
    }
    if (++count > 24)
      return false;
    directory.receive(user, link, action, now);
    return true;
  });
  socket.once("close", () => directory.disconnect(user, link, Date.now()));
}

function play(
  rooms: Rooms,
  id: string,
  room: Room,
  side: Team,
  socket: WebSocket,
  user: string,
  lab: boolean,
): (() => void) | undefined {
  if (!room.join(side, (message) => send(socket, message), user)) {
    socket.close(1008, "Seat occupied");
    return;
  }
  rooms.set(id, room);
  let attached = true;
  listen<Command>(
    socket,
    (cmd) => attached && (lab || cmd.type !== "reset") && room.receive(side, cmd),
  );
  function detach(code: number): void {
    if (!attached)
      return;
    attached = false;
    room.leave(side, code === 1006 || code === 4001);
    if (room.expired(performance.now()) && rooms.get(id) === room)
      rooms.delete(id);
  }
  socket.once("close", detach);
  return () => {
    detach(1000);
    socket.close(1008, "Seat released");
  };
}

function labDuel(rooms: Rooms, socket: WebSocket, user: string, query: URLSearchParams): void {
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
  play(rooms, id, rooms.get(id) ?? new Room(), side, socket, user, true);
}

function advance(rooms: Rooms): void {
  const now = performance.now();
  for (const [id, room] of rooms) {
    if (room.expired(now))
      rooms.delete(id);
    else
      room.advance(now);
  }
}

export function attachDuels(
  http: Server,
  identify: (req: IncomingMessage) => string | undefined,
): () => void {
  const rooms: Rooms = new Map();
  const directory = new LobbyDirectory();
  const expiry = setInterval(() => directory.expire(Date.now()), 2000);
  const server = new WebSocketServer({
    server: http,
    maxPayload: 8192,
    perMessageDeflate: false,
    verifyClient: ({ req }: { req: IncomingMessage }) => !!identify(req),
  });
  let stopClock: (() => void) | undefined;
  function step(): void {
    advance(rooms);
    if (!rooms.size) {
      stopClock?.();
      stopClock = undefined;
    }
  }
  server.on("connection", (socket, req) => {
    socket.on("error", () => socket.terminate());
    const user = identify(req);
    if (!user)
      return socket.terminate();
    route(directory, rooms, socket, req, user);
    if (rooms.size && !stopClock) {
      const timer = setInterval(step, 1000 / 60);
      stopClock = () => clearInterval(timer);
    }
  });
  return () => {
    clearInterval(expiry);
    stopClock?.();
    server.close();
    for (const socket of server.clients)
      socket.terminate();
  };
}

function route(
  directory: LobbyDirectory,
  rooms: Rooms,
  socket: WebSocket,
  req: IncomingMessage,
  user: string,
): void {
  const [path, params] = req.url?.split("?", 2) ?? [];
  const query = new URLSearchParams(params);
  monitor(socket, path === "/online" ? 8000 : 2500);
  if (path === "/online")
    return presence(directory, socket, user, displayName(req));
  if (path === "/lab/socket")
    labDuel(rooms, socket, user, query);
  else {
    const seat = path === "/online/play" && directory.seat(user, query.get("token") ?? "");
    if (!seat)
      return socket.close(1008, "No active match");
    const release = play(rooms, seat.id, seat.room, seat.side, socket, user, false);
    if (release)
      seat.attach(release);
  }
}
