# 5.1 Training rally

Try a block, a diagonal drive and a wider return in the same exchange at
`/#rally`. Keep `/#machine` for repeating one shot under the same conditions.

## Play loop

- Start on mouse capture. Use the same opening feed as the ball machine.
  A short toss and a backswing signal the start without an extra timer.
  The first three replies stay near centre. Later ones vary in pace and
  placement. The opening side alternates between runs.
- Let a steady block flow into a brush. After contact, allow the player
  to finish the stroke. If the mouse rests, ease the blade back towards
  the ready position. A deliberate gesture takes over on its own axis.
  A small correction does not cancel the rest of the recovery.
- Count a return on its first legal landing across the net. Only the
  receiver can strike, after the bounce. Show why a run ended, then
  feed again. Keep the session best across restarts.
- Pause on loss of capture. Space allows rehearsal with the ball frozen.

## Partner

Predict the incoming bounce once per player strike on a copy of the ball.
Choose a reachable contact and solve for paddle orientation and velocity
using the centre of the rubber. Move the visible paddle through that pose.
On the partner's right, turn the handle in and present the other rubber.
Keep the stroke linear through contact and shorten the backswing near the
deck. Both paddles use the same collision and friction solver at 120 Hz.
The live ball can clip the net, land twice or beat the partner outright.

## Checks

A gentle diagonal brush should clear the net in both directions. Follow
the wider replies for at least 15 legal returns in 30 seconds. Replay
identical inputs at 30, 60, 144 and 240 render FPS and compare positions
and counts. Check pause, release, misses and the next feed in the browser.

The [control review](../reviews/2026-12-24-rally-feel.md) records the inputs
and results for recovery, moving shots and early contact near the table.

The [animated partner](009-animated-partner.md) uses this same drill.
Match serves, scoring and opponent difficulty remain separate steps.
