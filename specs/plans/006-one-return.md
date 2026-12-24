# One return

## 4.1 Central feed

Open `/#machine` and watch from behind the home end. The starting view keeps
both near corners in view. Three lamps light in sequence over 0.75 seconds.
The [machine](../../packages/game/src/machine.ts) releases a ball every
2.5 seconds. Launch at 4.7 m/s towards the player, 2.22 m/s upwards and
160 rad/s of topspin. The extra forward roll carries the bounce deeper.
The interval leaves time to see the landing of a return from the back.

| Landmark                  | Time after release | Ball centre                            |
| ------------------------- | ------------------ | -------------------------------------- |
| Release                   | 0 s                | 28 cm above the far half               |
| Bounce                    | 0.49 s             | 82 cm past the net, on the centre line |
| Home end line             | 0.67 s             | About 1.07 m above the floor           |
| 63 cm behind the end line | 0.88 s             | About 0.98 m above the floor           |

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
moves relative to a right-handed player. Leave the player model
out for this review. A pale circle keeps the ball visible behind the blade
while the ball is above the home half. A ball dropping behind the far end
must disappear behind the table.

- Capture the [mouse](003-input.md) and move across the body. The paddle
  turns to forehand 24 cm right of centre and back to backhand 10 cm left
  of centre. Either face stays selected when returning to the central feed.
- Reach forward. The blade lifts and closes slightly. Forward reach shortens
  at the sides. A reversal cancels any remaining travel from a quick flick.
  Height follows stance and reach. Rehearse the same motion with a paused feed.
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
- Sweep mostly sideways with a little forward drift. The same reach
  thresholds should still select the face. The reach limit can
  shorten depth during this sweep, so only mouse input counts as a pullback.

## 4.2.2 Moving paddle contact

The [sweep](../../packages/game/src/paddle-contact.ts) uses the same world
poses, XYZ Euler interpolation and [dimensions](../../packages/game/src/world.ts)
as the rendered paddle. Both sheets and the wooden rim count. The handle
is outside the drill. The machine accepts one strike per feed, including a
passive block. There is no click, target correction or minimum shot speed.

1. Split the search into intervals with at most half a ball radius of relative
   travel. Find the nearest point on the moving elliptical cylinders and
   check for a minimum between clear endpoints. Bisect the first entry.
   Ignore separating contacts and existing penetrations after rehearsal.
2. At the point of contact the surface velocity is `u = v_blade + ω_blade × r`,
   where `r` runs from the blade centre to the contact. Apply the
   [rebound](../../packages/game/src/bounce.ts) to the velocity relative to
   that point. With outward normal `n`, closing speed `s = −(v − u) · n`
   and restitution `e`, the ball gains `(1 + e) s n` in normal velocity.
3. Use tangential slip including ball rotation. For the thin shell the
   sticking impulse per unit mass cancels 40% of slip in translation and
   the rest through rotation. Rubber adds 22% tangential restitution, so
   the translation changes by up to 48.8% of slip. Limit the impulse by
   friction and update spin with the same impulse.
4. Finish the tick in chronological order with the existing flight, table
   and net models. Record both states at contact so the ball changes course
   and spin at the exact same instant in the preview.

### Tuning and checks

