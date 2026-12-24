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

## Review in the hall

Open `/#flight`. The [preview](../../apps/web/src/rendering/court/trajectory.ts)
caches one run per path. Dots mark every second tick. Playback interpolates
position and accumulated angle so a fast spin can exceed half a turn per
tick without reversing on replay.

- **Shot** uses a fixed cross-court direction. Angles are measured up from
  horizontal. The sliders use turns per second relative to the shot heading.
  Positive topspin bends the path down. Positive sidespin bends it right.
  Compare the white path with the mint reference at the same speed and angle.
  The default 30 rps topspin lands about 11 cm short of the spin-free shot.
- **Drop** measures the initial gap between the ball and the table. From
  one metre, the fall takes about 0.462 s in air and 0.452 s under gravity alone.

The preview ends when the centre reaches 0.78 m or the sphere touches the
[net](../../packages/game/src/net.ts). Check the segment between ticks so
grazing the cord counts. These checks assume shots stay between the sidelines.
Bounce, net response, posts and out-of-bounds shots are separate steps.

## Verification

The [simulation tests](../../packages/game/src/flight.test.ts) compare drops
with analytical solutions and a mixed-spin shot with a 120 kHz midpoint
reference. [Clock tests](../../apps/web/src/fixed-step.test.ts) replay the
same flight at 30–240 FPS. [Preview tests](../../apps/web/src/rendering/court/flight.test.ts)
check launch direction, contact and rotation. Chrome covers
[playback](../../tests/e2e/flight.e2e.toml) and
[spin comparisons](../../tests/e2e/spin.e2e.toml).
