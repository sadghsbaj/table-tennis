import type { Update } from "@table-tennis/game";

import { Delivery, linkFor, type Profile } from "./link";
import { onlineUrl } from "./social";

export interface Connection {
  room: string;
  side: "home" | "away";
  delay: number;
  profile?: Profile;
  peer?: boolean;
  token?: string;
}

interface Listener {
  open(): void;
  close(reason: string): void;
  receive(update: Update): void;
}

export class DuelSocket {
  private socket?: WebSocket;
  private readonly url: URL;
  private readonly upstream: Delivery;
  private readonly downstream: Delivery;
  private readonly listener: Listener;
  private retries = 0;
  private retryTimer = 0;
  private lastMessage = 0;
  reconnects = 0;
  bytes = 0;

  constructor(config: Connection, listener: Listener) {
    this.listener = listener;
    const link = linkFor(config.profile, config.delay, !!config.peer);
    const stream = config.peer ? 2 : 0;
    this.upstream = new Delivery(link, stream);
    this.downstream = new Delivery(link, stream + 1);
    if (config.token) {
      this.url = onlineUrl("/online/play");
      this.url.searchParams.set("token", config.token);
      this.connect();
      return;
    }
    const url = new URL("/lab/socket", location.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("room", config.room);
    url.searchParams.set("side", config.side);
    this.url = url;
    this.connect();
  }

  private connect(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.lastMessage = performance.now();
    socket.onopen = () => {
      if (this.socket === socket)
        this.listener.open();
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket)
        return;
      this.lastMessage = performance.now();
      this.bytes += data.length;
      const update: Update = JSON.parse(data);
      this.downstream.send(
        () => {
          if (update.type === "state" && this.retries) {
            this.reconnects++;
            this.retries = 0;
          }
          this.listener.receive(update);
        },
        update.type === "frame",
      );
    };
    socket.onclose = ({ code, reason }) => {
      if (this.socket !== socket)
        return;
      // On reconnect the old half-open socket may still hold our seat
      // until the next server heartbeat. Never evict an existing player.
      const draining = this.retries > 0 && reason === "Seat occupied";
      this.retry(code === 1008 && !draining ? reason : "", code === 4001 ? 1000 : 350);
    };
  }

  private retry(reason: string, wait: number): void {
    this.dispose();
    if (reason || this.retries >= 5) {
      this.listener.close(reason || "Disconnected");
      return;
    }
    this.listener.close("Reconnecting…");
    this.retryTimer = self.setTimeout(
      () => this.connect(),
      Math.min(3500, wait * 2 ** this.retries++),
    );
  }

  check(now: number): void {
    if (this.socket && now - this.lastMessage > 6000)
      this.retry("", 500);
  }

  send(data: string, input: boolean): void {
    const socket = this.socket;
    if (socket?.readyState !== WebSocket.OPEN)
      return;
    this.bytes += data.length;
    this.upstream.send(
      () => {
        if (socket.readyState === WebSocket.OPEN)
          socket.send(data);
      },
      input,
    );
  }

  interrupt(): void {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.close(4001, "Lab interruption");
  }

  dispose(): void {
    clearTimeout(this.retryTimer);
    this.upstream.clear();
    this.downstream.clear();
    const socket = this.socket;
    this.socket = undefined;
    socket?.close();
  }
}
