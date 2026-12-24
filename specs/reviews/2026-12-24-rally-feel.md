# Receiving the next ball

[First rally](https://github.com/sadghsbaj/table-tennis/tree/77f70eb)
compared with the [revised controls](https://github.com/sadghsbaj/table-tennis/tree/c413be1).
These are fixed input sequences. They measure repeatability. They cannot
tell us how a particular mouse or the timing feels to a player.

| Successful attempts                                   | First rally |   Revised |
| ----------------------------------------------------- | ----------: | --------: |
| Drive and block, no correction                        |       80/80 |     80/80 |
| Same, one count right during recovery                 |       55/80 |     80/80 |
| Same, two counts back during recovery                 |       55/80 |     80/80 |
| Push while stepping back                              |    521/1500 | 1468/1500 |
| Push while stepping forward                           |    984/1500 | 1264/1500 |
| Early push at the front limit, rubber contact         |         4/9 |       9/9 |
| Same, feet 20 cm off line on either side, any contact |        0/18 |      0/18 |

## Repeat the comparison

Use a fresh [training session](../../packages/game/src/training.test.ts)
with soft block enabled. Start at tick 0, including the loading time.
At 120 Hz, pass the input to `stepTrainingHand`, then pass the blade sweep
to `stepTraining`. Counts are after sensitivity. Use every combination and
zero other inputs. Stop at the requested return count or the first outcome.

- **Recovery.** Pull back 110 on tick 1. Push 16, 24, 32 or 40 each tick
  from 165 through 188. Add −16, −8, 0, 8 or 16 right each tick from 171
  through 179. Apply one correction on tick 197, 212, 226 or 240.
  Count two legal landings within 600 ticks.
- **Steps.** Pull back 0, 40, 70, 100 or 120 on tick 5. Start walking
  on tick 115, 130, 142, 150 or 158. Release on 168, 177, 188 or 205.
  Start a 17-tick push on 154, 160, 166, 172 or 178. Use the difference
  between successive rounded values of `total * u² * (3 - 2u)`, with
  `u` running from 0 to 1 and totals 150, 360 or 540. Count one legal
  landing within 350 ticks, including balls that graze the net.
- **Early receive.** Set the player's depth to 1.47 m. Push 12, 22 or 32
  per tick for 17 ticks starting on 140, 142 or 144. Inspect the first
  player contact. Repeat with the feet 20 cm left and right of centre.

## Decisions

Keep the two recovery axes independent. Carry a slowing push through a
backward step and taper support as the arm straightens. Keep a real miss
when the player pulls away or leaves the ball out of reach.

Predict the first bounce for the short reach over the table. A flatter
hand path also caught early balls, but shortened a firm drive from beyond
80 cm to 71 cm past the net. The [depth test](../../apps/web/src/rendering/court/return.test.ts)
still requires both faces to reach beyond 80 cm at both footwork limits.

To check the framing, start practice, press Space, walk up to the table,
tap E, pull back and reach left. The [browser test](../../tests/e2e/footwork.e2e.toml)
checks the rendered rubber against the control bar at 955 × 550.
