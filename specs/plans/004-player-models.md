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

## Forehand preparation

Open [006-Forehand.glb](http://localhost:5173/review/#006-Forehand.glb)
locally. Use **Front** at half speed to follow the weight shift onto the
right leg, torso turn and trailing wrist. Pause around 1.0 s and switch to
**Side** to check the bent elbow and paddle height. Both soles should stay
planted. The slow return completes the 2.7 s review loop. Contact and
follow-through are still open.

Compare [007-Forehand.glb](http://localhost:5173/review/#007-Forehand.glb)
at 1.1 s from above the playing arm. More of the turn comes from the arm.
The peak angle between the forearm and hand bones drops from 55° to 20°.
The blade center stays within 1.3 cm of the original position at that pose.

The [forehand drive guide](https://www.activesgcircle.gov.sg/learn/table-tennis/how-to-execute-a-table-tennis-forehand-and-backhand)
informed the compact turn. The local draft in `art/work/forehand/` starts from
the male grip source and adds one forearm twist bone. It keeps the paddle
attached to the right hand. The review timing is independent of gameplay.

## First forehand drive

Open [008-Drive.glb](http://localhost:5173/review/#008-Drive.glb) at quarter
speed. In **Front**, watch the player load the right leg at 0.54 s. Pause
at **0.70 s** to check the orange ball against the middle of the black rubber.
Switch to **Side** to see how far in front of the body contact happens. The
paddle finishes near eye level around 0.89 s. The player returns to the
ready stance by 1.60 s.

The two local videos and pose data in `videos/` informed the timing and
balance. The male rig has shorter arms, so the draft uses its own reach
and grip. The weight transfer and compact finish follow the
[Table Tennis England guide](https://newsarchive.tabletennisengland.co.uk/news/archived/developing-forehand-strokes/).
The 40 mm ball is an animated guide for this review. Gameplay will determine
the actual ball path and contact time.

## Next small tests

1. Once the drive feels right, adapt it to the second rig before testing the
   backhand. Keep the gameplay contact point and reach independent of appearance.
2. Try two hairstyles on one head. Fit hair to each head shape, then change
   hair and jersey colors on individual players. Mask the iris before tinting
   it so the whites and highlights stay intact.
3. Preview four players together at court distance. Prioritize readable team
   colors and silhouettes. Store body, hair and palette choices as IDs so
   multiplayer clients can reconstruct an outfit from the same local assets.
