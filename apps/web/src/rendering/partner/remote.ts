import {
  createBallMachine,
  duelPose,
  PLAYER_TOSS_TICKS,
  presentBall,
  SIMULATION_HZ,
  type CourtContact,
  type Duel,
  type PaddlePose,
} from "@table-tennis/game";
import { MathUtils, Vector3 } from "three";

const { clamp, lerp, smoothstep } = MathUtils;

// The rig's grip is on the other face. Turn about the blade's own long
// axis, preserving both the rubber plane and the end of the handle.
export function gripPose(blade: PaddlePose): PaddlePose {
  return { ...blade, yaw: blade.yaw - Math.PI, roll: -blade.roll };
}

// Each ankle stays planted until it takes a step. Only the leading foot
// releases immediately when the player starts moving sideways.
class Shuffle {
  private readonly feet: RemotePose["feet"];
  private start = new Vector3();
  private end = new Vector3();
  private progress = 1;
  private next: 0 | 1 = 0;

  constructor(feet: RemotePose["feet"]) {
    this.feet = feet;
  }

  reset(root: Vector3): void {
    this.progress = 1;
    for (const foot of this.feet)
      foot.copy(root);
  }

  private begin(root: Vector3, velocity: Vector3): void {
    const [a, b] = this.feet;
    const left = a.distanceTo(root);
    const right = b.distanceTo(root);
    if (Math.max(left, right) < 0.055)
      return;
    if (Math.min(left, right) < 0.055)
      this.next = left > right ? 0 : 1;
    else if (a.distanceTo(b) < 0.04)
      this.next = velocity.x < 0 ? 0 : 1;
    this.start.copy(this.feet[this.next]);
    this.end.copy(root).addScaledVector(velocity, 0.085);
    this.progress = 0;
  }

  step(root: Vector3, velocity: Vector3, seconds: number): void {
    if (this.progress >= 1)
      this.begin(root, velocity);
    if (this.progress >= 1)
      return;
    const foot = this.feet[this.next];
    this.progress = Math.min(1, this.progress + seconds / 0.125);
    foot.lerpVectors(this.start, this.end, smoothstep(this.progress, 0, 1));
    foot.y = Math.min(0.032, this.start.distanceTo(this.end) * 0.17) *
      Math.sin(this.progress * Math.PI) ** 2;
    if (this.progress === 1)
      this.next = this.next === 0 ? 1 : 0;
  }
}

// Sample the body on the same pair of ticks as the rendered blade.
// Keep the two simulation endpoints untouched when drawing extra frames.
export class RemotePose {
  readonly root = new Vector3();
  readonly feet = [new Vector3(), new Vector3()] as const;
  readonly toss = new Vector3();
  setback = 0;
  turn = 0;
  phase = 0;
  swing = 0;
  forehand = 0;
  short = 0;

  sample(from: RemotePose, to = from, alpha = 0): this {
    this.root.lerpVectors(from.root, to.root, alpha);
    this.feet[0].lerpVectors(from.feet[0], to.feet[0], alpha);
    this.feet[1].lerpVectors(from.feet[1], to.feet[1], alpha);
    this.toss.lerpVectors(from.toss, to.toss, alpha);
    this.setback = lerp(from.setback, to.setback, alpha);
    this.turn = lerp(from.turn, to.turn, alpha);
    this.phase = lerp(from.phase, to.phase, alpha);
    this.swing = lerp(from.swing, to.swing, alpha);
    this.forehand = lerp(from.forehand, to.forehand, alpha);
    this.short = lerp(from.short, to.short, alpha);
    return this;
  }
}

// Presentation only. The receiver has actual stance and blade samples,
// but no access to the other player's intended destination or shot plan.
export class RemoteMotion extends RemotePose {
  readonly game: Duel;
  private readonly previous = new RemotePose();
  private readonly display = new RemotePose();
  private readonly shuffle = new Shuffle(this.feet);
  private readonly nextBall = createBallMachine().ball;
  private velocity = new Vector3();
  private feed = -1;
  private last = 0;
  private contact = -Infinity;
  private depth = 0;
  private drive = 0;
  age = 0;

  constructor(game: Duel) {
    super();
    this.game = game;
    this.update(0, []);
  }

  update(age: number, hits: CourtContact[]): void {
    const { game } = this;
    const { x, z, blade } = duelPose(game.away);
    const dt = (age - this.age) / SIMULATION_HZ;
    const reset = this.feed !== game.feed || dt < 0 || dt > 0.1;
    if (!reset && dt > 0)
      this.previous.sample(this);
    this.last = reset ? age : this.age;
    this.age = age;
    this.feed = game.feed;
    if (reset) {
      this.contact = -Infinity;
      this.swing = this.phase = this.drive = 0;
      this.forehand = (1 + Math.cos(blade.yaw)) / 2;
      this.short = 0;
      this.velocity.set(0, 0, 0);
    } else if (dt > 0) {
      this.velocity.set((x - this.root.x) / dt, 0, (z - this.root.z) / dt).clampLength(0, 2.5);
    }
    this.root.set(x, 0, z);
    if (reset)
      this.shuffle.reset(this.root);
    else if (dt > 0)
      this.shuffle.step(this.root, this.velocity, dt);
    this.positionToss(reset);
    // The serve already has its own follow-through in the recorded clip.
    if (
      game.service.phase === "live" &&
      hits.some((hit) => hit.kind === "paddle" && hit.seat === "away:1")
    )
      this.contact = age;
    this.stroke(blade, reset ? 0 : dt);
    this.balance(blade, dt, reset);
  }

