# 5.5 Local singles

Play a single game against a bot at `/#match`. Keep the camera on the
near side. A draw sets the initial server, with an override for testing.
Pause on Space, Escape or lost mouse capture. Freeze both paddles and
the simulation. A rematch keeps the difficulty and swaps the first server.

## Decisions

Use the [DTTB rules A](https://www.tischtennis.de/fileadmin/user_upload/Internationale_Tischtennisregeln_A_2025-05.pdf)
sections 1, 5 and 6–13 and the [ITTF overview](https://www.ittf.com/2021/07/22/table-tennis-101/).

| Event                                                 | Decision                                                                                                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Legal serve                                           | Bounce on the server's half, then anywhere on the receiver's half.                                                                             |
| Net touch on an otherwise legal serve                 | Replay with the same server. Keep both the score and the bot's serve index.                                                                    |
| Missed toss, wrong half, failed crossing or serve out | Point to the receiver.                                                                                                                         |
| Net touch in a rally                                  | Wait for the next landing. A return that lands on the opponent's half stays live.                                                              |
| Partner body before a bounce                          | Obstruction over the table or while moving in. A ball already past the end line and moving away is long. Only the partner has a body collider. |
| Top edge                                              | Counts as a bounce. A vertical side hit misses the surface.                                                                                    |
| Second bounce or missed return                        | Point to the last player to land a legal shot.                                                                                                 |
| Scoring                                               | First to at least 11 with a lead of two. Switch service after every two scored points, then after each point from 10–10.                       |

The score changes once per finished ball. The simulation owns the decision
and uses the next server for both the new ball and the partner's setup.
The prototype leaves out multi-game series, side changes, the expedite
system and umpiring of hand, clothing and equipment violations.

## Return difficulty

**Easy** keeps the training partner. **Medium** and **Hard** take deep
balls earlier on the rise. The available time, lateral distance, pace
change and unfinished recovery determine how much of a swing fits.
A balanced player drives with topspin and varies placement. A rushed player
blocks. Under pressure an attacking bot can shorten the backswing by up
to ten ticks on Hard or eight on Medium. An open face and a firmer wrist
can send the ball long. On a sudden change of side the hand can trail
the ball and miss. A late swing can still drive the ball into the net.
The paddle sweep and ball physics decide the result. Recovery is continuous
in simulation time and resets between points. The score never changes the opponent's ability.

## Replays

- [Scoring](../../packages/game/src/match.test.ts) checks extended deuce,
  service faults, a let at game point, a live cord and both winners.
- [Bot](../../packages/game/src/bot.test.ts) repeats a central drive at
  12 m/s. Compare short and long recovery times and alternate directions.
- [Rig](../../apps/web/src/rendering/partner/actor.test.ts) checks that the
  actual animated paddle intercepts the drive before the torso.
- [Browser](../../tests/e2e/match.e2e.toml) plays through pause, eleven
  points, the result and a rematch.
