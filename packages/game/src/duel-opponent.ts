import { stepCourtFlight } from "./bounce";
import { stepDuel, type Duel, type SeatInput } from "./duel";
import { intercept } from "./partner";
import { READY_DEPTH, type BallState } from "./state";
import { turnBall } from "./team-body";
import { BALL, SIMULATION_HZ, TABLE, type Vector3 } from "./world";
import type { Team } from "./paddle-contact";

// Aim near the end line, stepping in for a short bounce. The feet stay
// behind the planned contact while the hand comes through the ball.
const REACTION = Math.round(0.125 * SIMULATION_HZ);
const CONTACT = 1.35;
const STANCE_GAP = 0.42;
const SWING_LEAD = 0.2;

function contactPoint(ball: BallState, serve: boolean, bounced: boolean): Vector3 | undefined {
  // Read serve pace after the first bounce. Give a deep, fast serve room
  // to rise off the second bounce. Step into a soft one before it drops.
  const depth = serve
    ? Math.max(1.25, Math.min(1.55, CONTACT + 0.3 * (-ball.velocity.z - 4.5)))
    : CONTACT;
  const shot = intercept(ball, 0.88, depth, bounced)?.ball;
  // The grip limits how low the hand can reach over the table. If the
  // ball is already falling below that height, meet it nearer its peak.
  if (!shot || shot.position.y < TABLE.height + 0.16 && shot.velocity.y < 0)
    return intercept(ball, 0.84, 1.18, bounced)?.ball.position ?? shot?.position;
  return shot.position;
}

interface Stroke {
  x: number;
  depth: number;
  reactAt: number;
  push: number;
  sweep: number;
  lead: number;
}

function swing(game: Duel, plan?: Stroke): Stroke | undefined {
  if (!plan || game.phase !== "open" || Math.abs(game.ball.position.z) <= plan.depth - plan.lead)
    return;
  return plan;
}

function serveGesture(game: Duel, side: Team): { swipe: boolean; primary: SeatInput["primary"] } {
  const { age, service, outcome } = game;
  const serves = service.seat === game[side].id && !outcome;
  const toss = serves && service.phase === "ready" && age >= 60;
  const swipe = serves && service.phase === "toss" && age >= 82 && age < 90;
  return { swipe, primary: { pressed: toss, held: toss, released: serves && age === 61 } };
}

function steer(game: Duel, side: Team, stroke?: Stroke): SeatInput {
  const { age, outcome } = game;
  const self = game[side];
  const { swipe, primary } = serveGesture(game, side);
  const plan = stroke && game.tick >= stroke.reactAt ? stroke : undefined;
  const drive = swing(game, plan);
  const offset = (plan?.x ?? 0) - self.player.position.x;
  const ready = age < 92 || outcome;
  const depth = ready ? READY_DEPTH : (plan?.depth ?? CONTACT) + STANCE_GAP;
  const forward = Math.max(-1, Math.min(1, (self.player.position.z - depth) * 12));
  const arm = Math.max(-0.15, Math.min(0.15, offset - self.player.velocity.x * 0.065));
  const aim = self.hand.paddle.target;
  return {
    movement: { right: Math.max(-1, Math.min(1, offset * 7)), forward },
    paddle: {
      right: swipe ? 1.1 * Math.sin(game.feed) : (arm - aim.x) * 92 + (drive?.sweep ?? 0),
      forward: swipe ? 21 : drive?.push ?? (aim.z + (ready ? 0.33 : 0.29)) * 120,
    },
    primary,
    block: true,
    manual: false,
  };
}

// A landing near the middle of the half leaves room for variation in both
// directions. Prefer clearance over the tape to a risky edge or net clip.
function landingCost(ball: BallState, side: Team): number {
  let clearance = -Infinity;
  const sign = side === "away" ? 1 : -1;
  const rhythm = Math.abs(sign * ball.velocity.z - 4.8) * 0.26 +
    Math.abs(sign * ball.angularVelocity.x - 170) * 0.0014;
  for (let i = 0; i < SIMULATION_HZ; i++) {
    const hit = stepCourtFlight(ball)[0];
    if (hit) {
      if (hit.kind !== "table" || sign * hit.point.z <= 0)
        return Infinity;
      return (
        rhythm +
        Math.abs(sign * hit.point.z - 0.68) +
        0.45 * Math.abs(hit.point.x) +
        4 * Math.max(0, 0.05 - clearance)
      );
    }
    const { z, y } = ball.position;
    if (sign * z > TABLE.length / 2 || y < TABLE.height)
      break;
    if (clearance === -Infinity && sign * z >= 0)
      clearance = y - TABLE.height - TABLE.netHeight - BALL.radius;
  }
  return Infinity;
}

