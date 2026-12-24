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

## 4.2.1 Paddle reach

Keep the home camera and feed. The [paddle](../../packages/game/src/paddle.ts)
moves relative to a stationary right-handed player. Leave the player model
out for this review. A pale circle keeps the ball visible behind the blade.

- Capture the [mouse](003-input.md) and move across the body. The paddle
  turns to forehand 24 cm right of centre and back to backhand at 15 cm.
  The overlap keeps small corrections from repeatedly flipping the blade.
- Reach forward. The blade lifts and closes slightly. Forward reach shortens
  at the sides. A reversal cancels any remaining travel from a quick flick.
  Height follows reach alone so the same motion works with a paused feed.
- Compare slow sweeps with fast reversals. Check for lag at the limits,
  unwanted turns near the middle and visibility during the bounce.

[Pose tests](../../packages/game/src/paddle.test.ts) cover reach, settling and
turns. [Playback tests](../../apps/web/src/rendering/court/practice.test.ts)
replay mouse samples across render rates. [Chrome](../../tests/e2e/reach.e2e.toml)
checks both rubber faces, mouse release, recapture and reset.

## 4.2.1b Keep the face through a push

Use the recent forward and lateral mouse travel to distinguish a push from
a sideways reach. The [paddle](../../packages/game/src/paddle.ts) checks
this before choosing a face. If a turn has barely started, the blade settles
on the face still visible to the player. Height, tilt and reach stay live.

- Push diagonally across the elbow from either side. The same rubber should
  remain visible while steering and while resting at the end of the push.
- Pull back 1.8 cm to allow a switch immediately. Alternatively, ease off
  the forward motion for about 150 ms and move sideways another 2 cm.
  Both distances use virtual paddle travel after sensitivity scaling.
- Sweep mostly sideways with a little forward drift. The original 24 cm
  and 15 cm thresholds should still select the face. The reach limit can
  shorten depth during this sweep, so only mouse input counts as a pullback.

## 4.2.2 Contact and 4.2.3 block · proposed

1. **Contact.** Test the moving paddle face against the ball between ticks.
   Resolve one contact, then simulate the remaining time. Check centre hits,
   near misses and fast strokes at different render rates.
2. **Block.** At 0.85 s the current feed travels at about 2.06 m/s, 14 cm
   beyond the home edge. Try a short forward stroke for a steady mouse.
   Require actual overlap. Keep the stroke visible and let the physics
   determine the landing. Test several easy blocks without a timed click.

For comparison, start a spinless ball at that contact position with velocity
`(0, 1.7, −4.6)` m/s. It lands about 34 cm past the net. Reducing the upward
component to 1.4 m/s hits the net. Use these as flight checks only.

## Follow-up playtests

- Add WASD and arrow keys for lateral steps and limited depth. Move the
  reachable area with the player. Try one wide ball that requires a step.
- Test placement and pace separately with the [stroke experiments](../design/gameplay.md).
- Keep the machine as a solo practice option. Try adjustable speed, interval,
  placement and spin, with the original central feed as a repeatable preset.
