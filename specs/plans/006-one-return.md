# One return

## 4.1 Central feed

Open `/#machine` and watch from behind the home end. The fixed camera leaves
both near corners in view. Three lamps light in sequence over 0.75 seconds.
The [machine](../../packages/game/src/machine.ts) releases a ball without
initial spin every 2.25 seconds. Each ball starts at the same outlet.

| Landmark      | Time after release | Ball centre                            |
| ------------- | ------------------ | -------------------------------------- |
| Release       | 0 s                | 28 cm above the far half               |
| Bounce        | 0.52 s             | 86 cm past the net, on the centre line |
| Home end line | 0.78 s             | About 1.09 m above the floor           |

These are playtest targets. Only the launch sets velocity. The shared
[court physics](005-ball-flight.md) determines the landing, rebound and spin.
The [practice loop](../../apps/web/src/rendering/court/practice.ts) advances
live at 120 Hz and interpolates through the exact contact. Discard the track
on reload so the previous flight never draws a line back to the outlet.

**Review** whether the shadow makes the bounce easy to judge and whether
there is time to choose a block. Pause with **Space**, resume at the same
position, or restart with **R**. Try a narrow window and fullscreen.

The [machine tests](../../packages/game/src/machine.test.ts) check the bounce,
arrival and repeated feeds. [Playback tests](../../apps/web/src/rendering/court/practice.test.ts)
compare 30–240 FPS, suspension and restart. [Chrome](../../tests/e2e/machine.e2e.toml)
checks for the orange ball on the home half before pausing and resuming.

## 4.2 First block

Keep the feed and camera fixed. Try the [continuous mouse control](../design/gameplay.md)
and aim for a repeatable, gentle return from a stationary ready stance.
