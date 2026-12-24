# How a rally should feel

## Phase 0 principles

Aim for believable table tennis with forgiving contact. A beginner should be
able to keep a rally going. An experienced player should win by reading the
opponent, changing pace and finding open space.

Keep the rhythm relaxed enough for several exchanges. Most balls should be
playable from a ready stance. Make the mouse the primary input and reward
footwork with better angles. Players should be able to explain why they missed.

Start with local singles and doubles against bots. Use 11 points with a
two-point lead as the default. Allow other targets later. Online matches
should follow the same rules.

Keep footwork available in ball-machine practice, bot matches and multiplayer.
Moving the player moves the centre of their reach. Changing opponents keeps
the same movement and paddle controls.

**The exact controls are open.** Judge each prototype by how reliably players
can block, place a shot and recover for the next ball.

## Shared assumptions for the first playtest

These are hypotheses for a playtest. Change one variable at a time.

- **View.** Start just above and behind the player, centered on the table.
  Keep the camera steady during footwork. Frame the player low enough to see
  the near edge and the paddle. Compare with first person on identical feeds.
- **Movement.** Use WASD or arrows for lateral steps and limited forward and
  backward movement. Let the player character reach for nearby balls and
  choose forehand or backhand from the contact position.
- **Contact.** Let paddle angle, paddle velocity and incoming ball motion
  determine the return. Limit the angles available at full reach. A soft shot
  can hit the net and a hard one can go long. Reward clean contact with control.

## Stroke experiments

**Try continuous control first.** Move the paddle left and right and a short
distance forward and back within arm's reach. Assist with height and a neutral
face angle. The ball meets the paddle without a click. Try a short, assisted
block for a steady mouse on [slow feeds](../plans/006-one-return.md).
Yielding slightly absorbs pace and a forward push adds it.

Use the paddle's forward velocity around contact to add pace. Smooth brief
spikes and cap the response so a small flick stays controllable. Start without
an acceleration bonus. Try steering the face with the direction of a forward
stroke. A sideways reach alone should still allow a straight block.

**Keep click and drag as a comparison.** A click blocks. Drag sideways to aim,
forward to add pace or back to soften the shot. Release to swing. If continuous
control turns repositioning into unintended attacks, try a hybrid. Default to
a neutral block and hold the button to steer and add pace. Contact stays automatic.

Compare the same sequence with adjustable sensitivity in each version. Block
twice down the middle, push into the open right corner, then recover to block
the next ball. Watch for accidental shots on the way back.

## Feedback and presentation

Use a modern, hand-painted 3D look with clear silhouettes, expressive movement
and a ball that stands out against the court. Synchronize paddle contact,
sound and ball response. Try a short direction cue whose length shows pace.
Reserve predicted trajectories for practice. Keep translucent, frosted-glass
panels in menus and away from the ball during play.

## Questions for playtesting

1. Can a new player return a slow central feed several times without moving?
2. Can they alternate left and right at the same pace, then vary pace toward
   the same side? Does a fast sideways reach accidentally add pace?
3. Which view makes short balls, wide shots and a doubles partner easiest to
   read? Record any moment the player model hides the ball.
4. Does stepping into position feel worthwhile? Try a recovery lunge only
   if ordinary footwork leaves too many reachable balls out of play.
