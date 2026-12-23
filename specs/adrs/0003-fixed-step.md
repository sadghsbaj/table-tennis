# 0003 Separate simulation steps from display frames

Accepted on 2026-12-23 for the local preview.

## Context

The same rally should play at the same pace on different displays. The game
package must also work without a browser clock or access to Three.js.

## Decision

Run 120 fixed steps per second. The browser converts animation timestamps to
integer microseconds and accumulates elapsed time scaled by the tick rate.
Each full million units advances the simulation once. This keeps fractional
ticks across frames without rounding the duration of a single step.

Render once per animation frame. Interpolate between the last two completed
positions using the remaining fraction. Only the renderer maps the preview's
[world position](0004-world-and-state.md) to the available canvas width.

Pause when the document is hidden, the canvas has zero area or the WebGL
context is lost. Preserve the partial tick and discard the old timestamp.
For long frames during active play, process at most 100 ms (12 ticks) and
discard the excess.

## Consequences

Interpolation adds one tick of visual delay, about 8.3 ms. The local preview
slows down during severe stalls. A future online client will need to reconcile
with server time after a pause or stall.

The [clock tests](../../apps/web/src/fixed-step.test.ts) compare simulated
frame rates from 30 to 240 FPS, uneven intervals, pauses and long frames.
