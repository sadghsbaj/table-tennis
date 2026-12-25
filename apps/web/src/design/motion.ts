import { cubicOut, quadIn } from "svelte/easing";
import type { TransitionConfig } from "svelte/transition";

export function reducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type Direction = -1 | 0 | 1;

// Both sections occupy the same grid cell. Keep the outgoing one visible
// through the handoff, and soften the overlapping text briefly.
export function arrive(_node: Element, direction: Direction): TransitionConfig {
  if (reducedMotion())
    return { duration: 0 };
  // Keep the overlap in a single animation, so no main-thread timer
  // has to start the incoming panel midway through the handoff.
  const lead = direction ? .17 : 0;
  return {
    duration: direction ? 455 : 300,
    easing: (t) => cubicOut(Math.max(0, t - lead) / (1 - lead)),
    css(t, u) {
      const x = direction * 54 * u;
      const y = direction ? 0 : 16 * u;
      const blur = direction ? 5 * Math.max(0, 1 - 1.3 * t) ** 2 : 0;
      const transform = `translate3d(${x}px,${y}px,0) scale(${1 - .025 * u})`;
      return `opacity: ${t}; filter: ${blur
        ? "blur(" + blur + "px)"
        : "none"}; transform: ${transform}`;
    },
  };
}

export function depart(node: Element, direction: Direction): TransitionConfig {
  if (!direction || reducedMotion())
    return { duration: 0 };
  // A second navigation can interrupt an entrance. Continue from its current pose.
  const style = getComputedStyle(node);
  const opacity = Number(style.opacity);
  const transform = style.transform === "none" ? "" : style.transform;
  return {
    duration: 205,
    easing: quadIn,
    css(t, u) {
      const x = -direction * 42 * u;
      return `opacity: ${opacity * t}; filter: blur(${6 *
        u}px); transform: ${transform} translateX(${x}px) scale(${1 - .035 * u})`;
    },
  };
}
