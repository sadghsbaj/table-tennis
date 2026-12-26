import {
  DuelOpponent,
  duelPose,
  DuelProbe,
  type CourtContact,
  type DuelProfile,
  type TickInput,
} from "@table-tennis/game";

import { networkSession } from "../../online/session";

import type { DrawPaddle } from "./paddle";

const idle = {
  movement: { right: 0, forward: 0 },
  paddle: { right: 0, forward: 0 },
  primary: { pressed: false, released: false, held: false },
};

export class DuelDrill {
  readonly network = networkSession();
  profile: DuelProfile = "Mixed";
  probe = new DuelProbe(this.profile);
  private opponent = new DuelOpponent();
  private remote = duelPose(this.probe.live.away).blade;
  private previous = this.remote;
  private readonly paddle: DrawPaddle;

  constructor(paddle: DrawPaddle) {
    this.paddle = paddle;
  }

  get finished(): boolean {
    return !this.network && !!this.probe.live.match.winner;
  }

  restart(first: "home" | "away"): void {
    if (this.network)
      return this.network.client.restart();
    this.probe = new DuelProbe(this.profile, first);
    this.opponent = new DuelOpponent();
    this.remote = this.previous = duelPose(this.probe.live.away).blade;
  }

  step(block: boolean, input: TickInput = idle): CourtContact[] {
    const { live } = this.probe;
    const home = { ...input, block, manual: live.home.hand.paddle.manual };
    const contacts = this.network
      ? this.network.step(live, home)
      : this.probe.step({
        home,
        away: this.opponent.sample(live, "away"),
      });
    this.previous = this.remote;
    this.remote = duelPose(live.away).blade;
    return contacts;
  }

  draw(alpha: number): void {
    this.paddle(this.previous, this.remote, alpha);
  }
}
