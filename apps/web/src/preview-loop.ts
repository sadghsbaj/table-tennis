import type { BallPreview } from "@table-tennis/game";

import { createFixedStepClock } from "./fixed-step";
import type { FrameMeter } from "./frame-rate";
import type { Controls } from "./input/controls";
import type { PreviewRenderer } from "./rendering/renderer";

// The browser owns scheduling. Only the fixed-step clock advances game state.
export function startPreviewLoop(
  canvas: HTMLCanvasElement,
  renderer: PreviewRenderer,
  controls: Controls,
  meter: FrameMeter,
  getPreview: () => BallPreview,
  onError: (error: unknown) => void,
): () => void {
  let preview = getPreview();
  const clock = createFixedStepClock(
    (endMs) => {
      controls.step(endMs);
      preview.step();
    },
    controls.skipTo,
  );
  let observer: ResizeObserver | undefined;
  let density: MediaQueryList | undefined;
  let frame: number | undefined;
  let contextLost = false;
  let disposed = false;
  let position = preview.sampleX(0);

  function pause(): void {
    if (frame !== undefined)
      cancelAnimationFrame(frame);
    frame = undefined;
    clock.pause();
    meter.reset();
    if (!disposed)
      controls.reset();
  }

  function dispose(): void {
    if (disposed)
      return;
    disposed = true;
    pause();
    observer?.disconnect();
    density?.removeEventListener("change", onDensityChange);
    document.removeEventListener("visibilitychange", resize);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    controls.dispose();
    renderer.dispose();
  }

  function draw(timestamp: number): void {
    if (frame === undefined)
      return;
    try {
      const current = getPreview();
      if (current !== preview) {
        controls.reset();
        preview = current;
      }
      const alpha = clock.advance(timestamp);
      position = preview.sampleX(alpha);
      if (!controls.active)
        renderer.render(position);
      meter.frame(timestamp);
      if (frame !== undefined)
        frame = requestAnimationFrame(draw);
    } catch (error) {
      dispose();
      onError(error);
    }
  }

  function resize(): void {
    if (disposed)
      return;
    const { width, height } = canvas.getBoundingClientRect();
    if (document.hidden || contextLost || !width || !height) {
      pause();
      return;
    }
    try {
      renderer.resize(width, height, window.devicePixelRatio);
      // Changing the backing buffer clears it, sometimes after this frame's draw.
      if (!controls.active)
        renderer.render(position);
      if (frame === undefined)
        frame = requestAnimationFrame(draw);
    } catch (error) {
      dispose();
      onError(error);
    }
  }

  function onLost(): void {
    contextLost = true;
    pause();
  }

  function onRestored(): void {
    contextLost = false;
    resize();
  }

  function watchDensity(): void {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", onDensityChange, { once: true });
    density = query;
  }

  function onDensityChange(): void {
    if (disposed)
      return;
    watchDensity();
    resize();
  }

  try {
    document.addEventListener("visibilitychange", resize);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    watchDensity();
    const sizes = new ResizeObserver(resize);
    observer = sizes;
    sizes.observe(canvas);
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
