# Table Tennis

Play at `/` in a desktop browser with WebGL 2. Choose **Singleplayer** for
**1v1** or **2v2**, or **Training** for the ball machine, rallies and serves.
Choose **Multiplayer** for a private online **1v1**. The first side to 11
with a two-point lead wins.

- Move with **WASD** or the arrow keys. Swipe the mouse to strike.
  Right-click to switch to manual flipping. Turn **Auto flip paddle** back
  on in settings. Click to toss and swipe forward on your serve.
- **Esc** pauses or resumes. In menus, move with **↑** and **↓** and choose
  with **Enter**, **Space** or **N**. **Space** also pauses during play.
  If the browser blocks mouse capture after **Esc**, click **Resume** or
  press **Space**. Use **F** to switch fullscreen and **M** to mute.
- Choose weather in match or training setup. The default is **Random**.
  A dot beside the score marks the server.
- The [menus](specs/plans/014-menu-preview.md) remember sensitivity,
  automatic flipping, the sound mix and the optional **Show FPS** setting in
  this browser. The top-right counter shows rendered frames during play and
  browser frame cadence in menus.
- In **Settings → Sound**, adjust **Master**, **Game sounds**, **UI sounds**
  and **Music** independently. Set Music to zero to play with effects only.
  Music starts after your first interaction, fades into the background during
  play and sounds muffled on pause. See [audio credits](apps/web/src/audio/CREDITS.md)
  or choose **Music credits** in the sound settings.

## Customize your player

Click your portrait at the top left of **Play**. Choose **Male** or **Female**,
try a hairstyle, then pick colors for hair, skin, eyes, kit and paddle.
Drag the preview to turn it. The buttons below it frame the whole player,
face, outfit or paddle. Roll the dice to try a combination. **Undo changes**
restores your last save. **Back** and **Esc** discard the draft.

**Save changes** updates your account. You see the paddle in first person
and your opponent sees the full player. The profile also appears in invites
and the lobby. With `pnpm dev`, the browser saves a separate look per
`?player=` name. See [player profiles](specs/plans/018-player-profiles.md).

## Play in a desktop window

Open the game in Chrome or Edge and sign in. Choose **Install app** beside
Settings when the browser offers installation, or install from the browser
menu. Choose the window option if prompted. Launch **Table Tennis** from
your desktop, then resize or tile it like any other window. The fullscreen
button and **F** during play still work.

The app opens the same site and uses the same sign-in as your browser
profile. It needs a connection to launch. Close the original tab when
switching to the app so only one window owns your multiplayer seat.

## Invite a friend

1. Open **Multiplayer**. Pick the first server and weather, then choose
   **Create lobby**. The list shows other players currently in the game.
2. Select **Invite** next to a name. The other player can accept or decline
   directly in the menu. Invitations expire after a minute.
3. The guest turns on **Mark as ready**. Click **Ready** to switch it off.
   Changing the rules also clears readiness. The host clicks **Start match**
   and the guest clicks **Enter match** for mouse capture.
4. Either player can pause. **Back to lobby** ends the match for both and
   keeps the pair together. **Leave lobby** frees a guest seat or closes
   the lobby if the host leaves.

Reloading restores your seat for up to 60 seconds. Use **Enter match** to
resume from the last confirmed state. One tab per account owns the seat.
The lobby lives in server memory and ends when the service restarts.

To test with `pnpm dev`, open `/?player=Alex` and `/?player=Sam` in separate
windows. These names only work in development. On the deployed site use
two signed-in accounts on separate computers for simultaneous mouse input.

### Compare an online match

Press **F2** during an online match to toggle live network stats. Under
**Settings → Multiplayer**, the overlay and recording each have their own
switch. Both are off by default.

1. For a side-by-side comparison, both players enable **Record network
   stats** before starting. The recording continues with the overlay hidden.
2. Pause or finish the match and choose **Download report**. The latest
   recording is also available in Settings until you reload, close the
   window or record another match. Only the switches persist across reloads.
