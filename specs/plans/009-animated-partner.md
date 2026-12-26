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
  the download fails.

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

Keep the original rally camera and show only the local paddle. Follow
footwork with a fixed heading towards the net. Keep the mouse
independent of the camera. The training partner retains the full rig
and body contacts.

Choose the representation from the viewer's seat. Other players appear as
full characters. All views agree on the simulated paddle pose and contact time.

## Asset

The [player study](004-player-models.md) uses the CC0 Standard edition of
[Quaternius Universal Base Characters](https://quaternius.itch.io/universal-base-characters).
The game ships the fitted characters from studies 009 and 010 with clips 03, 04,
07, 08, 16 and 17. The opening stroke adapts the backhand serve to the
training toss. The practice ball and the duplicate paddle geometry are
removed. The empty Paddle node records the grip relative to hand_r.

Both runtime GLBs are checked in. To stage a rebuild with the local Blender
5.2 sources, run the following from the repository root. See the
[profile plan](018-player-profiles.md) for study 010 and the hairstyle meshes.

```sh
blender --background --factory-startup --disable-autoexec \
  -noaudio art/work/rally/009-Male-Rally.blend --python-exit-code 1 \
  --python tools/blender/export_partner.py
```

## Checks

The [rig tests](../../apps/web/src/rendering/partner/actor.test.ts) load
the shipped GLBs, check the toss and replay both directions at three powers.
They compare the blade and grip through fractional contact, check clearance
above the deck and bound movement between ticks. The [browser replay](../../tests/e2e/training.e2e.toml)
checks the rendered partner at a wide return, pause, recovery and a new run.
