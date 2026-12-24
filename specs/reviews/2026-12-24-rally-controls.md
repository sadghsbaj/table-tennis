# Why the practice shots are hard to repeat

Review of [c840a5f](https://github.com/sadghsbaj/table-tennis/tree/c840a5f).
The [playtest](../plans/007-rally-controls.md) originally compared two control profiles.
The original review used the 120 Hz simulation and a temporary brush
calculation. The follow-up below uses the in-game controls. Both use
scripted inputs.

## What goes wrong

1. **The starting hand misses a central feed.** Reset and hold still. The
   blade centre starts 13 cm right of the ball. Move it onto the line with
   −104 horizontal counts and hold. It now makes contact, but the first
   bounce is on the home half, 41 cm from the net. Alignment and a playable
   block need separate tests.
2. **Turning changes aim twice.** The [body](../../packages/game/src/footwork.ts)
   rotates the reach and the face. The camera follows later. Stand at
   x = −0.40 m and z = 1.87 m, place the local hand at x = +0.40 m, pull
   back 110 counts and push 32 counts per tick from tick 165. Compare zero
   yaw with the settled −6.67° turn. The first landing moves from 18 cm left
   to 13 cm right of centre even without rendering. Fixing the camera alone
   leaves this change in the shot.
3. **The swipe moves the contact surface away.** The [brush](../../packages/game/src/paddle.ts)
   starts responding at 0.4 m/s. The [reach correction](../../packages/game/src/reach.ts)
   stops targeting a new offset at 0.5 m/s and holds its existing offset
   through the last estimated 40 ms. A sustained 16-count sweep travels
   12 cm in 50 ms at full speed. The blade radius is only 7.8 cm.

Use the [reference brush](../../apps/web/src/rendering/court/return.test.ts)
on the red-facing backhand. Centre with −104 counts and pull back 110.
Push 32 counts from tick 165 for 24 ticks and continue the 16-count
rightward swipe until the end of the push. Vary only the swipe start.

| Start tick | Difference | First result          |
| ---------: | ---------: | --------------------- |
|        168 |     −25 ms | Miss                  |
|        169 |     −17 ms | Rim, home half        |
|        171 |       0 ms | Far half, 6.9 cm bend |
|        174 |     +25 ms | Far half, 2.5 cm bend |

The earlier [4,860-shot grid](../plans/006-one-return.md#give-close-calls-a-little-room)
varied straight pushes. It could not reveal this failure.

## Can a shorter motion still generate spin?

Compare three ways to interpret the same four-tick swipe. Keep forward
travel, wrist pitch, ball flight and the swept collision solver intact.

| Method                  | Contact | Direct far landing | Far landing with requested bend ≥4 cm |
| ----------------------- | ------: | -----------------: | ------------------------------------: |
| Current                 |     708 |                624 |                                   106 |
| Half sideways input     |     828 |                733 |                                    47 |
| Short brush near impact |     900 |                818 |                                   350 |

Each row covers the same 900 attempts. Count the first event after the
paddle. Require a table bounce beyond the net. Measure sideways deviation
from the initial heading at landing depth, left for a rightward brush and
vice versa. Use the unrounded distance.

**Decision.** Advance the short brush to a playtest. Halving sensitivity
helped contact but reduced the number of deliberate curves. Keep the
current direct swipe as the comparison. Defer any global changes to reach
until players have tested the camera and stance separately.

**Reproduction.** Start a fresh machine for every trial. Tick zero is the
first step after reset. Set the stance before stepping. At tick 1 send
−104 horizontal counts plus 0.8 counts per mm of offset and pull back 110
counts. Flip at tick 5 for the other face. Cross these factors.

- Use (stance depth in metres, push start tick) of (1.47, 149), (1.87, 165)
  and (2.32, 185). Push for 24 ticks at 18, 32 or 52 counts per tick.
- Use offsets of −80, −40, 0, 40 and 80 mm, both faces and both swipe signs.
- Begin a four-tick, 16-count-per-tick swipe 0, 3, 6, 9 or 12 ticks into
  the push. For the half-input comparison use 8 counts.

**Short brush calculation.** Reserve the swipe for spin from its first
sample. Keep the aligned hand and forward stroke. After normal reach
assistance, estimate ticks to contact from the previous ball-to-blade
depth gap minus 27.25 mm, divided by the closing distance this tick.
Use incoming ball velocity and the blade's actual depth change. While
closing with more than zero and at most two ticks left, apply this rule.

```text
target speed = 2.4 m/s × clamp(sum of last 8 signed swipe counts / 48, −1, 1)
change sideways speed towards target by at most 1.2 m/s per tick
add speed / 120 to sideways offset, limited to ±6 cm
```

Start speed and offset at zero. Add the accumulated offset to the world
blade before collision detection. Use only samples available that tick.
No landing prediction or change to ball impulses is involved.

**Limits.** This assumes a deliberate spin request and an already aligned
hand. All offsets are within 8 cm. At ±14 cm the same short brush missed
all 88 additional attempts at the starting stance with push 32 and swipe
starts 0–10 ticks into the push. A broad reach must remain possible before
committing. The two-tick motion may feel abrupt. Test visible preparation,
follow-through, cancellation and repeated strokes with real players.

## First follow-up at [8fa40db](https://github.com/sadghsbaj/table-tennis/tree/8fa40db)

Repeat the 900 attempts per profile through `stepRallyHand` and
`stepBallMachine`. In Rally the hand starts centred, so skip the −104
correction. Hold left mouse from tick 130. Use the same offsets, swipes,
faces, depths, push timing and scoring as above.

| Profile | Contact | Direct far landing | Far landing with requested bend ≥4 cm |
| ------- | ------: | -----------------: | ------------------------------------: |
| Classic |     708 |                624 |                                   106 |
| Rally   |     898 |                814 |                                   486 |

Rally landed 296 of 300 attempts from the front, 294 from the middle and
224 from the back. Try the rear position separately with a real mouse.
This drill starts close to the right line and tests a deliberate swipe.
It cannot tell us how often players reach that line or sustain a rally.

## Second follow-up with running steps

The player preferred Rally. The next problem was missing during lateral
movement. The original reach calculation counted a step as a mouse sweep,
so the assistance faded out by 0.5 m/s even though running reaches 1.8 m/s.
We now separate the two velocities and let the arm absorb part of a step.

| Same 264 scripted attempts | Contact | Direct far landing |
| -------------------------- | ------: | -----------------: |
| Previous reach             |     176 |                114 |
| Running reach              |     264 |                258 |

Use the same three depth and start pairs as above, central feeds, both faces
and no spin button. For each direction d = ±1, start holding that direction
11 ticks before the start tick. At tick 1 offset the hand by e − d × 240 mm
for a block or e − d × 288 mm for a drive. Vary e from −150 to 150 mm in
30 mm steps. On drives, pull back 110 counts at tick 1 and push 32 counts
per tick for 24 ticks from the start tick. Blocks have no forward input.

These deliberately close approaches measure how forgiving a reachable ball
is. A separate [wide-feed test](../../packages/game/src/rally.test.ts) checks
that leaving too late still misses. Test repeated recovery with real players.

## Design references

- [Pichlmair and Johansen, Designing Game Feel](https://arxiv.org/abs/2011.09201)
  distinguish physical response, feedback and player support. Test each
  separately so a helpful cue cannot mask a control problem.
- [Table Tennis Pro, sections 2.2–2.5](https://www.grassgames.com/ttpro/help/manual.html)
  separates placement from spin and teaches them in stages. Try an optional
  modifier that can be held early.
- [Tennis Elbow 2013, positioning and off-centre hits](https://cdn.steamstatic.com/steam/apps/346470/manuals/www_managames_com_tennis_doc_En_Documentation.pdf?t=1667198858#page=11)
  links preparation and contact quality to shot limitations and feedback.
  Reward good positioning with more control over depth and angle.
- [Vicencio-Moreira et al., CHI 2014](https://doi.org/10.1145/2556288.2557308)
  found that advantages in a target range could shrink during more complex
  shooter gameplay. This motivates testing steps and recovery in our own
  game. The study does not establish a table tennis control scheme.
- [Real-world table tennis study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10158585/)
  discusses missing preparation cues on a ball machine. Give the future bot
  a readable backswing and repeat the same drills against it.
