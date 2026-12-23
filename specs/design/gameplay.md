# How a rally should feel

## Design goals

Keep the rhythm relaxed enough for several exchanges. Most balls should be
playable from a ready stance. Make the mouse the primary input and reward
footwork with better angles. Players should be able to explain why they missed.

Start with local singles and doubles against bots. Use 11 points with a
two-point lead as the default. Allow other targets later. Online matches
should follow the same rules.

## First control experiment

These are hypotheses for a playtest. Change one variable at a time.

- **View.** Start just above and behind the player, centered on the table.
  Keep the camera steady during footwork. Frame the player low enough to see
  the near edge and the paddle. Compare with first person on identical feeds.
- **Movement.** Use WASD or arrows for lateral steps and limited forward and
  backward movement. Let the player character reach for nearby balls and
  choose forehand or backhand from the contact position.
- **Return.** A left click near contact blocks an easy ball toward the middle.
  Buffer a slightly early click until the ball reaches the paddle. A late
  swing can miss once the ball has passed.
- **Placement and pace.** Hold the left button and drag sideways to aim.
  Push forward to add pace or pull back to soften the return. Release to
  swing. Measure displacement from the press point so each stroke starts
  neutral. Holding longer adds no power. Offer adjustable mouse sensitivity.
- **Limits.** Use the gesture to set paddle direction and speed. Let physics
  determine the landing point. Reduce available angles when reaching wide.
  A soft shot can hit the net and a hard one can go long. Well-timed contact
  gives more control without a power bonus.

For example, block two balls down the middle. When the opponent leaves the right side open,
drag right with a small forward push. The open space should matter more
than hitting a narrow timing window.

## Feedback and presentation

Use a modern, hand-painted 3D look with clear silhouettes, expressive movement
and a ball that stands out against the court. Synchronize paddle contact,
sound and ball response. Try a short direction cue whose length shows pace.
Reserve predicted trajectories for practice. Keep translucent, frosted-glass
panels in menus and away from the ball during play.

## Questions for playtesting

1. Can a new player return a slow central feed several times without moving?
2. Can they alternate left and right at the same pace, then vary pace toward
   the same side? If release timing dominates, try aiming before the click.
3. Which view makes short balls, wide shots and a doubles partner easiest to
   read? Record any moment the player model hides the ball.
4. Does stepping into position feel worthwhile? Try a recovery lunge only
   if ordinary footwork leaves too many reachable balls out of play.