3. Share the two JSON files manually. The same random match ID appears in
   both filenames, with **home** for the host and **away** for the guest.
   Include the score when you noticed the issue.

The [report](specs/plans/017-multiplayer.md#88-match-diagnostics) contains
timings, scores and corrections. It contains no player names, credentials,
raw controls, audio or video. Downloading saves a local copy.

## Development lab

Open `/lab` for the inspection view and the diagnostic controls described
below. Drag to orbit, scroll or pinch to zoom, and use **Reset** to return
to the starting angle. The paddle and ball on the table are stationary
props for scale. Lab settings are separate from the main game.

Use the weather icons in the [lakeside hall](specs/plans/013-lakeside-hall.md)
to switch between **Sunny**, **Cloudy**, **Rain** and **Snow**.
Ball physics stay the same.

## Try Free Doubles

Choose **Singleplayer → 2v2 → Start match** at `/`. You and your partner
play for Blue against two Orange bots. The difficulty applies to all three
bots. **You** or **Bot** picks the first server. With **You** selected,
service rotates through You → Bot 1 → Partner → Bot 2. Everyone serves two
points in a row, then one each from 10–10. A legal net serve repeats.
Serve anywhere on the receiving half. Either teammate may return any ball
after it bounces. **Rematch** swaps the opening team.

For unscored practice, open **Doubles** at `/lab#doubles` and choose
**Play doubles**. You start
on the left. Your teammate wears blue and the opposing pair wears orange.
Either teammate can take consecutive returns. Cross the middle and hold
your new side to let your partner adjust between shots.

- **Easy**, **Medium** (default) and **Hard** apply to all three bots.
  Changing difficulty starts a new session.
- Use the singles controls. Try blocking a fast drive, then step aside and
  let your partner attack the next ball. Their body fades when it obscures
  play. The blue paddle stays visible and collisions stay active.
- **Space** pauses. The counter tracks legal returns and your best rally.
  The two opponents alternate opening feeds after a miss.

Choose **Pair drill** at `/lab#pair` for repeatable ball-machine practice.

- **1**, **2** and **3** repeat left, middle and right feeds. **4** cycles
  through all three. Changing the pattern resets both players.
- Try **2**. Let the first ball through, then step right with **D** and
  hold your paddle steady to take the next one. Either player can take
  successive feeds. A miss leaves the ball live for a save if the partner
  has enough space behind you. Try backing up to see them leave you room.
- The top left shows who made contact and where the return landed. The
  practice JSON records the hitter, feed, tick and seconds into that tick.

See the [Free Doubles plan](specs/plans/016-free-doubles.md) for the team rules and tests.

## Replay two input streams

Open **Input replay** at `/lab#duel`, select **Stress** and click **Start
match**. Blue serves first. Use WASD and the mouse as in singles. On your
serve, click to toss and swipe forward. Press Space to pause.

The match responds immediately. A second simulation replays both players'
inputs with independent delays and stalls. **Behind** can rise during a
stall. **Mismatches** should stay at zero. Changing the profile starts a
new match. See the [test plan](specs/plans/017-multiplayer.md) for what
this local comparison measures.

## Play a network duel

With `pnpm dev` running, open **Solo network** from `/lab#duel` or go to
`/lab?net=solo#duel`. Start with **LAN** and **Blue serves**. Then try
**+120** and **You serve**. Each selection starts a new room. The delay
adds milliseconds to each client's round trip on top of the real connection.
Blue runs in a worker with a separate WebSocket. Both the worker and a
human guest use the same animated opponent, driven by their actual inputs.

For uneven connections, try **20 / 90** and **90 / 20**. The first number
is your extra round-trip time in milliseconds. The second is Blue's.
**Jitter** adds 50 / 100 ms with independent variation of ±20 ms per
direction. **Stalls** also holds a packet and everything behind it for
an extra 180 ms at intervals.
Check the maximum gap between updates and the mismatch count after a rally.

In solo mode, press **L** during play to disconnect your socket for one
second. The room freezes when you leave. The client automatically reconnects
and resumes at the last confirmed tick if both players are still ready.

For two human players, open **Host 1v1** at `/lab?net=host#duel`. Copy the
invite link to a second computer that can reach the same dev URL. Use a
reachable hostname on a trusted LAN. A localhost link stays on that machine.
Both players click **Start match**. Either can pause with Space or release
the mouse with Esc. Both must be active to resume. Reloading the original
link reclaims a vacant seat while the other player remains connected.
Leaving normally deletes an empty room. If the last socket drops unexpectedly,
the server keeps the room for 15 seconds. Keep the unauthenticated Vite server on a
trusted network.

## Simulate latency

Open **Latency** at `/lab#latency` and click **Play rally**. Start at 0 ms,
then try 80 ms. Move sideways and swipe to compare your position and blade
(mint) with the latest pose delivered to the bot (orange).

- **1–6** select 0, 20, 40, 80, 120 or 200 ms round-trip time. **G** cycles
  through the three playback modes. Each change restarts the rally. **Esc**
  opens the controls for jitter, packet loss and brief outages every 3 s.
- **Hybrid** (default) previews a received bot stroke using the same contact
  physics and adjusts the ball buffer to the age of incoming updates.
  **Predicted hits** counts previews later confirmed on the same tick.
- **Raw** shows the predicted flight until the remote contact arrives.
  **Smooth** buffers the far end of the flight and catches up on the way
  back. Your own movement and paddle always respond locally.
- **Received** shows the age of the latest delivered pose. **Ball buffer**
  shows the extra presentation delay applied to the ball. **Corrections**
  counts revisions over 1 cm to an already presented ball position and
  shows the largest revision since restart.

The [experiment](specs/plans/015-latency.md) runs entirely in one browser
against a bot. No live server or second player is connected.

## Play singles in the lab

Open **Singles** or go to `/lab#match`. Select **Easy**, **Medium** or **Hard**.
The first server is drawn at random. Click the server name to change it
before **Start match**. The orange dot marks the server. Click to toss and
swipe forward, then play with the same controls as Rally.

One game decides the match. Reach 11 with a two-point lead. Serve twice each
until 10–10, then once each. A legal serve that clips the net is replayed.
A net cord during play stays live if the ball lands in.

**Space** or **Esc** pauses the game and releases the mouse. Click
**Resume match** to continue. **Rematch** keeps the opponent and swaps
first serve. **New match** returns to setup. See [singles rules and bot
behavior](specs/plans/011-singles.md).

## Play a rally

Open **Rally** or go to `/lab#rally` and click **Play rally**. Keep the
paddle steady for the first block. Follow the next ball with your mouse.
Push forward for pace or brush diagonally for sidespin. No click is needed
at contact. Let the mouse rest after a drive to recover towards centre.

- **Short angle** — With **Soft block** on, line up early. Just before
  contact, make a small swipe parallel to the net with almost no forward
  push. A reach from out of position gives you less angle.
- **Power drive** — Draw back a little and flick forward through contact.
  The blade closes and brushes up to add topspin. Too much pace still
  sends the ball long.

The [training partner](specs/plans/008-training-rally.md) starts close to
centre and then mixes in wider shots. Watch the [partner's stance](specs/plans/009-animated-partner.md)
as you alternate a short angle with a deep drive. **Returns** counts your shots that
land on the other half. After a miss, check which way the ball passed
the blade and by how much. The next ball comes automatically. **Best**
lasts until you leave the view.

In Rally you see your paddle and the fully animated training partner.
Move with **WASD** or the arrow keys.
**Space** pauses for rehearsal, **R** restarts, and **Esc** releases the
mouse and pauses the rally. Click **Resume rally** to continue.

Press **M** or use the speaker button to mute court audio. The browser
remembers mute and mouse sensitivity across practice and singles. Sound
starts with mouse capture. The [ball contacts](apps/web/src/audio/contacts.wav)
and [shoe, net and jersey sounds](apps/web/src/audio/court.wav) are trimmed
mono samples from Sound. A shared stereo reverb places both players in the
hall. Sharp turns and fast, wide lunges bring out the squeak of rubber soles.

## Practice serves

Open **Serve** or go to `/lab#serve` and select **Practice serves**. On your
turn, left-click once to toss. Swipe forward while the ball is in the air.
A longer push adds pace. Angle the swipe to place the ball and add sidespin.
When **Swing ready** appears, you can bring the mouse back to centre.
The swing finishes automatically. Once the ball lands on both halves,
continue the rally with the usual controls.

Each side serves twice. A **Let** repeats the serve. Press **Esc** and open
**Practice settings** to cycle **Server** between **Two each**, **You** and
**Bot**. Changing the server starts a fresh drill. **Returns** counts your
successful returns after service. See the [serve plan](specs/plans/010-service.md).

## Try the ball machine

Open **Ball machine** or go to `/lab#machine`. Click **Control paddle** and
press **R** for a fresh [Rally drill](specs/plans/007-rally-controls.md).
Hold still for the first ball. The centred blade makes a short forward
block. Then pull back a little and push as the ball reaches the end line.
The three lights count down to each feed, 2.5 seconds apart.

- **WASD** or **arrows** move your feet. The view stays square to the table.
- **Mouse** moves the blade. Push diagonally to aim, faster for depth.
- **Sidespin** comes from brushing across the ball. Move forward with a
  slight sideways sweep. A faster brush adds more spin. The mouse always
  controls the blade, even if you hold the left button.
- Reach right for forehand or left for backhand. **Right-click** flips the
  paddle and takes over switching until the drill restarts.
- **Space** pauses the feed for rehearsal. **R** restarts from ball 01.

Watch the ball's shadow meet the ball at the bounce and separate as it
rises. The higher view keeps the bounce clear of the ready hand. The arm
compensates for part of a running step and can reach a little to meet a
close ball.

Press **Esc** to release the mouse. Open the sliders to tune sensitivity,
toggle soft block, or set **Feed** to **Alternate** for centre,
left, centre, right. The last ten attempts stay in memory while the
drill is open. **Save last 10 attempts** downloads their settings, starting
states, up to six seconds of inputs per attempt and results as local JSON.

## Inspect ball flight

Open **Ball flight** or go to `/lab#flight`. White dots trace your shot at equal
time intervals. The mint path shows the same launch without spin by default.
The rings mark the first landing. The preview follows one bounce, holds
briefly and repeats.

- Open **Shot** to try **Net**, **Net cord**, **Post**, **Edge**, **Side**,
  **Wide** and **Long**. Change the launch angle on **Edge** to turn a
  glancing hit into a miss. The result above the sliders follows the flight.
- Drag **Topspin** left of centre for backspin. Try **Sidespin** in **Top view**.
- Select **vs Gravity** and **Clear spin** to isolate drag, or switch **Air**
  off to replay the [gravity reference](specs/plans/005-ball-flight.md).
- **Impact** pauses at the first contact, including the net or post.
  Adjust spin while paused to follow that contact. **Pace** shows horizontal speed and **Spin** shows
  total turns per second, both before and after the bounce.
- **Drop** starts at 30 cm and shows the rebound height. With air enabled
  the ball should reach about 23 cm.
- Switch **Bounce** off to stop at the first contact.
- Drag the timeline to pause, zoom in and replay at **0.1×** to see rotation.

## Inspect the player

Open **Character** or go to `/lab#character`. Toggle **Ready stance** to compare
the playing pose with standing upright. **Skeleton** shows the joints and
**Face** frames the head. Drag to orbit, right-drag to pan and use **Reset**
to restore the full-body camera. The two poses are static.

## Review artwork

With `pnpm dev` running, open **Character → Review** or visit `/review/`.
Leave that tab open to follow the highest numbered export. Choose a filename
to pin it in the URL, for example `/review/#001-Paddle.glb`. Open a second
tab for another version. Drag to rotate, right-drag to pan and scroll to zoom.
Use the camera presets for comparisons. Rigged models can show their skeleton.
For animated models, choose a clip and play it at full, half or quarter
speed. Drag the timeline to pause on a pose. Change views while paused,
then press **Play** to resume at the selected speed.

Keep editable Blender drafts in `art/work/`. To publish a candidate, run
this command from the repo root with the desired file.

```sh
blender --background --factory-startup --disable-autoexec art/work/001-Paddle.blend \
  --python-exit-code 1 --python tools/blender/export_review.py
```

The script exports the visible objects to a self-contained GLB with the same
stem. Vite reloads the review when files change. Reuse a name for corrections
or increment the number to keep a previous version. The review also accepts
standalone `.glb`, `.png`, `.jpg` and `.webp` files in `apps/web/review/exports/`.
Both folders are local and ignored by Git. The review page and drafts stay out
of the production build. Integrate approved assets separately.

## Try the paddle

Choose **Paddle test** to open the [120 Hz preview](specs/adrs/0003-fixed-step.md).
Switch between singles and doubles to see the lineup, even without WebGL 2.
Adjust sensitivity and click the ball preview to capture the mouse. Move freely
to steer the paddle. Hold the left mouse button to light up the ring and use
WASD or arrow keys to see the movement direction. Press Esc to return to the
ball preview. The [input test](specs/plans/003-input.md) has no hits or player
movement yet.

## Local development

Use Node.js 22.13+ on the 22.x line or Node.js 24 LTS and pnpm 12.25.1.
From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The dev command also starts a loopback
WebSocket server for network duels. Restart Vite after editing server or shared
simulation code to reload both processes. The main game still runs locally.
For the production service, see [Deployment](deploy/README.md).

| Command           | Purpose                                    |
| ----------------- | ------------------------------------------ |
| `pnpm test`       | Run all colocated Vitest tests once        |
| `pnpm test:watch` | Rerun tests as files change                |
| `pnpm build`      | Bundle the browser and the Node server into their respective `dist` directories |
| `pnpm test:server` | Test the built service with a temporary database and two WebSocket clients |
| `pnpm preview`    | Preview the browser bundle without a game server |

### App icon

Edit [the SVG favicon](apps/web/public/icon.svg) and regenerate the two
launcher icons with ImageMagick and librsvg when the artwork changes.
The checked-in PNGs keep the build independent of those tools.

```sh
(
  cd apps/web/public || exit 1
  for size in 192 512; do
    magick -background none -size "${size}x${size}" RSVG:icon.svg -strip -depth 8 "PNG32:icon-${size}.png"
  done
)
```

## Browser checks

Run `mimir test e2e` with Chrome or Chromium. Mimir starts Vite on a free
local port and enables GPU access for WebGL 2 in headless Chrome. On machines
without GPU access, opt into software rendering for the local scenarios.
If Vite is already running, use `mimir test e2e --url http://localhost:5173`
with its actual URL.

```sh
mimir test e2e --chrome-arg --use-gl=angle --chrome-arg --use-angle=swiftshader
```

Screenshots are in `.mimir/cache/e2e/runs/`.

## Project layout

- [apps/server](apps/server) serves the game, profiles and authoritative 1v1 lab rooms.
- [apps/web](apps/web) contains the Svelte UI and browser entry point.
- [packages/game](packages/game) contains the TypeScript game model shared by the UI and tests.
- [specs](specs) tracks [decisions](specs/adrs), [plans](specs/plans) and [reviews](specs/reviews).
- Use [Mimir reports](AGENTS.md#mimir-issues) to submit tooling issues and verify fixes.

Start with the [roadmap](specs/roadmap.md) and [gameplay proposal](specs/design/gameplay.md).
