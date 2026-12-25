const ease = "cubic-bezier(.22, 1, .36, 1)";

export function reducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function captureMenu(main: HTMLElement): DOMRect | undefined {
  return main.querySelector(".panel > .surface, nav")?.getBoundingClientRect();
}

export function revealMenu(main: HTMLElement, from?: DOMRect, returning = false): void {
  const section = main.querySelector("section");
  if (!section || reducedMotion())
    return;

  // Scale only the glass. Reflowing a blurred panel each frame also shifts its text.
  const layer = section.querySelector(".panel > .surface");
  if (from && layer) {
    const rect = layer.getBoundingClientRect();
    const offset = from.top - rect.top;
    layer.animate(
      [
        { transform: `translateY(${offset}px) scaleY(${from.height / rect.height})` },
        { transform: "none" },
      ],
      { duration: 300, easing: ease },
    );
  }

  // Move the title and contents together, including on a quick change of direction.
  const distance = from ? returning || !layer ? -12 : 12 : 0;
  const items = section.querySelectorAll("h1, .summary, .panel > :not(.surface), nav");
  for (const item of items)
    item.animate(
      [
        { opacity: 0, translate: `${distance}px ${from ? 0 : 8}px` },
        { opacity: 1, translate: "0 0" },
      ],
      { duration: 270, easing: ease },
    );
}
