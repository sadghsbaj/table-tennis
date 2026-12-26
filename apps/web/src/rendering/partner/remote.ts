import {
  duelPose,
  PLAYER_TOSS_TICKS,
  SIMULATION_HZ,
  type CourtContact,
  type Duel,
  type PaddlePose,
} from "@table-tennis/game";
import { MathUtils, Vector3 } from "three";

const { clamp, smoothstep } = MathUtils;

// The rig's grip is on the other face. Turn about the blade's own long
// axis, preserving both the rubber plane and the end of the handle.
export function gripPose(blade: PaddlePose): PaddlePose {
  return { ...blade, yaw: blade.yaw - Math.PI, roll: -blade.roll };
}

// Each ankle stays planted until it takes a step. Only the leading foot
// releases immediately when the player starts moving sideways.
class Shuffle {
  readonly feet = [new Vector3(), new Vector3()] as const;
  private start = new Vector3();
  private end = new Vector3();
  private progress = 1;
  private next: 0 | 1 = 0;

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

// Presentation only. The receiver has actual stance and blade samples,
// but no access to the other player's intended destination or shot plan.
export class RemoteMotion {
  readonly game: Duel;
  readonly root = new Vector3();
  readonly shuffle = new Shuffle();
  readonly toss = new Vector3();
  private velocity = new Vector3();
  private feed = -1;
  private last = 0;
  private contact = -Infinity;
  setback = 0;
  phase = 0;
  swing = 0;
  forehand = 0;
  short = 0;
  age = 0;

  constructor(game: Duel) {
    this.game = game;
    this.update(0, []);
  }

  update(age: number, hits: CourtContact[]): void {
    const { game } = this;
    const { x, z, blade } = duelPose(game.away);
    const dt = (age - this.age) / SIMULATION_HZ;
    const reset = this.feed !== game.feed || dt < 0 || dt > 0.1;
    this.last = reset ? age : this.age;
    this.age = age;
    this.feed = game.feed;
    if (reset) {
      this.contact = -Infinity;
      this.swing = this.phase = 0;
      this.velocity.set(0, 0, 0);
    } else if (dt > 0) {
      this.velocity.set((x - this.root.x) / dt, 0, (z - this.root.z) / dt).clampLength(0, 2.5);
    }
    this.root.set(x, 0, z);
    if (reset)
      this.shuffle.reset(this.root);
    else if (dt > 0)
      this.shuffle.step(this.root, this.velocity, dt);
    if (game.service.seat === "away:1" && game.service.phase === "ready")
      this.toss.copy(game.ball.position);
    if (hits.some((hit) => hit.kind === "paddle" && hit.seat === "away:1"))
      this.contact = age;
    this.stroke(blade, reset ? 0 : dt);
    this.balance(blade, dt, reset);
  }

  // The serve clip brings the chest forward as the player draws the
  // paddle in. Shift weight back over the planted feet to make room.
  // Anticipate the turning rim and ease out more slowly after the hit.
  private balance(blade: PaddlePose, dt: number, reset: boolean): void {
    const { feed, time } = this.opening(this.age);
    const close = 1 - smoothstep(Math.abs(blade.position.x - this.root.x), 0.25, 0.55);
    const draw = Math.max(0, 0.29 - (blade.position.z - this.root.z));
    const turn = 0.1 * Math.abs(Math.sin(blade.yaw));
    const toss = 0.16 * feed * smoothstep(time, 1.1, 1.44);
    const goal = Math.max(toss, Math.min(0.25, close * (draw + turn + 0.04 * this.swing)));
    this.setback = reset
      ? goal
      : MathUtils.damp(this.setback, goal, goal > this.setback ? 42 : 12, dt);
  }

  time(alpha: number): number {
    return this.last + (this.age - this.last) * alpha;
  }

  opening(age: number): { elapsed: number; feed: number; time: number } {
    const { service } = this.game;
    const ready = service.phase === "ready";
    const ticks = ready ? -PLAYER_TOSS_TICKS : age - service.at;
    const elapsed = ticks / SIMULATION_HZ;
    const feed = service.seat === "away:1" ? 1 - smoothstep(elapsed, 0.09, 0.48) : 0;
    const time = clamp(1.65 + 0.55 * ticks / PLAYER_TOSS_TICKS, 1.1, 2.6);
    return { elapsed: age / SIMULATION_HZ, feed, time };
  }

  private stroke(blade: PaddlePose, dt: number): void {
    const { ball, outcome } = this.game;
    // Anticipate only while the displayed ball travels towards this
    // player. Start follow-through on actual contact, fade out a miss.
    const arrival = (ball.position.z - blade.position.z) / Math.max(1, -ball.velocity.z);
    const approaching = !outcome && ball.velocity.z < -1 && arrival < 0.38 && arrival > -0.035;
    const since = (this.age - this.contact) / SIMULATION_HZ;
    const target = approaching
      ? 0.7 * clamp(1 - arrival / 0.38, 0, 1)
      : 0.7 + 0.9 * Math.min(1, since / 0.46);
    const weight = approaching ? smoothstep(target, 0, 0.36) : 1 - smoothstep(since, 0.17, 0.46);
    const blend = 1 - Math.exp(-dt * 25);
    this.swing += (weight * 0.68 - this.swing) * blend;
    if (approaching || since < 0.46)
      this.phase = target;
    this.forehand += ((1 + Math.cos(blade.yaw)) / 2 - this.forehand) * blend;
    this.short += (smoothstep(blade.position.z - this.root.z, 0.51, 0.81) - this.short) * blend;
  }
}
