import type { SocialAction, SocialState } from "@table-tennis/game";

export type ConnectionState = "Connecting" | "Online" | "Reconnecting" | "Other tab";

export function onlineUrl(path: string): URL {
  const url = new URL(path, location.origin);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  // Stand-ins for different SSO users during local two-window tests.
  if (import.meta.env.DEV) {
    const chosen = new URLSearchParams(location.search).get("player");
    let alias = "Player";
    try {
      alias = chosen ||
        sessionStorage.getItem("local-player") ||
        "Player-" + crypto.getRandomValues(new Uint16Array(1))[0];
      sessionStorage.setItem("local-player", alias);
    } catch {
      alias = chosen || alias;
    }
    url.searchParams.set("player", alias);
  }
  return url;
}

export class Social {
  private socket?: WebSocket;
  private retry = 0;
  private attempts = 0;
  private busy = false;

  connect(update: (state: ConnectionState, data?: SocialState) => void): void {
    this.dispose();
    update(this.attempts ? "Reconnecting" : "Connecting");
    const socket = new WebSocket(onlineUrl("/online"));
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket === socket)
        this.send({ type: "busy", active: this.busy });
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket)
        return;
      this.attempts = 0;
      update("Online", JSON.parse(data));
    };
    socket.onclose = ({ code }) => {
      if (this.socket !== socket)
        return;
      this.socket = undefined;
      if (code === 4009) {
        update("Other tab");
        return;
      }
      update("Reconnecting");
      this.retry = window.setTimeout(
        () => this.connect(update),
        Math.min(6000, 400 * 2 ** this.attempts++),
      );
    };
  }

  send(action: SocialAction): void {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(action));
  }

  playing(active: boolean): void {
    if (active !== this.busy) {
      this.busy = active;
      this.send({ type: "busy", active });
    }
  }

  dispose(): void {
    clearTimeout(this.retry);
    const socket = this.socket;
    this.socket = undefined;
    socket?.close();
  }
}
