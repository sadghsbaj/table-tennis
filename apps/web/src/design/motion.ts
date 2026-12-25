// Move only the frosted surface. Text stays sharp and hit areas stay put
// while the selected row expands into a panel or contracts on the way back.
const surface = ".panel > .surface, nav .primary > .surface, nav[aria-label='Pause'] .surface";
const ease = "cubic-bezier(.22, 1, .32, 1)";

interface MenuOrigin {
  rect: DOMRect;
  color: string;
  panel: boolean;
}

export function captureMenu(main: HTMLElement, fromTools: boolean): MenuOrigin | undefined {
  const layer = main.querySelector(fromTools ? "nav" : surface);
  if (!layer || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  return {
    rect: layer.getBoundingClientRect(),
    color: fromTools ? "rgb(12 30 55 / 58%)" : getComputedStyle(layer).backgroundColor,
    panel: !!layer.closest(".panel"),
  };
}

function morphSurface(
  from: MenuOrigin | undefined,
  layer: Element | null,
  panel: boolean,
): boolean {
  if (!from || !layer || !from.panel && !panel)
    return false;
  const rect = layer.getBoundingClientRect();
  layer.animate(
    [
      {
        translate: `${from.rect.left - rect.left}px ${from.rect.top - rect.top}px`,
        height: `${from.rect.height}px`,
        backgroundColor: from.color,
      },
      { translate: "0 0", height: `${rect.height}px` },
    ],
    { duration: 355, easing: ease },
  );
  return true;
}

export function revealMenu(
  main: HTMLElement,
  from: MenuOrigin | undefined,
  returning = false,
): void {
  const section = main.querySelector("section");
  if (!section || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const layer = section.querySelector(surface);
  const panel = section.querySelector(".panel");
  const morph = morphSurface(from, layer, !!panel);

  const direction = panel && !returning ? 1 : -1;
  section.querySelector("h1")?.animate(
    [{ opacity: 0, translate: `${direction * 20}px 0` }, { opacity: 1, translate: "0 0" }],
    { duration: 320, easing: ease },
  );

  const items = section.querySelectorAll(".panel > :not(.surface), nav > button");
  items.forEach((item, index) => {
    const selected = morph && item.contains(layer);
    const targets = selected ? item.querySelectorAll(":scope > :not(.surface)") : [item];
    for (const target of targets)
      target.animate(
        [{ opacity: 0, translate: `${direction * 16}px 6px` }, { opacity: 1, translate: "0 0" }],
        {
          delay: (morph ? 65 : 0) + index * 21,
          duration: 250,
          fill: "backwards",
          easing: ease,
        },
      );
  });
}
