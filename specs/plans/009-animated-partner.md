# 5.2 Animated training partner

Open `/#rally`. Watch the toss, block down the middle, then alternate
short angles and fast drives on both sides. Pause to inspect the grip.
The ball machine and home paddle keep their existing controls.

## Motion

- Sample the clips on the interpolated ball clock. Pause freezes the partner
  even while the player rehearses. Prepare the next toss during the reset.
- Use the planned counter to choose the rubber, blend the drive with a
  step-in push and time the weight transfer. Place each foot separately.
  Hinge at the hips to keep the body clear of the end line.
- Use the authored swing for preparation and recovery. Through impact,
  solve the playing arm from the simulated paddle and the original grip
  transform. No animation writes to the training state.
- Load the model only for Rally. Keep the existing paddle playable if
  the download fails. Both players share the same source asset.

## Body contacts

The visible partner supplies rounded segments attached to the animated bones
at both ends of each 120 Hz tick. The game compares the swept ball against
the moving segments, paddle and court in time order. It uses the local
velocity at the impact point and the same friction and spin model as other
surfaces. Body restitution (0.28) and friction (0.45) are tuning values.

A body hit after a legal landing ends the rally as a winner. A direct drive
past the end line is long. Keep simulating rebounds until the next feed
without changing the result or awarding a second return. Skip the body
during the opening toss and when the model is unavailable.

## 5.3.1 First-person view

A camera behind the player hid part of the near rubber behind the shoulder.
Use a steady first-person view with enough room to see the handle during a
pullback. Follow footwork and explicit turns around the ready hand. Keep
the higher ball-machine view as a reference.

The local arm has an independent copy of the skeleton. Show only the
playing arm and wristband. Place the hand from the interpolated paddle and
the same shakehand grip as the partner. Extend the upper arm out of frame
and compensate at the elbow to preserve the forearm and hand proportions.
This is a visual effect only. It never writes to the paddle or supplies
collision geometry. The opponent still uses the full animated body.

## Asset

The [player study](004-player-models.md) uses the CC0 Standard edition of
[Quaternius Universal Base Characters](https://quaternius.itch.io/universal-base-characters).
The game ships one fitted character from study 009 with clips 03, 04,
07, 08, 16 and 17. The opening stroke adapts the backhand serve to the
training toss. The practice ball and the duplicate paddle geometry are
removed. The empty Paddle node records the grip relative to hand_r.

The runtime GLB is checked in. To rebuild with the local Blender 5.2 source,
run the following from the repository root.

```sh
blender --background --factory-startup --disable-autoexec \
  art/work/rally/009-Male-Rally.blend --python-exit-code 1 \
  --python tools/blender/export_partner.py
```

## Checks

The [rig tests](../../apps/web/src/rendering/partner/actor.test.ts) load
the shipped GLB, check the toss and replay both directions at three powers.
They compare the blade and grip through fractional contact, check clearance
above the deck and bound movement between ticks. The [browser replay](../../tests/e2e/training.e2e.toml)
checks the rendered partner at a wide return, pause, recovery and a new run.
