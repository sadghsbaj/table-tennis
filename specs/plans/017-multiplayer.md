# 8.1 Independent singles inputs

Can two players move, switch faces, serve and change a return up to contact
without sharing a planned swing? Can another simulation recover the same
score when their input streams arrive at different times?

## Local test

Open **Input replay** at `/lab#duel`. Play a match against the blue paddle.
The visible game is the immediate reference. A second simulation waits
for both inputs for each tick, then catches up in order. Only the reference
renders and plays audio. The far paddle shows its collision pose directly.
The diagnostic view omits the character rig. Both players still have body
collisions.

| Profile | Home uplink | Away uplink | Jitter | Extra stall |
| --- | ---: | ---: | ---: | ---: |
| Direct | 0 ms | 0 ms | 0 ms | 0 ms |
| Mixed | 20 ms | 45 ms | ±10 ms | 0 ms |
| Stress | 40 ms | 100 ms | ±30 ms | 150 ms |

Delays are one-way and rounded to 120 Hz ticks. Each link has its own
repeatable jitter sequence. Stress holds one input every three seconds on
each link, offset by one second. Later inputs queue behind it. The model
assumes reliable delivery. Both seats share a clock and the same runtime.

- **Behind** measures how far the replay trails the visible game. The last
  point drains pending inputs immediately for a final comparison.
- **Mismatches** counts differing ticks, comparing the same tick on both
  timelines. Check the ball including spin, paddle and foot positions,
  contacts including hitter and impact time, service, outcome and score.
  Expect zero even through a stall.
- **Blue returns** counts legal replies while paused. The breakdown separates
  shots out of bounds, short replies and missed contacts. Serves by Blue and
  attempts still in flight are excluded.

## Simulation boundary

[stepDuel](../../packages/game/src/duel.ts) takes one input per seat per tick.
Both players use their own right and forward axes and the same mouse-driven
serve. Rotate the far player's ball, spin and paddle into the court frame.
The shared [point rules](../../packages/game/src/point.ts) handle the two
bounces of a serve, lets, obstruction and scoring. The existing score fields
`player` and `bot` denote home and away. Use the seat ID to identify a hitter.
The controller stays outside the simulation. The [test opponent](../../packages/game/src/duel-opponent.ts)
only supplies inputs and has access to the immediate reference game.

During its 125 ms reaction delay, Blue previews at most one candidate per
tick on a copy of the game. It varies footwork, timing, power and lateral
brush to find a landing clear of the net and edges. Only mouse and movement
inputs enter the live game and replay. Both seats can lean over the table
by stepping up and extending the arm. Soft block also opens the visible
face for slow balls with little topspin.

## Next checks

1. **8.2** Run the authority in a separate process with two browser clocks.
   Send tick-numbered input batches and acknowledge processed ticks. Start
   with a second browser driving the blue paddle, then two human players.
   Measure both round trips, time between updates and bytes per second.
2. **8.3** Delay inputs and snapshots independently. Compare local prediction
   with confirmed contacts, correction distance and time left before the
   return. Test late direction changes, missed packets and reconnects.
3. **8.4** Measure the actual Pi route through Caddy and Cloudflare from an
   external network. Compare median and p95 latency with the LAN baseline.
   Choose buffering and transport based on those measurements.

The replay checks reproducibility. It cannot measure internet latency,
prediction quality or how much time a remote opponent has to react.
