# 3.1 Free flight under gravity

Use the [shared step](../../packages/game/src/flight.ts) to advance the ball
centre and velocity in [world coordinates](../adrs/0004-world-and-state.md).
The caller owns the clock and decides when the ball is in flight.

Keep the [120 Hz tick](../adrs/0003-fixed-step.md). Gravity reduces vertical
velocity by 9.81 m/s² times the step duration. Moving by the mean vertical
velocity over that step gives the exact displacement for constant acceleration,
apart from floating-point rounding. Horizontal velocity stays constant.

## Review in the hall

Open `/#flight`. The browser caches one short run of the shared simulation.
Dots mark every second tick. Playback interpolates adjacent positions and
stops when the centre reaches 0.78 m. This cutoff belongs to the viewer.
It applies no impulse and never changes the simulated velocity.

- **Shot** uses a fixed cross-court direction. Angles are measured up from
  horizontal. The available settings clear the net and finish on the far half.
- **Drop** measures the initial gap between the ball and the table. From
  one metre, the fall takes about 0.452 s. The dots spread out as it accelerates.

The [simulation tests](../../packages/game/src/flight.test.ts) cover free fall,
an oblique shot and resuming a saved state. [Clock tests](../../apps/web/src/fixed-step.test.ts)
compare 30–240 FPS. [Preview tests](../../apps/web/src/rendering/court/flight.test.ts)
check the entire control range. [Chrome](../../tests/e2e/flight.e2e.toml)
checks rendered motion and playback controls.

Keep gravity as a reference when adding drag and spin. Test contact timing
and bounce separately before widening the launch range.