[Normal impact experiments](https://doi.org/10.1016/j.proeng.2016.06.307)
show decreasing restitution with speed. [Kawazoe and Suzuki](https://doi.org/10.11345/japannctam.52.0.201.0)
model location dependence for a 38 mm ball. [Tiefenbacher et al.](https://sasportssience.blob.core.windows.net/ijtts/IJTTS_2_pdf%20files/IJTTS_2_1_14_Tiefenbacher_The%20Impact.pdf#page=3)
describe tangential elasticity of rubber. These motivate the model. The
following values are gameplay choices for a generic blade.

- Use a symmetric sweet spot with normalized elliptical offset `d` from 0
  at the centre to 1 at the perimeter. The face uses friction 0.8 and
  `e = 0.86 − 0.012 min(s, 15) − 0.17 d²` with `s` in m/s. Wood impacts use
  friction 0.3, restitution 0.5 and no tangential spring.
- A centred, spinless ball at 2 m/s rebounds at 1.672 m/s from a still,
  square face. A 2 m/s forward push gives 5.248 m/s in the opposite direction.
  [Contact tests](../../packages/game/src/paddle-contact.test.ts) also cover
  both faces, turning, grazes, simultaneous travel, contact order and energy
  loss in the local contact frame across 500 combinations.

[Input replays](../../apps/web/src/rendering/court/return.test.ts) check the
following examples from the starting stance at default sensitivity. Centre
the blade with −104 horizontal counts and pull back 110 counts. Push for
24 ticks starting 81 ticks after release. The 18-count shot touches the
paddle at 0.734 s and leaves at 4.9 m/s. The same samples play
back identically at 30, 60, 120, 144 and 240 FPS. [Chrome](../../tests/e2e/return.e2e.toml)
checks the centre-line return, the last-hit readout and ball occlusion.

| Forward counts per tick | First result after contact |
| ----------------------: | -------------------------- |
|                       0 | Home half                  |
|                       6 | Net                        |
|                       8 | 23 cm past the net         |
|                      18 | 39 cm past the net         |
|                      24 | 48 cm past the net         |
|                      40 | 70 cm past the net         |
|                      68 | 102 cm past the net        |
|                     140 | Long                       |

### Aim with either face

The original resting yaw sent a straight backhand 27 cm right of centre.
Keep both faces square within 25 cm of the player's centre. Beyond that,
angle the wrist inwards gradually. Lateral motion steers the visible blade
in the same direction on either face, with more rotation during a push.
The [local paddle pose](../../packages/game/src/paddle.ts) uses only player input.
The reach adjustment below acts on the final world position.

Try the 24-count push with −6, 0 and +6 horizontal counts per tick.
Both faces land about 28 cm left, within 1 cm of centre and about 28 cm
right respectively. Repeat after a full reach to check the face stays
stable as the paddle returns to the centre.

### Control the pace of a rally

Shape forward travel on the [visible paddle](../../packages/game/src/paddle.ts).
Forward travel is independent of the incoming ball and landing point.

- Smooth the current and previous three forward displacements with weights
  `[1, 2, 2, 1] / 6`. This evens out two- and three-tick mouse packets. Motion
  starts immediately, with a mean delay of 12.5 ms at 120 Hz. A reversal or
  loss of capture cancels the remaining travel.
- For smoothed forward speed `v` in m/s, use `min(v, 0.84 + 0.17 v)`.
  Fine adjustments stay linear up to about 1 m/s. Faster movements add
  pace gradually. A light touch can fall short and a hard swing can go long.
- From the reference stance both faces land progressively deeper across
  8–100 whole counts per tick. Also test a 20-tick swing with a squared
  sine speed profile. Vary its start by four ticks each way and check that
  soft, medium and firm pushes still land in separate bands.
- Show the first landing distance from the net after contact with the table.
  Keep the result until the next strike. Distinguish a short return, net,
  side, wide and long misses.

### Glancing contact on the rubber

Keep the real first contact and its rim label. For a frontal shot with the
ball centre up to 9 mm beyond the rubber, use the outer face response.
Blend the impulse direction, restitution, friction and grip towards the true
edge over the next 10 mm. Fade the assistance out as the approach becomes
tangential. Wood keeps its own response. Require separation along the real
contact normal, including on high-spin shots.

The earlier spinless feed used a 110-count pullback, lateral offsets from −100
to 100 mm in 2 mm steps, stroke starts at ticks 170–194 in steps of two from
reset, and straight pushes of 12, 16, 20 and 24 counts for 24 ticks. Both
runs produced 5,158 contacts and 1,120 rim hits. The number of shots leaving
the blade with over 2 m/s of lateral speed fell from 460 to 205.

## 4.2.3 Block · proposed

At 0.72 s the current feed travels at about 3 m/s, 15 cm beyond the
home edge. Try a short forward stroke for a steady mouse. Require actual
overlap. Keep the stroke visible and let the physics determine the landing.
Test several easy blocks without a timed click.

## 4.3.1 Footwork

Use WASD or arrows during mouse capture. [Steps](../../packages/game/src/footwork.ts)
move the player up to 95 cm either side of centre and between 10 and 95 cm
behind the end line. Start 50 cm back. The central feed can be returned
from either end of this area. Start the stroke later when standing further back.

- Limit speed to 1.8 m/s sideways and 1.05 m/s in depth. Normalize diagonals.
  At 120 Hz, ease velocity towards its target with a 40 ms time constant,
  24 ms when braking and 18 ms on reversal. Ease into the limits. A 50 ms
  lateral tap covers about 7 cm. Losing capture stops movement immediately.
- Move the camera with the interpolated feet at fixed height and pitch.
  Keyboard movement preserves lateral reach and extension. Lower the hand
  slightly near the table and further back. Close the face near the table and
  open it further back to lift a falling ball. A forward step closes the wrist
  slightly to temper the extra pace. Sweep the world paddle once so steps
  contribute to contact velocity.
- Space freezes the machine for rehearsal. Keep the stance across feeds.
  R returns to the start. [Browser checks](../../tests/e2e/footwork.e2e.toml)
  track the end line and resting blade. [Replays](../../apps/web/src/rendering/court/return.test.ts)
  compare a moving return at 30–240 FPS.

### Compare automatic and manual switching

Start in Auto. Right-click once to switch away from the face currently
visible and enter Manual. Keep the same turn animation. Further right-clicks
reverse the selected side, even mid-turn. Steps, reaches, strokes, pause
and recapture leave the choice intact. Restart restores Auto.

Try stepping across the central feed and returning from either side. Check
the same sideways reach with both modes in the [browser test](../../tests/e2e/reach.e2e.toml).

## 4.3.2 Reach, turning and sidespin

### Give close calls a little room

While the mouse is captured and the feed is live, [estimate the crossing](../../packages/game/src/reach.ts)
at the current blade depth. Use the existing air model. Adjust the visible
hand sideways and vertically by up to 3 cm total at up to 0.46 m/s.

- Adjust between 130 and 40 ms before the estimated crossing. Hold through
  contact, then ease back to the mouse position. Leave the central 55 mm
  and errors beyond 13 cm alone. Fade the correction on a sideways step
  or sweep. Keep extension, wrist angles and the collision shape unchanged.
- In a sweep of 4,860 straight pushes, 2,642 landed directly on the far
  half without assistance and 3,398 with it. All previously successful
  pushes still landed. These counts apply only to the scripted feeds.
  Compare both rubbers, offsets from −13 to +13 cm in 1 cm steps and pushes
  of 12, 18, 24, 32, 40 and 52 counts per tick. Pull back 110 counts and
  start the 24-tick push at tick 149, 171 or 185 from reset for the near,
  starting and far stance respectively. Shift each start by −4, −2, 0,
  +2 and +4 ticks.

### Turn with a step

Keep the first 10 cm either side of centre square. Further out, turn
towards the opposite end with a 105 ms time constant. Reaches beyond
25 cm turn the shoulders a few degrees towards the hand. Rotate the reach
about the feet before the contact sweep. The view follows 80% of the turn
with a further 140 ms of damping. Movement keys remain table-relative.

### Brush across the ball

Push diagonally to aim. For a curve, start straight and sweep sideways
through contact. Four ticks of straight travel prepare the wrist. The
effect fades over about 80 ms. Smooth the sideways part of the stroke
with the same filter as forward travel. Free lateral reaches stay immediate.
The wrist turns less into a late sweep so more of the motion runs across
the rubber. The existing tangential impulse and Magnus lift produce the curve.

Try a 32-count push from tick 165 and add 16 counts right per tick from
tick 171. The [browser replay](../../tests/e2e/return.e2e.toml) lands 54 cm
past the net. The ball bends 7 cm left of its initial heading at that depth.
Show bends rounding to at least 4 cm on direct landings. Repeat to the left
and on the other rubber in the [input tests](../../apps/web/src/rendering/court/return.test.ts).

## Follow-up playtests

- [4.4 Rally controls](007-rally-controls.md) separates the camera, stance,
  block and sidespin experiments after the first free-play review.
- Try one wide ball that requires a step.
- Test placement and pace separately with the [stroke experiments](../design/gameplay.md).
- Keep the machine as a solo practice option. Try adjustable speed, interval,
  placement and spin, with the original central feed as a repeatable preset.
