# Ball flight

Use the [shared step](../../packages/game/src/flight.ts) to advance the ball
centre and velocity in [world coordinates](../adrs/0004-world-and-state.md).
The caller owns the clock and decides when the ball is in flight.

## 3.1 Gravity reference

Keep the [120 Hz tick](../adrs/0003-fixed-step.md). Gravity reduces vertical
velocity by 9.81 m/s² times the step duration. Moving by the mean vertical
velocity over that step gives the exact displacement for constant acceleration,
apart from floating-point rounding. Horizontal velocity stays constant.

## 3.2 Drag and spin

The default model assumes still air. Store angular velocity `ω` in world
radians per second alongside position and velocity `v`. Use fourth-order
Runge–Kutta for position and velocity. Evaluate spin decay at each stage.
The state alone is enough to resume a flight.

- Drag force is `−3.8e−4 |v| v`. The unbounded Magnus force is
  `F = 4.86e−6 (ω × v)`. Use the magnitudes from
  [TT3D, §5.1](https://openaccess.thecvf.com/content/CVPR2025W/CVSPORTS/papers/Gossard_TT3D_Table_Tennis_3D_Reconstruction_CVPRW_2025_paper.pdf#page=6)
  with [drag opposing motion](https://www.mdpi.com/2076-3417/8/12/2595).
  Divide forces by the 0.0027 kg ball mass to obtain acceleration.
- To keep lift bounded as speed drops, use `F / √(1 + (|F| / limit)²)`
  with `limit = 0.43 ρ π r² |v|² / 2` and air density `ρ = 1.2 kg/m³`.
  At rest only gravity acts. The lift coefficient ceiling draws on
  [Seydel's measurements](https://sasportssience.blob.core.windows.net/ijtts/IJTTS_1_pdf%20files/IJTTS_1_01_07_Seydel_Determinant%20Factors.pdf#page=1).
- Scale spin by `exp(−0.08 t)` over `t` seconds, keeping its axis fixed.
  This loses about 4% in half a second, within the range discussed by
  [Schiltz](https://www.ittfeducation.com/wp-content/uploads/resources/199208031%20-%20Schiltz%20-%20Reflections.pdf#page=4).

The lift limit and spin loss are tunable estimates informed by older balls.
We have yet to calibrate them against a specific modern ball.

## 3.3 Table bounce

[stepCourtFlight](../../packages/game/src/bounce.ts) advances one 120 Hz tick.
On the flat top the centre reaches 0.78 m at contact. Save both contact
states, apply the impulse and simulate the remaining time. A hop that fits
entirely in the remainder settles vertically to avoid repeated tiny impacts.

- Reverse vertical velocity and scale it by 0.909. With our drag model this
  gives about 23 cm of rebound from a 30 cm drop, measured below the ball,
  following [ITTF §2.1.3](https://db.ittf.com/sites/default/files/public/2026-02/2026_Statutes_v1_consolidated_clean.pdf#page=39).
- Approximate the ball as a thin shell with inertia `2mr²/3`. The bottom
  point slips across the table at `(vx + rωz, vz − rωx)`. Oppose this slip
  with one friction impulse, capped at 0.25 times the normal impulse or the
  amount needed to stop sliding, whichever is smaller. The latter changes
  horizontal velocity by 40% of slip in the opposite direction. Apply the
  corresponding torque impulse to spin. Rotation about Y stays unchanged.
- The [sliding and rolling model](https://arxiv.org/html/2605.01234v2#A4.SS2)
  allows fast topspin to add pace at the expense of rotation. Our constant
  friction coefficient approximates [plastic ball measurements](https://pmc.ncbi.nlm.nih.gov/articles/PMC5304273/).
  Both coefficients are estimates for this practice table.

## 3.4 Net, edges and misses

The [collision search](../../packages/game/src/collision.ts) checks the finite
deck, net sheet and cylindrical posts. Find the earliest contact with the
ball surface by bisecting the same flight model used for play. When both
endpoints are clear, check the closest approach between them. Record the
contact point, normal, time within the tick and both ball states. Repeat for
the remaining time. Collapse tiny repeated contacts on one support and cap
the solver at four impacts per tick.

- Use the nearest point to distinguish the flat top, an upper edge or corner
  and a vertical side. An upward edge normal can deflect the ball outwards.
  The vertical side is outside the playing surface under
  [ITTF §2.1.2](https://db.ittf.com/sites/default/files/public/2026-02/2026_Statutes_v1_consolidated_clean.pdf#page=39).
- A return can touch the net assembly and still land on the far half
  ([ITTF §2.7.1](https://db.ittf.com/sites/default/files/public/2026-02/2026_Statutes_v1_consolidated_clean.pdf#page=42)).
  Use the contact normal and friction model with lower restitution for the
  fabric (0.12), cord (0.36) and posts (0.60). These are gameplay estimates.
  The [visible vibration](../../apps/web/src/rendering/court/net-motion.ts)
  follows the impulse and playback time. It does not feed back into the solver.
- Confirm a clean miss once the whole ball passes below the deck. Distinguish
  wide and long shots. A side hit has its own outcome. These are trajectory
  labels for a rally shot. Serve lets, point decisions, clamps and the floor
  remain separate work.

## Review in the hall

Open `/#flight`. The [preview](../../apps/web/src/rendering/court/trajectory.ts)
caches one run per path. Dots mark every second tick. Playback interpolates
position and accumulated angle so a fast spin can exceed half a turn per
tick without reversing on replay.

- **Shot** starts cross-court. The [examples](../../apps/web/src/rendering/court/shots.ts)
  change the launch position, heading or controls. Angles are measured up from
  horizontal. The sliders use turns per second relative to the shot heading.
  Positive topspin bends the path down. Positive sidespin bends it right.
  Compare the white path with the mint reference at the same speed and angle.
  The default 30 rps topspin lands about 11 cm short of the spin-free shot.
- **Drop** measures the initial gap between the ball and the table. It starts
  at 30 cm for the bounce check. The comparison reports the difference in
  time to first contact. The peak comes from the highest replay sample after it.
- **Impact** pauses on the first contact sample. The ring marks the first
  table landing even when the ball clips the net on its way there. After
  each contact the spin acts about its new world axis from the orientation
  reached at impact.

With **Bounce** enabled the replay ends at the next descent to table height
or 40 cm past the far end, whichever comes first. Turning it off restores
the first-contact cutoff. On a miss, follow the ball to 20 cm below the
surface. All replays are limited to two seconds.

## Verification

The [simulation tests](../../packages/game/src/flight.test.ts) compare drops
with analytical solutions and a mixed-spin shot with a 120 kHz midpoint
reference. [Bounce tests](../../packages/game/src/bounce.test.ts) check the
drop height, remaining tick time, friction, energy and table bounds.
[Edge](../../packages/game/src/edge.test.ts) and [net](../../packages/game/src/net.test.ts)
tests cover grazing, fast and successive contacts.
[Clock tests](../../apps/web/src/fixed-step.test.ts) replay the
same flight at 30–240 FPS. [Preview tests](../../apps/web/src/rendering/court/flight.test.ts)
check launch direction, contact and rotation. Chrome covers
[playback](../../tests/e2e/flight.e2e.toml),
[spin comparisons](../../tests/e2e/spin.e2e.toml),
[impact inspection](../../tests/e2e/bounce.e2e.toml) and
[shot outcomes](../../tests/e2e/contacts.e2e.toml).
