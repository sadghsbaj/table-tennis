# 7.2 Free Doubles

The first playtest should answer one question. Can I take a ball down the
middle, leave the next one to my partner and rescue a miss with the same
controls I use in singles?

## Rules for the first playtest

- Teams alternate returns. After a legal bounce either teammate can play,
  including the player who handled the previous return. A swing through air
  leaves the ball live. A second bounce still ends the point.
- Left and right are starting positions. Both players can cross the centre,
  move back and cover open space. No new keys or forced camera movement.
- Resolve the earliest legal contact against the same ball path. A paddle
  contact consumes that team's return. Disable both friendly paddles until
  the next legal opportunity. Keep body and court contacts in time order.
- For the first test, keep [singles](011-singles.md) serve placement
  and allow either receiver. Rotate A1 → B1 → A2 → B2 in two-point blocks,
  switching every point from 10–10. A let repeats the same server. First to
  11 with a two-point lead wins.

## Small playable steps

### 7.2.1 Two paddles, one incoming ball

In `packages/game`, identify each seat by team and slot. Give each its own
input, feet, hand and paddle sweep. Separate seat identity from the source
of its controls. Extend the single-sweep collision query to compare both
paddles before applying one impulse. Break exact ties by stable seat ID.
Record tick, contact time within the tick and hitter.

Expose repeatable left, middle and right feeds at `/lab#doubles`. Pair the
player with a scripted teammate paddle. Test a deliberate miss followed by
a save, two consecutive returns by one player and simultaneous swings in
both array orders. Require one impulse and one sound per contact.
Replay existing singles shots unchanged.

### 7.2.2 A partner who leaves room

The blue paddle at `/lab#doubles` uses the incoming flight and the other
player's pose. After 16 ticks it predicts the bounce on a copy of the ball.
It checks the player's foot and wrist movement up to 30 times per second,
excluding automatic reach assistance. Both paddles stay eligible throughout
the receive window.

- Leave an aligned player's wing clear. Behind a player in the middle,
  prepare a later block only if there is enough depth.
- Commit to the final approach about 105 ms before contact. A late change
  of mind can leave a gap. Return to the open side between feeds.
- For two bots, compare travel time to the first reachable sample and use
  seat ID for ties. Both bots need the same observation before either moves.

Replay the [partner tests](../../packages/game/src/teammate.test.ts) and
the [browser crossover](../../tests/e2e/doubles.e2e.toml) after tuning.
To check for stolen returns, compare the same inputs with and without
the second paddle. Vary depth, step timing and duration for all three feeds.
Count who touched the ball separately from whether the return landed.

### 7.2.3 Four seats in the hall

Add the opposing pair and play continuous rallies. Rotate inputs and poses
between player space and the shared world at each end. Give every seat the
same collision geometry regardless of camera or model availability. Derive
body volumes from simulation poses so a headless server can reproduce them.
Compare them with the current animated [body contacts](009-animated-partner.md).

Show three independent characters and the local paddle. Bots yield space.
Try fading only the teammate obscuring the ball or camera. Keep their paddle
visible and collisions active. Test from all four seats, including crossed
lanes and a partner close to the camera. Measure frame times against singles.

### 7.2.4 Local match

Score by team and track the serving seat separately. Reuse the singles
scoring logic and difficulty settings. Test the full serve cycle, lets,
deuce, pause and rematch. Enable Singleplayer → 2v2 after the lab playtest.
Keep online play disabled.

## Multiplayer handoff

The local simulation owns the ball, scoring and service. Later the Pi runs
the same rules. Assign human or bot controls per seat. Send tick-stamped
inputs and poses, confirm contacts by seat and publish authoritative
snapshots. Render the local paddle immediately. Keep predictions cosmetic.

Before online 2v2, replay two independent human input streams through the
[latency lab](015-latency.md). The current bot commits to a complete swing.
A human can change direction until impact. Delay and reorder competing
swings over the middle, including a late miss followed by a save. Resolve
on the server's simulation timeline within a bounded input window. Verify
all views converge on the same hitter, ball, score and next server without
duplicate effects. Choose the window after measuring the real connection.
