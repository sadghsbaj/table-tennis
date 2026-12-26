# 8. Multiplayer

Can two players move, switch faces, serve and change a return up to contact
without sharing a planned swing? Can another simulation recover the same
score when their input streams arrive at different times?

## 8.1 Local input replay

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
only supplies inputs. Local replay gives it the immediate reference state.
In a network duel Blue steers its own predicted hand and feet. It chooses
an interception only after the other player's stroke is confirmed. This
keeps a speculative passive block from setting the target for a real
angled drive. Time already spent predicting counts towards the 125 ms
reaction window.

Blue previews at most one candidate per tick on a copy of the game. When
packets arrive late, it can refine the shot while already moving.
It varies footwork, timing, power and lateral
brush to find a landing clear of the net and edges. Only mouse and movement
inputs enter the live game and replay. Both seats can lean over the table
by stepping up and extending the arm.

Without topspin the first wrist model needed a very open face to clear the
net. Small changes of contact height then sent easy drives long. Soft block
now models an upward rubber brush at contact. Only tangential surface speed
changes. A rim hit, a missed swing and a serve bypass this assistance. Blue
prefers ordinary topspin returns over flat, fast drives when both land well.

## 8.2 Network duel

Use [the network lab](../../README.md#play-a-network-duel) with the Vite
dev server. It proxies the same-origin `/lab/socket` to a separate Node
process on loopback. A room has two seats. Solo mode runs the other seat
in a Web Worker. Both clients use the same WebSocket protocol.

- Clients batch two 120 Hz inputs with the number of the first tick.
  The server bounds the queue and rejects gaps, duplicate ticks, invalid
  axes and attempts to take an occupied seat.
- The [room](../../apps/server/src/room.ts) steps only when it has both
  inputs. It clocks the simulation and commits scores. Each acknowledgement
  carries the input pairs, the final tick and a check value over ball,
  spin, footwork, blade, rally and score data.
- Both clients simulate the same coordinate system. Rotate the guest's
  view at the rendering boundary, including the ball spin and impacts.
- Joining, pausing, resuming, resyncing and restarting create a new epoch.
  Both seats start from the same authoritative snapshot. Late batches
  from older epochs are ignored.

## 8.3 Uneven connections and remote players

[Prediction](../../apps/web/src/online/prediction.ts) advances the local hand
immediately. Extrapolate remote movement briefly and never repeat mouse travel,
clicks or flips. Check confirmed ticks, then replay only unacknowledged
inputs. The score always comes from the confirmed timeline.

- The server sends the difference between the two input queue lengths.
  Smooth it over time and slow the client that stays ahead by up to 6.5%.
  Above 25 unconfirmed ticks a stronger slowdown gives fast returns time
  to arrive. At 48 ticks, wait and keep button edges. Each physics step
  still spans exactly 1/120 s. Input deadlines follow browser time.
- [Playback](../../apps/web/src/online/playback.ts) buffers the opponent's
  stance, service and blade on one clock. The ball follows that clock near
  the opponent. After contact, use the return speed and remaining distance
  to catch up before the local strike. Emit sounds on the displayed impact.
- [Remote motion](../../apps/web/src/rendering/partner/remote.ts) blends
  serve, ready, drive and push animation with the buffered footwork. Solve
  the wrist from the displayed blade. Animation never feeds the simulation.
  Both clients and the server use the same simplified body collisions.
- A [socket](../../apps/web/src/online/socket.ts) reconnects up to five times,
  clears queued packets and restores the local ready flag. The server keeps
  an empty room for 15 seconds after an unexpected disconnect. Unconfirmed
  inputs are discarded on rejoin. A normal last departure closes the room.

### Checks

The [link profiles](../../apps/web/src/online/link.ts) add ordered delays
independently to all four directions. The [two-client test](../../apps/web/src/online/uneven.test.ts)
also skips eight ticks of input production on one browser every five seconds.
Check the full confirmed state, movement between samples and the local
strike zone during fast rallies. The [browser test](../../tests/e2e/uneven.e2e.toml)
interrupts a live WebSocket, rejoins and checks that confirmed ticks continue.

**Ping** shows both WebSocket round trips. **p95** covers up to 60 recent
local measurements. **Max gap** measures gaps between committed updates
within an epoch. **Server** shows the committed tick and local lead.
**Raw corrections** counts prediction changes over 1 cm before smoothing.
**Sync** counts disagreements on confirmed ticks. A disagreement requests
a fresh snapshot.

## 8.4 Private deployment

The [Node service](../../apps/server/src/main.ts) binds to loopback. The
development server and the production service both use the same room and
simulation code. Only Vite starts the anonymous development entry point.
In production the first verified user on each side owns that seat for the
life of the room. One account may take both seats for the solo network lab.
Keep lab matches out of player statistics.

Run the [deployment checks](../../deploy/README.md) before publishing the
route. Test a failed activation and a successful update. Verify that SQLite
survives both. Compare confirmed frames between the desktop and the Pi
using identical inputs.

## 8.5 Private singles lobbies

The main menu opens a same-origin WebSocket at `/online`. The
[directory](../../apps/server/src/lobby.ts) keeps one live connection per
account. Clients see display names, temporary IDs and availability. A second
tab replaces the first. A local match or training session marks a player busy.

- Hosts create a table and invite one available guest. Only the recipient
  can answer that invitation. Cancellation, decline or expiry frees the slot.
- The guest confirms the current rules. The host can start only while the
  guest is connected and ready. Resolve random weather and first serve once
  for both seats. Issue each account its own temporary match ticket.
- The match socket at `/online/play` checks the account and ticket before
  joining the existing [room](../../apps/server/src/room.ts). The separate
  lab endpoint and its room URLs cannot claim these seats.
- A disconnect pauses play. Preserve the lobby, readiness and committed game
  for 60 seconds, even if both players reload. Rotate the returning player's
  ticket and wait for mouse capture. Explicit departure releases the seat
  immediately. A return to the lobby clears readiness for a new game.

The [browser test](../../tests/e2e/lobby.e2e.toml) uses two clients and
virtualizes the guest's pointer lock. It checks both views of the first
point, reloads during each stage and takes over the host tab. The
[production test](../../tests/server.mjs) checks account isolation, seat
ownership and recovery of the same tick through the bundled server.

## 8.8 Match diagnostics

The F2 panel samples the existing client every 300 ms during play. Recording
is independent of the panel. Neither sends extra probes or modifies inputs,
prediction or playback.

- Ping is round-trip time to the authority. Jitter averages the absolute
  change over the last 12 adjacent ping pairs. The peer shares its last
  measured ping via the authority. Missing values appear as a dash.
- Pose delay measures the opponent animation clock behind the local
  simulation clock. It includes intentional smoothing. A correction measures
  the predicted ball's displacement at the same tick after reconciliation,
  before visual smoothing. Events count shifts over 1 cm. Sync errors count
  failed confirmations that require a fresh state.
- A gap of at least 100 ms between frames in one epoch records a stall.
  Pauses reset that clock. Gaps can also reflect client scheduling, slow
  rendering or waiting on the other player. They cannot establish packet loss.

The server generates a fresh random label per match, independent of seat
tokens. Pair `table-tennis-network-v1` exports by `match` and compare
`point` events by confirmed `tick`, `home` and `away`. Local `elapsedMs`
starts at the first recording on each device. A reload starts a fresh
trace even when the server restores the match.

Keep the newest 4,096 events in memory. Report overwritten entries as
`discardedEvents`. The summary uses only retained events and active ping
samples. Individual snapshots also carry cumulative client counters.
Download exports a local file on demand. No reports are sent to the server.

## 8.9 Multiplayer rallies

### 8.9.1 Receiving on the move

Both online seats and the two-input lab use the same fixed-step guard.
Once a serve clears the net, the receiver can lower the blade towards
the predicted rebound. Lateral help waits for the receiving bounce.
Within the usual reach, the elbow slows a running block and the wrist
turns against the sideways motion. A forward drive or intentional brush
gives control back to the stroke. Avoid starting an automatic flip in
the final 200 ms. A manual flip still takes priority.

On a slow, falling ball, carry a deliberate push forward through contact.
This adds up to 0.6 m/s to the arm's target speed. Holding still adds
nothing. A soft push can land short and a firmer one can go deep.

The visible blade and the collision sweep share a pose. Ball flight,
rubber, legal contact, scoring and the solo controls stay unchanged.
Replay wide serves on both sides, a fast drive with and without a step,
falling returns and deliberate sidespin in [the receive tests](../../packages/game/src/duel-receive.test.ts).

### 8.9.2 Reading the other player

The remote grip stays attached to the simulated blade. A wide backhand
turns the shoulders, brings the elbow in front of the ribs and opens
the free arm. On a long reach, hinge at the hips and keep the feet planted.
Interpolate the pose and the blade at the same time between network samples.

Drive the swing from the displayed ball and the hand's motion relative
to the feet. A slower bounce can delay contact without rewinding the
wind-up. Only a hit triggers follow-through. Between points, prepare the
next toss on the free palm while the previous ball rolls away.
These changes affect the remote character only. Check the shipped rig in
[the pose tests](../../apps/web/src/rendering/partner/actor.test.ts) and
[the motion tests](../../apps/web/src/rendering/partner/remote.test.ts).

## Remaining checks

Compare LAN measurements with the Pi through Caddy and Cloudflare. Measure
median and p95 ping, late contacts, correction sizes and time to react to
hard drives. Test real packet loss and reconnects. Ordered delivery can
still stall both players. Verify login, group access and socket upgrades
through the real proxy before inviting players.
Online doubles remain separate work.
