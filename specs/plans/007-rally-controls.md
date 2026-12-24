# 4.4 Rally controls

**Ready for playtesting.** Keep free movement, body turns, both rubbers and real
contact. Make a steady return easy enough that the next decision is where to
send the ball. A difficult shot should still be worth trying.

Try this sequence. Block twice. Step left, open the shoulders and drive wide
to the right. From the same preparation, play short instead. Then brush one
back towards the centre and recover. Each choice should feel deliberate.

## What the player does

| Input           | Response to try                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| WASD or arrows  | Step along the table axes. The view moves with the feet and keeps its heading.                                            |
| Tap Q or E      | Turn left or right by one stance. Start with −12°, square and +12°. Tap the opposite key to return to square.             |
| Move the mouse  | Guide the blade freely. Push forward for pace and diagonally for placement. A small push should suffice for a rally ball. |
| Hold left mouse | Arm sidespin. During a push, sweep sideways to brush the ball. Releasing the button never fires a shot.                   |
| Right-click     | Keep the current manual forehand and backhand switch. Preserve Auto until the first switch.                               |

### Why move if a block is easy?

A compact block buys time but leaves a comfortable ball for the opponent.
Stepping early gives room to hit sharply across the table or play short from
the same preparation. A hard drive takes longer to recover from because the
blade travels further. Let the player reverse immediately. Avoid a cooldown.

### How the hand responds

- **Stance.** Turn the shoulders around the chosen hand position. Preserve the
  blade's world position and face while within reach. A turn opens space for
  a backswing on one side and limits the opposite reach. Steps still carry
  the hand. Show facing with a small tick on the existing stance dot.
- **Control.** Start the ready hand on the centre line for the first drill.
  Try a small visible forward block when the player settles the blade in the
  path of an easy ball. Pull back to soften the return. A push takes over
  immediately. Never add the block's speed on top of a drive.
  A stretched block should return a weaker ball. A rushed drive can go long.
  Keep the current short-to-deep range and avoid random misses.
- **Spin.** Line up freely, even with left mouse held. Once pushing, use
  the selected face angle for aim and forward travel for pace. With spin
  armed and the ball within reach, use the next sideways gesture for a
  short, fast stroke across the contact area. A rightward brush bends back
  left. Allow a diagonal approach before pressing the button. If the ball
  is out of reach, keep the full lateral movement to chase it.
- **Recovery.** Show the preparation immediately, carry the wrist through
  impact and give control back on reversal. Clear the stored gesture on
  contact, a miss, pullback, face switch, pause, reset or lost capture.
  The visible blade must touch the ball. Never steer a ball after impact.

## Increments to play together

In [Ball machine](../../README.md#try-the-ball-machine), press **1** for
Classic or **2** for Rally. Steps 4.4.1–4.4.4 can be toggled separately
in the practice settings. For each comparison, keep the better variant and
change one thing. Step 4.4.5 starts with a repeatable centre, left, centre,
right sequence. Variable depth and a cooperative opponent are still ahead.

| Step  | Compare                                                         | What to watch                                                                                                                    |
| ----- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 4.4.1 | Current camera vs fixed heading with identical body motion      | Step both ways while tracking the ball. Check visual drift. The same replay must produce identical contacts.                     |
| 4.4.2 | Automatic turn vs square, then add Q/E                          | Repeat the same push from either side. Turning in place should preserve aim within reach. Try a wide ball that rewards turning.  |
| 4.4.3 | Centre the ready hand, then compare passive and assisted blocks | Test a relaxed return, a deliberate soft touch and a hard drive separately. Keep clear misses possible.                          |
| 4.4.4 | Current swipe vs a left-button brush                            | Call a straight diagonal or a curve before the feed. Try both sides, early and late. Check for unwanted spin on ordinary drives. |
| 4.4.5 | Repeatable feeds, then a cooperative bot in phase 5             | Alternate short, deep and wide. Check whether a player can recover and change tactics during a real exchange.                    |

**First playtest targets.** After a warm-up, alternate A–B–B–A in ten-ball
blocks with the same feeds and sensitivity. Keep results per player. Aim for
18 of 20 easy returns and a run of ten. In separate drills try for 7 of 10
called table thirds and 7 of 10 requested curves landing in. Check that the
player can explain misses and still feels in control.

**Rally test.** A run of ten successful feeds only measures consistency.
With a cooperative bot, count consecutive legal returns by both players.
Try to reach ten, then deliberately break the pattern with a change of
depth or angle. Check that the bot has to move and the player can recover.
If both controls pass, prefer the one players can repeat and explain.

Record local input traces including misses. Separate no contact, rim contact,
net, short, long, wide and wrong placement. Show one practice hint after a
miss, such as “Passed 3 cm left of the blade”. Keep the view clear mid-shot.

Defer the binding for topspin and backspin until the pace test passes.
Forward and back already control depth. Test a separate technique choice
before adding another interpretation to that gesture.

[Measurements, design references and reproduction](../reviews/2026-12-24-rally-controls.md)
