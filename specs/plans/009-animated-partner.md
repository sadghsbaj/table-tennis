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
  the download fails. The local player remains a paddle in this view.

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
