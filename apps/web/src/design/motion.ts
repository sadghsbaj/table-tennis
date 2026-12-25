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
  return {
    duration: direction ? 390 : 300,
    delay: direction ? 95 : 0,
    easing: cubicOut,
    css(t, u) {
      const x = direction * 54 * u;
      const y = direction ? 0 : 16 * u;
      const blur = direction ? 5 * u * u : 0;
      return `opacity: ${t}; filter: blur(${blur}px); transform: translate3d(${x}px,${y}px,0) scale(${1 -
        .025 * u})`;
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
