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

Expose repeatable left, middle and right feeds at `/lab#pair`. Pair the
player with a scripted teammate paddle. Test a deliberate miss followed by
a save, two consecutive returns by one player and simultaneous swings in
both array orders. Require one impulse and one sound per contact.
Replay existing singles shots unchanged.

### 7.2.2 A partner who leaves room

The blue paddle at `/lab#pair` uses the incoming flight and the other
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

Play at `/lab#doubles` from the home left seat. The opponents alternate
opening feeds and the rally restarts after a miss. The counter records
legal returns and the session best. Choose one difficulty for all three
bots. The [pair drill](../../tests/e2e/doubles.e2e.toml) stays at `/lab#pair`.

- The [simulation](../../packages/game/src/team-rally.ts) plans strokes in
  the far player's frame. It rotates position, velocity, spin and the
  paddle back into court space for the home partner. All bots share the
  singles shot planner. Each has a separate recovery and pressure history.
- The far pair compares lateral travel and recovery. The supporting player
  makes space for the swing. The near partner reads the human's intent,
  can withdraw an early backswing and can cover a deeper centre ball.
  The earliest legal paddle contact decides the return.
- Body contacts use swept capsules driven by simulation poses on all
  four seats. These approximate the animated body, including when a
  character is hidden or still loading. The near body fades to clear
  the camera and ball. Its paddle stays visible.
- [Simulation tests](../../packages/game/src/team-rally.test.ts) cover
  all four hitters, body stops, crossing, replay and attack speed.
  [Rig tests](../../apps/web/src/rendering/partner/actor.test.ts) check
  the actual grip at contact. [Browser coverage](../../tests/e2e/team.e2e.toml)
  includes difficulty selection, movement, a live rally and pause.

Review the near player's spacing during fast crosses and the fit of the
body volumes in stretched poses. Only the local home view is playable.
Check the other seat perspectives when controls can be assigned per seat.

### 7.2.4 Local match

Choose **Singleplayer → 2v2** at `/`. Blue is the human and a bot,
Orange is the opposing pair. The HUD marks one of the four seats.
The same difficulty applies to all three bots.

- [Match scoring](../../packages/game/src/match.ts) awards points to
  teams. Derive the serving seat from completed points and the serving
  team. Each team starts with its first seat. Serving changes every two
  points and every point from 10–10. A rematch reverses the opening team.
- The [serve](../../packages/game/src/team-service.ts) uses the singles
  toss and two-bounce rules. Either half of the opponent's court is a
  legal target. A legal net serve repeats without advancing the rotation.
  During a rally, either teammate can play the next legal return.
- The [match tests](../../packages/game/src/team-match.test.ts) exercise
  both opening teams, all four serving seats, deuce, faults, lets and the
  final score. The [browser test](../../tests/e2e/team-match.e2e.toml) plays
  through pause, result and rematch. The lab remains unscored.

### 7.2.5 Partner timing

Keep the human's first chance at shared balls. The partner can read the
incoming shot while watching the human, so up to 25 ms of that observation
counts toward reaction time. The remaining flight time still limits the
swing and determines pressure. Waiting longer for a lane to clear gives
no further credit. The [pressure replay](../../packages/game/src/team-rally.test.ts)
checks a recovered block and a miss under heavier fatigue on the same drive.

### 7.2.6 Doubles return selection

If an attack needs more than 8 m/s of paddle speed or an infeasible face
angle, try the same lane with 60% of the extra drive, then a central block.
Both teams use the same order. Read the ball once so the alternatives share
the contact deadline, fatigue and aiming errors. The paddle must still
intersect the ball and clear the net on the return. The [stroke replays](../../packages/game/src/bot.test.ts)
check placement after both alternatives. Singles keep their original shot.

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
