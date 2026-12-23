# Player model comparison

**Local review only.** Compare `002-Male.glb` and `003-Female.glb` in
[`/review/`](../../README.md#review-artwork). The standalone `001-Paddle.glb`
and the current in-game prototype stay unchanged.

## What to check first

Both drafts use the same sports kit and a six-second stance loop. Pause each
in front, side and back views. Check the head size, shoulders, elbows and
knees, then watch the feet and clothing as the player bends. Decide on the
silhouette before refining faces or building more outfits.

The local source is the Standard edition of
[Quaternius Universal Base Characters](https://quaternius.itch.io/universal-base-characters)
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
It includes the two Superhero bodies used here. Both rigs have the same 65
joint names and hierarchy. Limb lengths differ. The draft uses shared pose
targets with separate foot placement per rig.

## Static grip review

Open `004-Male-Grip.glb` and `005-Female-Grip.glb` side by side. Both hold
the same paddle in the right hand. Check the index finger along the lower
edge of the red backhand face, the thumb on the black forehand face and the
three fingers around the handle. Turn the view edge-on to check contact.

The paddle is attached to `hand_r`. For animation, use the local
`art/work/grip/*-Grip-source.blend` files with the original rest pose.
The static review copies use the ready stance as their bind pose.

## Next small tests

1. Once the grip looks right, try a slow forehand and then a backhand on both
   rigs. Keep the gameplay contact point and reach independent of appearance.
2. Try two hairstyles on one head. Fit hair to each head shape, then change
   hair and jersey colors on individual players. Mask the iris before tinting
   it so the whites and highlights stay intact.
3. Preview four players together at court distance. Prioritize readable team
   colors and silhouettes. Store body, hair and palette choices as IDs so
   multiplayer clients can reconstruct an outfit from the same local assets.
