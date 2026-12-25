import type { TickInput } from "@table-tennis/game";

import { InputBuffer, movementKeys } from "./buffer";

export type Capture = "idle" | "pending" | "active" | "denied";

export interface Controls {
  readonly active: boolean;
  activate(): void;
  step(endMs: number): TickInput | undefined;
  skipTo(time: number): void;
  reset(): void;
  dispose(): void;
}

interface InputView {
  sensitivity(): number;
  status(state: Capture): void;
  tick?(input: TickInput): void;
}

function listenForSamples(
  canvas: HTMLCanvasElement,
  buffer: InputBuffer,
  sensitivity: () => number,
  signal: AbortSignal,
): void {
  function key(event: KeyboardEvent): void {
    if (!movementKeys.has(event.code))
      return;
    event.preventDefault();
    if (!event.repeat)
      buffer.push({
        kind: "key",
        time: event.timeStamp,
        code: event.code,
        down: event.type === "keydown",
      });
  }

  function button(event: MouseEvent): void {
    if (event.button === 0)
      buffer.push({ kind: "primary", time: event.timeStamp, down: event.type === "mousedown" });
    if (event.button === 2 && event.type === "mousedown")
      buffer.push({ kind: "flip", time: event.timeStamp });
  }

  function move(event: PointerEvent): void {
    if (event.pointerType !== "mouse")
      return;
    const samples = typeof event.getCoalescedEvents === "function"
      ? event.getCoalescedEvents()
      : [];
    const scale = sensitivity();
    for (const sample of samples.length ? samples : [event]) {
      buffer.push({
        kind: "motion",
        time: sample.timeStamp,
        dx: sample.movementX * scale,
        dy: sample.movementY * scale,
      });
    }
  }

  window.addEventListener("keydown", key, { signal });
  window.addEventListener("keyup", key, { signal });
  canvas.addEventListener("mousedown", button, { signal });
  canvas.addEventListener("mouseup", button, { signal });
  canvas.addEventListener("pointermove", move, { signal });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
}

export function bindControls(canvas: HTMLCanvasElement, view: InputView): Controls {
  const buffer = new InputBuffer();
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let session: AbortController | undefined;
  let pending = false;
  let rawMovement = true;

  async function requestLock(): Promise<void> {
    try {
      const request: Promise<void> | undefined = rawMovement
        ? canvas.requestPointerLock({ unadjustedMovement: true })
        : canvas.requestPointerLock();
      // Legacy browsers report failure only through the error event.
      if (request === undefined)
        document.addEventListener("pointerlockerror", denied, { once: true });
      await request;
    } catch (error) {
      if (!rawMovement || !(error instanceof DOMException && error.name === "NotSupportedError"))
        throw error;
      // Retrying unsupported options consumes the browser's opportunity to
      // resume a lock released by the app without a fresh click.
      rawMovement = false;
      if (pending)
        await requestLock();
    }
  }

  function reset(): void {
    document.removeEventListener("pointerlockerror", denied);
    pending = false;
    session?.abort();
    session = undefined;
    buffer.clear();
    if (document.pointerLockElement === canvas)
      document.exitPointerLock();
    view.status("idle");
  }

  function changed(): void {
    if (document.pointerLockElement !== canvas) {
      if (session)
        reset();
      return;
    }
    // A queued release event and the new capture can both report the same lock.
    if (session && !document.hidden)
      return;
    if (!pending || document.hidden) {
      reset();
      return;
    }
    document.removeEventListener("pointerlockerror", denied);
    pending = false;
    session = new AbortController();
    listenForSamples(canvas, buffer, view.sensitivity, session.signal);
    view.status("active");
  }

  function denied(): void {
    if (pending) {
      pending = false;
      view.status("denied");
    }
  }

  document.addEventListener("pointerlockchange", changed, { signal });
  window.addEventListener("blur", reset, { signal });

  return {
    get active() {
      return session !== undefined;
    },
    activate() {
      if (session || pending || signal.aborted)
        return;
      pending = true;
      view.status("pending");
      requestLock().then(
        () => {
          if (signal.aborted && document.pointerLockElement === canvas)
            document.exitPointerLock();
        },
        denied,
      );
    },
    step(endMs: number) {
      if (!session)
        return;
      const input = buffer.consume(endMs);
      view.tick?.(input);
      return input;
    },
    skipTo(time: number) {
      buffer.skipTo(time);
    },
    reset,
    dispose() {
      lifetime.abort();
      reset();
    },
  };
}