  // The serve clip brings the chest forward as the player draws the
  // paddle in. Shift weight back over the planted feet to make room.
  // Anticipate the turning rim and ease out more slowly after the hit.
  private balance(blade: PaddlePose, dt: number, reset: boolean): void {
    const { feed, time } = this.opening(this.age);
    const x = blade.position.x - this.root.x;
    const close = 1 - smoothstep(Math.abs(x), 0.25, 0.55);
    // Pivot through the trunk when the playing hand crosses the chest.
    // A turn of the handle changes which side of the rubber the wrist is on.
    const across = x + 0.13 * (1 + Math.cos(blade.yaw));
    const twist = 0.63 * smoothstep(across, -0.05, 0.47) * (1 - feed);
    this.turn = reset ? twist : MathUtils.damp(this.turn, twist, 27, dt);
    const draw = Math.max(0, 0.29 - (blade.position.z - this.root.z));
    const turn = 0.04 * Math.abs(Math.sin(blade.yaw));
    const toss = 0.16 * feed * smoothstep(time, 1.1, 1.44);
    const goal = Math.max(toss, Math.min(0.25, close * (draw + turn + 0.035 * this.swing)));
    this.setback = reset
      ? goal
      : MathUtils.damp(this.setback, goal, goal > this.setback ? 42 : 12, dt);
  }

  time(alpha: number): number {
    return this.last + (this.age - this.last) * alpha;
  }

  at(age: number): RemotePose {
    if (this.last === this.age || age >= this.age)
      return this;
    const alpha = Math.max(0, (age - this.last) / (this.age - this.last));
    return this.display.sample(this.previous, this, alpha);
  }

  // After the point, return the free hand to the next toss gradually.
  // The old ball can still be rolling across the floor during this time.
  private setup(age: number): number {
    const { match, outcome, restartAt } = this.game;
    if (!outcome || match.winner || match.server !== "bot")
      return 0;
    return smoothstep((age - restartAt) / SIMULATION_HZ, -0.36, 0);
  }

  private positionToss(reset: boolean): void {
    const { away, service, ball } = this.game;
    const serving = service.seat === "away:1";
    if (this.setup(this.age) || reset && serving && service.phase === "toss") {
      presentBall(this.nextBall, away.player);
      const { x, y, z } = this.nextBall.position;
      this.toss.set(-x, y, -z);
    } else if (serving && service.phase === "ready")
      this.toss.copy(ball.position);
  }

  opening(age: number): { elapsed: number; feed: number; time: number } {
    const { service } = this.game;
    const setup = this.setup(age);
    if (setup)
      return { elapsed: age / SIMULATION_HZ, feed: setup, time: 1.1 };
    const ready = service.phase === "ready";
    const ticks = ready ? -PLAYER_TOSS_TICKS : age - service.at;
    const elapsed = ticks / SIMULATION_HZ;
    const feed = service.seat === "away:1" ? 1 - smoothstep(elapsed, 0.09, 0.48) : 0;
    const time = clamp(1.65 + 0.55 * ticks / PLAYER_TOSS_TICKS, 1.1, 2.6);
    return { elapsed: age / SIMULATION_HZ, feed, time };
  }

  private stroke(blade: PaddlePose, dt: number): void {
    const depth = blade.position.z - this.root.z;
    const travel = depth - this.depth;
    this.depth = depth;
    if (dt <= 0)
      return;
    const { ball, outcome } = this.game;
    const since = (this.age - this.contact) / SIMULATION_HZ;
    const arrival = (ball.position.z - blade.position.z) / Math.max(1, -ball.velocity.z);
    const loading = this.phase > 0 && this.phase <= 0.7;
    const approaching = !outcome &&
      ball.velocity.z < -1 &&
      arrival < (loading ? 0.65 : 0.38) &&
      arrival > -0.035;
    const follow = since < 0.46;
    let weight = 0;
    if (approaching) {
      // Friction can slow the ball abruptly at the bounce. Hold the
      // loaded pose while it arrives instead of rewinding the clip.
      if (this.phase > 0.7)
        this.phase = 0;
      const target = 0.7 * clamp(1 - arrival / 0.38, 0, 1);
      this.phase = clamp(target, this.phase, this.phase + 3.8 * dt);
      const gap = ball.position.x + arrival * ball.velocity.x - blade.position.x;
      weight = smoothstep(this.phase, 0, 0.36) * (1 - smoothstep(Math.abs(gap), 0.16, 0.63));
    } else if (follow) {
      this.phase = Math.min(this.phase + 4 * dt, 0.7 + 0.9 * since / 0.46);
      weight = 1 - smoothstep(since, 0.14, 0.46);
    }
    // A compact block uses less trunk rotation than a drive. Measure the
    // stroke relative to the feet, and finish on the face used at contact.
    if (since > 0.16)
      this.forehand = MathUtils.damp(this.forehand, (1 + Math.cos(blade.yaw)) / 2, 25, dt);
    if (approaching || since < dt) {
      const push = smoothstep(travel / dt, 0.55, 2.8);
      this.drive = MathUtils.damp(this.drive, push, push > this.drive ? 38 : 8, dt);
    } else if (!follow)
      this.drive = 0;
    this.swing = MathUtils.damp(this.swing, weight * (0.42 + this.drive * 0.36), 25, dt);
    this.short = MathUtils.damp(this.short, smoothstep(depth, 0.51, 0.81), 25, dt);
  }
}
