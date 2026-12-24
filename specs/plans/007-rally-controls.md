# 4.4 Rally controls

**Rally selected after playtesting.** Keep free movement, body turns, both rubbers and real
contact. Make a steady return easy enough that the next decision is where to
send the ball. A difficult shot should still be worth trying.

Try this sequence. Block twice. Step left, open the shoulders and drive wide
to the right. From the same preparation, play short instead. Then brush one
back towards the centre and recover. Each choice should feel deliberate.

## What the player does

| Input           | Response to try                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| WASD or arrows  | Step along the table axes. Steps alone leave the view heading unchanged.                                                  |
| Tap Q or E      | Turn left or right by one stance. Start with −12°, square and +12°. Tap the opposite key to return to square.             |
| Move the mouse  | Guide the blade freely. Push forward for pace and diagonally for placement. A small push should suffice for a rally ball. |
| Hold left mouse | Drag sideways to set sidespin. Keep holding until the hit. Release early to cancel and move the blade freely.             |
| Right-click     | Keep the current manual forehand and backhand switch. Preserve Auto until the first switch.                               |

### Why move if a block is easy?

A compact block buys time but leaves a comfortable ball for the opponent.
Stepping early gives room to hit sharply across the table or play short from
the same preparation. A hard drive takes longer to recover from because the
blade travels further. Let the player reverse immediately. Avoid a cooldown.

### How the hand responds

- **Stance.** Turning the body 12° shifts the hand's reach about 8 cm
  towards that side. The view pivots around the ready hand with the
  shoulders. Turning leaves the blade angle and a central block unchanged.
- **Reach.** During the last 160 ms, estimate the crossing from ball flight
  and foot velocity. Move the blade by up to 13.5 cm within its reach.
  In the final 32 ms, stop tracking and absorb 60% of the sideways step
  where possible. Retain the player's mouse movement and input for power.
- **Depth.** The elevated camera separates the first bounce from the ready
  hand. Soft shadows tighten near contact and stop at the edge of the
  surface. The rubber briefly hides the ball at impact.
- **Control.** Start the ready hand on the centre line for the first drill.
  Try a small visible forward block when the player settles the blade in the
  path of an easy ball. Pull back to soften the return. A push takes over
  immediately. Never add the block's speed on top of a drive.
  A stretched block should return a weaker ball. A rushed drive can go long.
  Keep the current short-to-deep range and avoid random misses.
- **Spin.** Hold the left button to use lateral mouse travel for spin,
  even during the countdown or rehearsal. Full strength takes 48 scaled
  counts. Drag right to start right and bend back left. Reverse the drag
  to reduce or reverse the spin. A forward push still controls pace.
  Use footwork to line up or release to reach sideways again.
- **Recovery.** Show the preparation immediately, carry the wrist through
  impact and give control back on reversal. Clear the stored gesture on
  contact, a miss, release, face switch, entering pause, reset or lost capture.
  The visible blade must touch the ball. Never steer a ball after impact.

## Playtest

The [original comparison](../reviews/2026-12-24-rally-controls.md) is archived.
Use [Ball machine](../../README.md#try-the-ball-machine) to repeat the
following drills with the current controls.

1. Block three centre balls while facing left, square and right. Check that
   they land in the same spot. Then compare how far the hand reaches wide.
2. Repeat a straight push while moving left and right. Compare short and deep.
3. Switch to Alternate. Try to take each wide ball while still moving.
4. Call a diagonal or a curve before launch. Try early and late swipes on both faces.
5. Watch for the bounce from the near and far limits. Check whether the
   ball stays visible above the ready blade until the final approach.

**First playtest targets.** After a warm-up, aim for 18 of 20 easy returns and a
run of ten. In separate drills try for 7 of 10
called table thirds and 7 of 10 requested curves landing in. Check that the
player can explain misses and still feels in control.

**Rally test.** A run of ten successful feeds only measures consistency.
With a cooperative bot, count consecutive legal returns by both players.
Try to reach ten, then deliberately break the pattern with a change of
depth or angle. Check that the bot has to move and the player can recover.

Record local input traces including misses. Separate no contact, rim contact,
net, short, long, wide and wrong placement. Show one practice hint after a
miss, such as “Passed 3 cm left of the blade”. Keep the view clear mid-shot.

Defer the binding for topspin and backspin until the pace test passes.
Forward and back already control depth. Test a separate technique choice
before adding another interpretation to that gesture.

[Measurements, design references and reproduction](../reviews/2026-12-24-rally-controls.md)
