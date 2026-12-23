# 0004 World coordinates and initial game state

Accepted on 2026-12-23 for phase 1.3.

## Coordinates

Use a right-handed frame with the origin on the floor beneath the middle of
the net. Looking from the home end, positive X points right, positive Y up
and positive Z towards the home player. A shot towards the away end travels
along negative Z. Changing the camera or the local seat leaves the axes fixed.

Use metres, seconds, kilograms and metres per second. The integer tick counts
completed [simulation steps](0003-fixed-step.md). The browser converts its
timestamps to steps before calling the game.

| Landmark                           | World coordinates in metres |
| ---------------------------------- | --------------------------- |
| Playing surface                    | Y = 0.76                    |
| Sidelines                          | X = ±0.7625                 |
| Home and away end lines            | Z = +1.37 and −1.37         |
| Net top                            | Z = 0, Y = 0.9125           |
| Ball centre resting on the surface | Y = 0.78                    |

The [world constants](../../packages/game/src/world.ts) use the dimensions
and ball mass in the [ITTF Laws of Table Tennis, sections 2.1–2.3](https://db.ittf.com/sites/default/files/public/2026-02/2026_Statutes_v1_consolidated_clean.pdf#page=39).

## Initial state

Each local game starts at tick zero with independent player and ball data.
Player positions refer to the floor between the feet. Start half a metre
behind each end line. Singles players stand in the centre and doubles partners
start in separate lanes, mirrored across the two ends. These are provisional
playtest positions.

The ball rests halfway between the net and the home end line. Only the preview
adds sideways motion. It takes two seconds to cross the table. The close-up
renderer enlarges the ball and fits the travel distance to the screen.
Changing format starts a fresh state on the same canvas.

Keep the state serializable. Camera, interpolation history, browser time and
GPU resources stay outside it. A serve, scoring and collisions come later.
