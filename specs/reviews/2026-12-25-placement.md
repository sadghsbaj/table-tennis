# Short angles and fast blocks

Replay the same inputs at 120 Hz against [8490732](https://github.com/sadghsbaj/table-tennis/tree/8490732)
and the revised wrist controls. Count a clean return only when the first
contact after the player's paddle is the far tabletop. The flight and
collision solvers are unchanged.

| Input                                                   | Previous | Revised |
| ------------------------------------------------------- | -------: | ------: |
| Clean returns from 288 lateral swipes                   |      239 |     279 |
| Of those, inside the marked side zones                  |       27 |      91 |
| Inside the zones with 12 counts of forward motion added |       26 |      70 |
| Stationary block against 40 fast Hard counters          |       30 |      40 |

## Side zones

Use the [288 swipe combinations](2026-12-24-rally-feel.md#short-angles-and-power-drives)
in the ball machine with the player at the default stance. Flip on tick 2
for the second face. Apply any forward motion with the same timing and
easing as the lateral swipe. Approximate the marked triangles in metres
using depth past the net below 0.51 and distance from the centre line on
the intended side above `0.48 + 0.39 * depth`. These boundaries only score
the experiment. The game has no target zones.

## Fast counters

Start a fresh Hard bot at rest for each run from 1 through 12 and each
forward speed `v` in 4.1, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 11 and 12 m/s.
Use `planCounter` with age and returns zero, READY pose and this ball.

- Position in metres is (0, 1.09, 1.47).
- Velocity in m/s is (0, 1.8 − 0.18 × (v − 4), −v).
- Spin in rad/s is (25 − 15 × (v − 4), 0, 0).

Replay the partner sweep through impact. Keep the 40 balls leaving the
impact tick above 7 m/s along Z. Align the player's feet with the straight
projection of each ball to Z = 1.46 m, keep the default depth and hold
still. The test isolates pace control with good positioning. It excludes
reaction time, footwork errors and real mouse variability.

The [training tests](../../packages/game/src/training.test.ts) also exercise
a hard forward overhit and a choice of two directions from the same wide feed.
