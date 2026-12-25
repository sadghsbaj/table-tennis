import {
  SIMULATION_HZ,
  type BallMachine,
  type DoublesDrill,
  type PlayerState,
  type RallyControls,
  type RallyHand,
  type TickInput,
} from "@table-tennis/game";

interface Attempt {
  controls: RallyControls;
  alternate: boolean;
  start: { machine: BallMachine; player: PlayerState; hand: RallyHand };
  inputs: { age: number; paused: boolean; input: TickInput | undefined }[];
  result: string;
  contact?: DoublesDrill["lastHit"];
}

// Keep a rolling local sample for comparing the same real mouse movements.
// Capture game inputs only. Nothing leaves the page unless a file is saved.
export class PracticeLog {
  private readonly attempts: Attempt[] = [];
  private current: Attempt | undefined;
  private closest = Infinity;
  private horizontal = 0;
  private vertical = 0;
  miss = "";

  get tracking(): boolean {
    return this.current !== undefined;
  }

  next(): void {
    this.current = undefined;
    this.closest = Infinity;
    this.miss = "";
  }

  sample(
    machine: BallMachine,
    player: PlayerState,
    hand: RallyHand,
    controls: RallyControls,
    alternate: boolean,
    paused: boolean,
    input: TickInput | undefined,
  ): void {
    if (!this.current && input && !paused && !machine.struck) {
      this.current = {
        controls: { ...controls },
        alternate,
        start: structuredClone({ machine, player, hand }),
        inputs: [],
        result: "",
      };
      this.attempts.push(this.current);
      if (this.attempts.length > 10)
        this.attempts.shift();
    }
    if (this.current && this.current.inputs.length < 6 * SIMULATION_HZ)
      this.current.inputs.push({ age: machine.age, paused, input });
  }

  observe(machine: BallMachine, hand: RallyHand, player: PlayerState): void {
    if (!this.current || machine.age <= 0 || machine.struck || this.miss)
      return;
    const ball = machine.ball.position;
    const blade = hand.blade.position;
    const distance = Math.abs(ball.z - blade.z);
    if (distance < this.closest) {
      this.closest = distance;
      this.horizontal = ball.x - blade.x;
      this.vertical = ball.y - blade.y;
    }
    if (ball.z > player.position.z || ball.y < 0.3)
      this.miss = this.missLabel();
  }

  private missLabel(): string {
    const across = Math.abs(this.horizontal) >= Math.abs(this.vertical);
    const distance = Math.abs(across ? this.horizontal : this.vertical);
    const side = this.horizontal < 0 ? "left of" : "right of";
    const height = this.vertical > 0 ? "above" : "below";
    return `Ball ${Math.round(distance * 100)} cm ${across ? side : height} blade centre`;
  }

  contact(hit: DoublesDrill["lastHit"]): void {
    if (this.current && hit)
      this.current.contact = hit;
  }

  result(value: string): void {
    if (this.current && value)
      this.current.result = value;
  }

  export(): string {
    return JSON.stringify({ hz: SIMULATION_HZ, attempts: this.attempts });
  }
}
