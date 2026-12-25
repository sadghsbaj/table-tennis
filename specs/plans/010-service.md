# 5.4 Serve practice

Keep `/#rally` as a repeatable opening feed. At `/#serve`, play out the
same ball after each successful serve. Start with two serves per side.
Allow either player to serve continuously in practice. Match scoring and
service order at deuce belong to the singles game.

## 5.4.1 Flight and decisions

Release behind the end line at 1.04 m with zero spin. Integrate the toss
with the existing air model at 120 Hz. Both serves meet the descending
ball near release height. The local toss rises 59 cm at 3.561 m/s initial
speed and reaches contact halfway through tick 84. The partner's toss
rises 43 cm at 3.015 m/s and reaches contact halfway through tick 72.
Solve for a moving blade that can supply the requested pace and spin.
The collision solver supplies the actual rebound.

Require a top or upper edge contact on the serving half, then one on
the receiving half. A net assembly touch between those contacts makes
an otherwise valid serve a let. Repeat it with the same server. A miss,
wrong half, side hit or failed crossing ends the attempt. Only the
receiving bounce unlocks returns. Count returns from that point onward.

## 5.4.2 Local gesture

Move into position and left-click to release. The ball stops following
the feet at release. Collect sensitivity-adjusted mouse travel for the
first 600 ms. Keep the longest forward push and its lateral aim so a
return to neutral preserves the shot. Show **Swing ready** once the swipe
clears the minimum travel of 10 counts. Forward travel sets pace and
topspin. Above 185 counts, reduce the gain smoothly to keep fast serves
clear of the net. Side travel steers the shot and adds sidespin.
Assist the final 100 ms
and blend the follow-through into the live paddle. Test a normal push,
a fast flat serve into the net and a wide diagonal from different depths.

## 5.4.3 Partner

Cycle six reproducible strokes beginning with a central ball that accepts
a stationary soft block. Drive the existing backhand serve clip from
simulation time. Move the stance behind the end line, match the palm to
the release point and bind the wrist to the simulated blade at impact.
On a local serve the partner starts ready and plans a return after the
first bounce.

## Checks

- [Simulation](../../packages/game/src/service.test.ts) covers both servers,
  gesture timing, spin, legal bounces, faults, lets and the first exchange.
- [Rig](../../apps/web/src/rendering/partner/actor.test.ts) samples all six
  swings including the grip and the contact between ticks.
- [Browser](../../tests/e2e/serve.e2e.toml) exercises mouse capture, toss,
  rally continuation, settings and receiving a serve.