// Rehearse the same filtered mouse and movement inputs on a private copy.
// Stop at contact and follow the free flight, independent of the other
// player's future inputs. The live game receives only the chosen inputs.
function preview(game: Duel, side: Team, stroke: Stroke): number {
  const trial = structuredClone(game);
  const idle: SeatInput = {
    movement: { right: 0, forward: 0 },
    paddle: { right: 0, forward: 0 },
    primary: { pressed: false, held: false, released: false },
    block: false,
    manual: false,
  };
  for (let i = 0; i < SIMULATION_HZ * 1.6 && !trial.outcome; i++) {
    const input = steer(trial, side, stroke);
    stepDuel(trial, side === "home" ? { home: input, away: idle } : { home: idle, away: input });
    if (trial.struck !== game.struck)
      return trial.outcome ? Infinity : landingCost(trial.ball, side);
  }
  return Infinity;
}

// Vary the distance from the table, the strength and timing of the
// push, and the inward brush on wide balls. Try a short block before
// reaching too far. Keep the final few attempts for low, short bounces.
const OPTIONS: { push: number; lead: number; step?: number; brush?: number }[] = [
  { push: 15, lead: SWING_LEAD },
  { push: 32, lead: 0.2, brush: 10 },
  { push: 58, lead: SWING_LEAD },
  { push: 58, lead: 0.2, brush: 16 },
  { push: 48, lead: 0.18, step: -0.10 },
  { push: 42, lead: 0.18, step: 0.12 },
  { push: 0, lead: 0 },
  { push: 35, lead: 0.1, step: -0.1, brush: 16 },
  { push: 58, lead: 0.22, step: 0.18 },
  { push: 30, lead: 0.15, step: -0.18 },
  { push: 60, lead: 0.12, step: 0.06 },
  { push: 75, lead: 0.24, brush: 10 },
  { push: 95, lead: 0.17 },
  { push: 58, lead: 0.26, brush: 16 },
  { push: 10, lead: 0.12, step: 0.07 },
];

class Receive {
  private readonly base: Stroke;
  best: Stroke;
  private cost = Infinity;
  private attempt = 0;

  constructor(game: Duel, point: Vector3) {
    this.base = {
      x: -point.x,
      depth: -point.z,
      reactAt: game.tick + REACTION,
      push: 58,
      sweep: 0,
      lead: SWING_LEAD,
    };
    this.best = this.base;
  }

  // Preview at most one candidate per tick. When the packet arrived
  // late we can still refine the stroke as the feet start moving.
  consider(game: Duel, side: Team): void {
    if (this.cost < 0.49 || this.attempt >= OPTIONS.length)
      return;
    const option = OPTIONS[this.attempt++];
    if (!option)
      return;
    const { step = 0, push, lead, brush = 0 } = option;
    const sweep = -Math.max(-1, Math.min(1, this.base.x / 0.6)) * brush;
    const candidate = { ...this.base, depth: this.base.depth + step, push, lead, sweep };
    const cost = preview(game, side, candidate);
    if (cost < this.cost) {
      this.cost = cost;
      this.best = candidate;
    }
  }
}

// A predicted impact can be a completely different stroke once the
// other player's mouse deltas arrive. Read only the confirmed flight.
// Reaction time runs from that sample while steering uses our live hand.
function read(game: Duel, side: Team, confirmed: Duel): Receive | null | undefined {
  if (game.feed !== confirmed.feed || game.struck !== confirmed.struck || confirmed.outcome)
    return;
  const { ball, service, phase } = confirmed;
  if (service.phase !== "second" && service.phase !== "live")
    return;
  const incoming = side === "away" ? ball : turnBall(ball);
  const point = contactPoint(incoming, service.phase === "second", phase === "open");
  return point ? new Receive(confirmed, point) : null;
}

export class DuelOpponent {
  // Undefined awaits a read. Null means the shot is out of reach.
  private receive?: Receive | null;

  sample(game: Duel, side: Team, confirmed = game): SeatInput {
    const { service, struck, outcome } = game;
    const incoming = side === "away" ? struck : !struck;
    const reading = service.phase === "second" || service.phase === "live";
    if (!incoming || !reading || outcome)
      this.receive = undefined;
    else if (this.receive === undefined)
      this.receive = read(game, side, confirmed);
    this.receive?.consider(game, side);
    return steer(game, side, this.receive?.best);
  }
}
