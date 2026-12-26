import {
  duelView,
  type CourtContact,
  type Duel,
  type Match,
  type SeatInput,
  type SeatTicket,
} from "@table-tennis/game";

import { DuelClient } from "./client";
import { profileFor } from "./link";
import { Playback } from "./playback";
import type { Connection } from "./socket";

function roomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}

export function networkSession(ticket?: SeatTicket): OnlineSession | undefined {
  if (ticket)
    return new OnlineSession(
      { room: "", token: ticket.token, side: ticket.side, delay: 0 },
      "lobby",
    );
  const params = new URLSearchParams(location.search);
  const mode = params.get("net");
  if (mode !== "solo" && mode !== "host" && mode !== "join")
    return;
  const room = params.get("room") ?? roomId();
  if (mode === "host" && !params.has("room"))
    history.replaceState(null, "", "?net=host&room=" + room + "#duel");
  const side = mode === "join" || mode === "solo" && params.has("serve") ? "away" : "home";
  const delay = mode === "solo" ? Number(params.get("delay")) : 0;
  const profile = mode === "solo" ? profileFor(params.get("link")) : undefined;
  return new OnlineSession(
    { room, side, profile, delay: [60, 120, 200].includes(delay) ? delay : 0 },
    mode,
  );
}

class OnlineSession {
  readonly client: DuelClient;
  readonly config: Connection;
  readonly mode: string;
  readonly invite: string;
  private worker?: Worker;
  private manual = false;
  private revision = 0;

  constructor(config: Connection, mode: string) {
    this.config = config;
    this.mode = mode;
    this.client = new DuelClient(config);
    this.client.prediction.playback = new Playback(config.side);
    this.invite = config.token
      ? ""
      : location.origin + location.pathname + "?net=join&room=" + config.room + "#duel";
    if (mode === "solo") {
      this.worker = new Worker(new URL("./blue.ts", import.meta.url), { type: "module" });
      this.worker.onerror = () => {
        this.client.error = "Blue unavailable";
      };
      this.worker.postMessage({
        ...config,
        peer: true,
        side: config.side === "away" ? "home" : "away",
      });
    }
  }

  get score(): Match {
    return duelView(this.client.prediction.confirmed, this.config.side).match;
  }

  interrupt(): void {
    if (this.mode === "solo" && this.client.playing)
      this.client.socket.interrupt();
  }

  setAutomatic(automatic: boolean): void {
    this.manual = !automatic;
  }

  step(view: Duel, input: SeatInput): CourtContact[] {
    const { client, config } = this;
    client.step({ ...input, manual: this.manual });
    if (input.paddle.flip && client.playing)
      this.manual = true;
    if (client.prediction.live.tick !== view.tick || this.revision !== client.resets) {
      this.revision = client.resets;
      Object.assign(view, duelView(client.prediction.live, config.side));
      // Only a confirmed score can end the match or unlock a rematch.
      const confirmed = duelView(client.prediction.confirmed, config.side);
      view.match = confirmed.match;
      view.outcome = confirmed.outcome;
      view.decision = confirmed.decision;
    }
    return client.prediction.playback?.present(view, client.prediction.lead) ?? [];
  }

  dispose(): void {
    this.worker?.terminate();
    this.client.dispose();
  }
}
