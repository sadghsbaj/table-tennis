# 1.1 WebGL 2 canvas

**Status** — Implemented. This is the first experiment for [ADR 0002](../adrs/0002-rendering.md).

Show one stationary, shaded ball on a contrasting background alongside the
existing lineup preview. The ball should stay round as the viewport changes.
Switching between singles and doubles must preserve the same canvas.

## Implementation order

1. **Draw one frame.** Add `three` and matching TypeScript declarations to
   `apps/web` only. Mount `GameCanvas.svelte` once in `App.svelte`, outside the
   lineup controls. Give its canvas to `createRenderer(canvas)` in
   `src/rendering/renderer.ts`. Use a [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html),
   a temporary perspective camera, a sphere and a light. If WebGL 2 creation
   fails, show a clear message and keep the lineup controls usable.
2. **Fit the container.** CSS sets the display size. Observe the container with
   `ResizeObserver`. Skip zero sizes. On a size or pixel density change, update
   the camera aspect and projection, resize the drawing buffer and redraw.
   Start with a pixel ratio cap of 2. Apply it once and leave CSS in charge
   of layout. Follow the [Three.js sizing guide](https://threejs.org/manual/en/responsive.html).
3. **Release resources.** Return a cleanup function from a synchronous
   [Svelte onMount callback](https://svelte.dev/docs/svelte/lifecycle-hooks).
   Disconnect observers and listeners before disposing of the geometry,
   material and renderer. Clean up after partial initialization too.
   Follow the [Three.js disposal guide](https://threejs.org/manual/en/cleanup.html).

Svelte owns the canvas, resize notifications and error message. The renderer
owns the scene and exposes `resize`, `render` and `dispose`. Draw on demand
until phase 1.2 introduces the game loop. Keep `packages/game` unchanged.

## Acceptance checks

- **Vitest** — Check wide, tall and zero-sized containers and the pixel ratio
  cap. Verify that repeated cleanup releases each owned resource once.
- **Mimir E2E** — Confirm a WebGL 2 context, a nonzero drawing buffer and one
  persistent canvas across format changes. Resize to landscape and portrait.
  Inspect screenshots for clipping or stretching. Exercise the fallback with
  context creation disabled.
- **Lifecycle** — Mount and unmount the preview ten times in a test harness.
  Check for duplicate listeners, callbacks after disposal and context warnings.
- **Build** — Run `mimir verify --changed`, `mimir test`, the browser scenario
  and `pnpm build`. Record the tested browser, OS and any outstanding checks.

Leave ball movement, input, the court and gameplay camera choices for later.

## Validation on 2026-12-23

Fedora 45, Chrome 159 in headless mode, ANGLE with SwiftShader. All five
unit tests and three [browser scenarios](../../tests/e2e) passed. The canvas
persisted across lineup changes. The ball stayed round in desktop, portrait
and short landscape screenshots. Ten mount cycles left no tracked observers
or listeners. Disabling WebGL 2 preserved the lineup controls.

The production build passed the canvas scenario. Web app checks passed with
`mimir verify apps/web`. The dependency change triggered a workspace-wide
`mimir verify --changed` that also reported four pre-existing formatting
errors in the unchanged game package. Hardware rendering and Windows remain
untested. Keep the rendering ADR proposed until the court experiment.
