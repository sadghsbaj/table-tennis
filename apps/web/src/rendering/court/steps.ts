import {
  FOOTWORK,
  SIMULATION_HZ,
  type PlayerState,
  type TeamRally,
  type Training,
} from "@table-tennis/game";

import { counterMotion, LEAD, READY_X, RECOVERY, TRAIL } from "../partner/motion";

export interface Footfall {
  away: boolean;
  offset: number;
  effort: number;
  skid: number;
}

export type StepListener = (event: Footfall) => void;

// Cross the same ankle planting times used by footTarget, once per tick.
// The trailing shoe carries less weight. A long lunge brakes on the lead foot.
export function partnerStep(
  training: Pick<Training, "counter" | "age">,
  listenerX: number,
): Footfall | undefined {
  const { counter, age } = training;
  if (!counter)
    return;
  // The last landing ends the clip, so look up the pose just before it.
  const stroke = counterMotion(counter, age - 1);
  if (!stroke)
    return;
  const { dx, dz, wind } = stroke;
  const seconds = (age - counter.at) / SIMULATION_HZ;
  const reach = Math.hypot(dx, dz);
  if (reach < 0.095)
    return;
  const returning = seconds > 0;
  const plant = (foot: typeof LEAD): boolean => {
    const time = returning ? (1 - foot.start) * RECOVERY : (foot.end - 1) * wind;
    return seconds >= time && (age - 1 - counter.at) / SIMULATION_HZ < time;
  };
  const lead = plant(LEAD);
  if (!lead && !plant(TRAIL))
    return;
  const side = Math.sign(Math.abs(dx) > Math.abs(dz) ? dx : -dz);
  const effort = Math.min(1, reach / (returning ? RECOVERY : wind));
  return {
    away: true,
    offset: READY_X + (returning ? 0 : dx) + side * (lead ? 0.22 : -0.22) - listenerX,
    effort: effort * (lead && !returning ? 1 : 0.55),
    skid: lead && !returning && reach > 0.48 && reach / wind > 1.25
      ? Math.min(1, (reach / wind - 0.7) * 0.8)
      : 0,
  };
}

// A small stance adjustment need not move either shoe. Accumulate travel
// until the next plant and reserve rubber squeal for a fast stop or cut.
export class Stride {
  private travel = 0;
  private side = 1;
  private previous = 0;
  private cooldown = 0;
  private brakeCooldown = 0;
  private squeakCooldown = 0;

  // Share one quiet interval across both players, including between points.
  // Keep the underlying shoe plant audible even when the squeak is suppressed.
  update(
    player: PlayerState,
    training: Training | undefined,
    emit: StepListener,
    team?: TeamRally,
  ): void {
    this.squeakCooldown--;
    this.play(this.step(player), emit);
    if (training)
      this.play(partnerStep(training, player.position.x), emit);
    if (team)
      for (const actor of [team.mate, team.left, team.right]) {
        if (actor.withdrawing)
          continue;
        const step = partnerStep({ counter: actor.counter, age: team.age }, 0);
        if (!step)
          continue;
        step.offset = actor.origin + (actor.home ? -step.offset : step.offset) - player.position.x;
        step.away = !actor.home;
        step.effort *= 0.65;
        step.skid = 0;
        this.play(step, emit);
      }
  }

  private play(step: Footfall | undefined, emit: StepListener): void {
    if (!step)
      return;
    if (this.squeakCooldown > 0)
      step.skid = 0;
    if (step.skid > 0)
      this.squeakCooldown = 2.5 * SIMULATION_HZ;
    emit(step);
  }

  private step({ velocity }: PlayerState): Footfall | undefined {
    const speed = Math.hypot(velocity.x, velocity.z);
    const movingFast = Math.abs(this.previous) > FOOTWORK.sideSpeed * 0.75;
    const brake = Math.abs(this.previous) - Math.sign(this.previous) * velocity.x;
    this.previous = velocity.x;
    this.cooldown--;
    this.brakeCooldown--;
    if (speed < 0.08) {
      this.travel = 0;
      return;
    }
    this.travel += speed / SIMULATION_HZ;
    const plant = this.brakeCooldown <= 0 ? Math.min(1, Math.max(0, (brake - 0.31) * 3.8)) : 0;
    if (plant === 0 && (this.cooldown > 0 || this.travel < 0.16))
      return;
    if (plant > 0)
      this.brakeCooldown = SIMULATION_HZ * 0.36;
    this.travel = 0;
    this.cooldown = SIMULATION_HZ * 0.21;
    this.side *= -1;
    const offset = this.side * 0.16 + velocity.x * 0.055;
    // Releasing a key also plants the foot. Only a hard cut squeaks.
    const skid = movingFast && brake > 0.85 ? plant : 0;
    return { away: false, offset, effort: Math.max(plant, speed / FOOTWORK.sideSpeed), skid };
  }
}
