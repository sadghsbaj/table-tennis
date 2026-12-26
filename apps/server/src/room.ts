import {
  createDuel,
  duelCheck,
  MAX_LEAD,
  SIMULATION_HZ,
  stepDuel,
  unpackInput,
  validSample,
  type Command,
  type Sample,
  type Team,
  type Update,
} from "@table-tennis/game";

interface Peer {
  send: (message: Update) => void;
  ready: boolean;
  rtt: number;
  queue: Sample[];
}

const STEP = 1000 / SIMULATION_HZ;

export class Room {
  private seats: Partial<Record<Team, Peer>> = {};
  private owners: Partial<Record<Team, string>> = {};
  private game: ReturnType<typeof createDuel>;
  private epoch = 0;
  private due = 0;
  private expiresAt = 0;

  constructor(first: Team = "away") {
    this.game = createDuel(first);
  }

  get empty(): boolean {
    return !this.seats.home && !this.seats.away;
  }

  join(side: Team, send: Peer["send"], user = "local"): boolean {
    // Hold the original seat across a reconnect. Solo lab uses both seats.
    if (this.seats[side] || this.owners[side] && this.owners[side] !== user)
      return false;
    this.owners[side] = user;
    this.seats[side] = { send, ready: false, rtt: 0, queue: [] };
    this.transition();
    return true;
  }

  // Both solo clients share a physical link. Give them a short window
  // to rejoin after an involuntary drop, even if neither socket survives.
  expired(now: number): boolean {
    return this.empty && now >= this.expiresAt;
  }

  leave(side: Team, interrupted = false): void {
    this.seats[side] = undefined;
    this.expiresAt = interrupted ? performance.now() + 15000 : 0;
    this.transition();
  }

  private get playing(): boolean {
    return !!this.seats.home?.ready && !!this.seats.away?.ready && !this.game.match.winner;
  }

  private state(): Extract<Update, { type: "state" }> {
    const { home, away } = this.seats;
    return {
      type: "state",
      game: this.game,
      epoch: this.epoch,
      connected: !!home && !!away,
      playing: this.playing,
    };
  }

  private broadcast(message: Update): void {
    this.seats.home?.send(message);
    this.seats.away?.send(message);
  }

  // Drop only uncommitted inputs when a player pauses or changes.
  private transition(): void {
    this.epoch++;
    this.due = performance.now() + STEP;
    for (const seat of [this.seats.home, this.seats.away])
      if (seat)
        seat.queue.length = 0;
    this.broadcast(this.state());
  }

  receive(side: Team, cmd: Command): boolean {
    const seat = this.seats[side];
    if (!seat || !cmd)
      return false;
    switch (cmd.type) {
      case "ping":
        return this.ping(side, seat, cmd);
      case "ready":
        return this.ready(seat, cmd.active);
      case "reset":
        if (cmd.epoch === this.epoch) {
          this.game = createDuel(this.game.match.first === "player" ? "away" : "home");
          this.transition();
        }
        return true;
      case "sync":
        if (cmd.epoch === this.epoch)
          this.transition();
        return true;
      case "input":
        return this.enqueue(seat, cmd);
      default:
        return false;
    }
  }

  private ready(seat: Peer, active: boolean): boolean {
    if (typeof active !== "boolean")
      return false;
    if (seat.ready !== active) {
      seat.ready = active;
      this.transition();
    }
    return true;
  }

  private ping(side: Team, seat: Peer, cmd: Extract<Command, { type: "ping" }>): boolean {
    if (!Number.isFinite(cmd.time) || !Number.isFinite(cmd.rtt))
      return false;
    seat.rtt = cmd.rtt;
    const peer = this.seats[side === "home" ? "away" : "home"];
    seat.send({ type: "pong", time: cmd.time, peer: peer?.rtt ?? 0 });
    return true;
  }

  private enqueue(seat: Peer, cmd: Extract<Command, { type: "input" }>): boolean {
    if (cmd.epoch !== this.epoch || !this.playing)
      return true;
    const { tick, samples } = cmd;
    if (
      tick !== this.game.tick + seat.queue.length + 1 ||
      !Array.isArray(samples) ||
      !samples.length ||
      samples.length + seat.queue.length > MAX_LEAD ||
      !samples.every(validSample)
    )
      return false;
    seat.queue.push(...samples);
    return true;
  }

  advance(now: number): void {
    const { home, away } = this.seats;
    if (!home || !away || !this.playing)
      return;
    // Keep a small catch-up budget after a late packet. Neither a fast
    // sender nor a backlog can run the authority ahead of wall time.
    this.due = Math.max(this.due, now - MAX_LEAD * STEP);
    const pairs: [Sample, Sample][] = [];
    while (now >= this.due && pairs.length < 8 && !this.game.match.winner) {
      const a = home.queue[0];
      const b = away.queue[0];
      if (!a || !b)
        break;
      home.queue.shift();
      away.queue.shift();
      pairs.push([a, b]);
      this.due += STEP;
      stepDuel(this.game, { home: unpackInput(a), away: unpackInput(b) });
    }
    if (pairs.length)
      this.broadcast({
        type: "frame",
        skew: home.queue.length - away.queue.length,
        epoch: this.epoch,
        tick: this.game.tick,
        pairs,
        check: duelCheck(this.game),
      });
    if (this.game.match.winner)
      this.transition();
  }
}
