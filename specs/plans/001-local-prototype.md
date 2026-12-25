# First local prototype

The first playable milestone is one repeatable rally against a bot. Work in
small steps and review the feel of each change before adding another mechanic.

1. **Rendering and simulation.** Start with the [WebGL 2 canvas](002-webgl-canvas.md).
   Move a ball with a [fixed time step](../adrs/0003-fixed-step.md) in
   [world coordinates](../adrs/0004-world-and-state.md). Replay identical
   [keyboard and mouse input](003-input.md) at different render frame rates
   and compare states.
2. **Court and camera.** Inspect the [metric table](../../apps/web/src/rendering/court/table.ts)
   in one [practice hall](../../apps/web/src/rendering/court/hall.ts) with an
   orbit camera. Review the [player model](../../apps/web/src/rendering/character/player.ts)
   and [rig](../../apps/web/src/rendering/character/rig.ts) in standing and ready
   poses. Add footwork and paddle control in separate steps. Compare elevated
   third person and first person using identical ball paths at several window sizes.
3. **Ball flight.** Test [flight, spin, table bounce, net contacts and misses](005-ball-flight.md)
   independently of rendering. Review the same shots in the hall.
4. **One return.** Repeat a [slow central feed](006-one-return.md). Try the [mouse controls](../design/gameplay.md)
   before adding wide feeds and footwork. Check whether players understand misses.
5. **Rally.** Keep one ball in play against a [training partner](008-training-rally.md).
   Practice [serves and receiving](010-service.md), then add scoring and
   a complete singles game before doubles positioning.

## Later networking experiment

Run two local simulations with artificial delay and jitter. Try sending
timestamped inputs, confirmed shots and occasional state snapshots. Check
whether a late correction changes a visible hit or point. Measure round-trip
time and jitter on the actual hosting route before picking a transport or
setting a latency budget.
