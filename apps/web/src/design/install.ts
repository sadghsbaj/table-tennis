// Chromium grants a single-use native prompt. Hold it across menu changes,
// never across an installation or a switch to an installed window.
export interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

export function watchInstall(offer: (prompt?: InstallPrompt) => void): () => void {
  const standalone = matchMedia("(display-mode: standalone)");
  const controller = new AbortController();
  const { signal } = controller;
  const clear = (): void => offer();
  window.addEventListener(
    "beforeinstallprompt",
    (event) => {
      if (standalone.matches || !("prompt" in event) || typeof event.prompt !== "function")
        return;
      event.preventDefault();
      offer(event as InstallPrompt);
    },
    { signal },
  );
  window.addEventListener("appinstalled", clear, { signal });
  standalone.addEventListener("change", clear, { signal });
  return () => controller.abort();
}
