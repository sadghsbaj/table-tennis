import type { TickInput } from "@table-tennis/game";

type Sample = { time: number; kind: "key"; code: string; down: boolean }
  | { time: number; kind: "primary"; down: boolean }
  | { time: number; kind: "flip" }
  | { time: number; kind: "motion"; dx: number; dy: number };

const directions = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
};

export const movementKeys = new Set([...Object.values(directions).flat(), "KeyQ", "KeyE"]);

function movement(keys: Set<string>): TickInput["movement"] {
  const active = (codes: string[]) => Number(codes.some((code) => keys.has(code)));
  const right = active(directions.right) - active(directions.left);
  const forward = active(directions.forward) - active(directions.back);
  const length = Math.max(1, Math.hypot(right, forward));
  return { right: right / length, forward: forward / length };
}

export class InputBuffer {
  private readonly queue: Sample[] = [];
  private readonly keys = new Set<string>();
  private held = false;

  push(sample: Sample): void {
    // Coalesced mouse samples can predate an already delivered key event.
    const last = this.queue.at(-1);
    if (!last || last.time <= sample.time) {
      this.queue.push(sample);
      return;
    }
    const index = this.queue.findIndex((queued) => queued.time > sample.time);
    this.queue.splice(index, 0, sample);
  }

  clear(): void {
    this.queue.length = 0;
    this.keys.clear();
    this.held = false;
  }

  // Discard the skipped tick's displacement and edges, retaining held state.
  skipTo(time: number): void {
    this.consume(time);
  }

  private setKey(code: string, down: boolean): number {
    const pressed = down && !this.keys.has(code);
    if (down)
      this.keys.add(code);
    else
      this.keys.delete(code);
    return pressed ? Number(code === "KeyE") - Number(code === "KeyQ") : 0;
  }

  consume(endMs: number): TickInput {
    const paddle: TickInput["paddle"] = { right: 0, forward: 0 };
    const primary = { held: this.held, pressed: false, released: false };
    let turn = 0;
    let count = 0;
    for (const sample of this.queue) {
      if (sample.time > endMs)
        break;
      count++;
      if (sample.kind === "motion") {
        paddle.right += sample.dx;
        paddle.forward -= sample.dy;
      } else if (sample.kind === "flip") {
        paddle.flip = !paddle.flip;
      } else if (sample.kind === "key") {
        turn += this.setKey(sample.code, sample.down);
      } else if (sample.down !== this.held) {
        this.held = sample.down;
        primary.held = this.held;
        primary.pressed ||= this.held;
        primary.released ||= !this.held;
      }
    }
    if (count)
      this.queue.splice(0, count);
    const result: TickInput = { movement: movement(this.keys), paddle, primary };
    if (turn)
      result.turn = turn;
    return result;
  }
}
