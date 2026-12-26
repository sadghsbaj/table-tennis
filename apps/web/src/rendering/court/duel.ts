import {
  decodeLook,
  DuelOpponent,
  duelPose,
  DuelProbe,
  type CourtContact,
  type DuelProfile,
  type SeatTicket,
  type TickInput,
} from "@table-tennis/game";
import type { Object3D } from "three";

import { networkSession } from "../../online/session";
import { createPartner } from "../partner/partner";
import { gripPose, RemoteMotion } from "../partner/remote";

import { createPracticePaddle, type DrawPaddle } from "./paddle";
import type { DrawPartner, Gaze } from "./practice";

const idle = {
  movement: { right: 0, forward: 0 },
  paddle: { right: 0, forward: 0 },
  primary: { pressed: false, released: false, held: false },
};

export class DuelDrill {
  readonly network: ReturnType<typeof networkSession>;
  profile: DuelProfile = "Mixed";
  probe: DuelProbe;
  private opponent = new DuelOpponent();
  private remote: ReturnType<typeof duelPose>["blade"];
  private previous: ReturnType<typeof duelPose>["blade"];
  private readonly paddle?: DrawPaddle;
  private readonly avatar?: DrawPartner<RemoteMotion>;
  private readonly motion?: RemoteMotion;

  constructor(scene: Object3D, ticket?: SeatTicket) {
    this.network = networkSession(ticket);
    this.probe = new DuelProbe(
      this.profile,
      this.network?.config.side === "away" ? "home" : "away",
    );
    this.previous = this.remote = duelPose(this.probe.live.away).blade;
    if (this.network) {
      this.avatar = createPartner(scene, decodeLook(ticket?.opponent));
      this.motion = new RemoteMotion(this.probe.live);
    } else
      this.paddle = createPracticePaddle(scene, true);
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
    this.motion?.update(this.network?.client.prediction.playback?.remoteAge ?? live.age, contacts);
    return contacts;
  }

  draw(alpha: number, gaze: Gaze): void {
    this.paddle?.(this.previous, this.remote, alpha);
    if (this.motion)
      this.avatar?.(
        gripPose(this.previous),
        gripPose(this.remote),
        alpha,
        this.motion,
        this.motion.time(alpha),
        gaze,
      );
  }
}
