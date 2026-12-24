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

## Full points at the table

Watch [both points in the hall](http://localhost:5173/review/exports/014-Match-Play.webm)
at normal speed. Open the models below to rotate the view or scrub a shot.

- [012-Point.glb](http://localhost:5173/review/#012-Point.glb) shows a
  seven-shot singles rally. Watch the backhand block at **4.08 s**, the
  two steps around the ball and the winning forehand at **5.21 s**.
- [013-Doubles.glb](http://localhost:5173/review/#013-Doubles.glb) follows
  four players through two turns each. Use **Reset** to see how each partner
  clears the lane. The lob at **5.13 s** sets up the smash at **6.17 s**.

Each 9.4-second loop uses one choreographed ball and the game table.
The flight and timing are fixed for review. Match physics will supply them
when the strokes enter gameplay.

## Individual animations

Watch [011-Hall-Reel.webm](http://localhost:5173/review/exports/011-Hall-Reel.webm)
or the [MP4 version](http://localhost:5173/review/exports/011-Hall-Reel.mp4)
for a 23-second look at both players at the table. The final smash plays at
half speed. The other movements run at normal speed.

Open [009-Male-Rally.glb](http://localhost:5173/review/#009-Male-Rally.glb)
and [010-Female-Rally.glb](http://localhost:5173/review/#010-Female-Rally.glb)
in separate tabs. Start with **01 Rally** at full speed. Both files have
the same 30 clips. Use the playback menu to compare them side by side.

| Clips | What to watch                                                                     |
| ----- | --------------------------------------------------------------------------------- |
| 01–02 | Six feeds with footwork, then a forehand–backhand change in place                 |
| 03–10 | Drives, blocks, pushes and topspins on both sides                                 |
| 11–14 | Smash, defensive lob and two wide returns                                         |
| 15–16 | Forehand and backhand serves from an open palm                                    |
| 17–19 | Ready stance, lateral shuffle and steps toward and away from the table            |
| 20–23 | Short attacking flicks and defensive chops on both sides                          |
| 24    | Hit, move diagonally out of a doubles partner's lane and return for the next ball |
| 25–27 | Two late reaches where the ball keeps going, then a reset between points          |
| 28    | Step in, take the pace off a short serve and recover                              |
| 29    | Block on the backhand and step around to attack the next feed with a forehand     |
| 30    | Serve, recover and drive the third ball                                           |

Pause single returns at **0.70 s** to inspect contact. For serves, check
the release at **1.10 s** and contact at **1.65 s**. In clips 29 and 30 the
second contacts are at **2.00 s** and **3.05 s** respectively. Switch
between **Front** and **Side** at quarter speed to check the gaze, free
hand and racket angle. All clips start and end in the same ready pose.
The players share timing and have individually fitted grips, foot pivots
and toss heights.

The local Blender sources and motion checks live in `art/work/rally/`.
The 120 Hz clips include an orange practice ball that fades between feeds.
The footwork draws on [Table Tennis England's drills](https://newsarchive.tabletennisengland.co.uk/news/archived/footworkdrills-regular-and-irregular/).
The toss follows [ITTF service guidance, section 2.6](https://documents.ittf.sport/sites/default/files/public/2023-06/2023_ITTF_Statutes_clean_version.pdf#page=40).

## Next small tests

1. Try a simulated feed on each side. Let the simulation determine reach,
   ball position and contact time. Check that the animation fits both bodies.
2. Try two hairstyles on one head. Fit hair to each head shape, then change
   hair and jersey colors on individual players. Mask the iris before tinting
   it so the whites and highlights stay intact.
3. Try distinct team colors in the doubles study. Check that all four
   silhouettes stay readable at court distance. Store body, hair and palette
   choices as IDs so multiplayer clients can reconstruct each outfit.
