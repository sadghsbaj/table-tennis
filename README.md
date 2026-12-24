# Table Tennis

A browser table tennis game in early development. The first WebGL 2 court
opens in an inspection view. Drag to orbit, scroll or pinch to zoom, and use
**Reset** to return to the starting angle. The paddle and ball on the table
are stationary props for scale. Rallies come later.

## Try the ball machine

Open **Ball machine** or go to `/#machine`. Watch the three lights on the
launcher. Every 2.5 seconds it sends the same topspin ball down the centre.

- Click the court or **Control paddle** to capture the mouse. Reach right
  for forehand (black facing you) or left for backhand (red facing you).
  Return to the centre to play with the same face.
- Use **WASD** or the **arrow keys** to move your player. The small dot shows
  your position. Step wide and the player turns towards the table. The camera
  follows gently. Tap left to line up the resting blade with the central feed.
- Push straight ahead or angle your push left or right to aim with either
  face. Pull back or pause briefly and move sideways to switch again.
- For **sidespin**, start straight and sweep sideways just before contact.
  A sweep to the right sends the ball right and bends it back to the left.
  Compare that with a steady diagonal push.
- **Right-click** to flip the paddle and take manual control. Each further
  right-click switches sides. The **Manual** badge stays on across feeds.
- **Space** freezes the feed while you practise steps and strokes. Press again
  to resume. **R** starts from ball 01 with the initial stance and automatic
  switching.
- **Esc** releases the mouse. Use the sliders button to adjust sensitivity.

For a [first return](specs/plans/006-one-return.md#422-moving-paddle-contact),
bring the blade slightly left onto the centre line and pull back a little.
Push smoothly as the ball reaches the end line. From the back of the area,
let it travel a little further before pushing. Contact happens automatically
where the ball touches the blade. The hand can reach up to 3 cm sideways
or vertically to help with a close call. Keep the same preparation and vary your
mouse speed through contact. Try landing 20–30 cm past the net, then 80 cm.
**Last hit** shows contact zone, outgoing speed and spin. After the bounce
it adds the distance past the net and any noticeable curve from the initial
heading. A passive block can fall short and a hard push can go long.

## Inspect ball flight

Open **Ball flight** or go to `/#flight`. White dots trace your shot at equal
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

Open **Character** or go to `/#character`. Toggle **Ready stance** to compare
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

Use Node.js 22.12+ on the 22.x line or Node.js 24 LTS and pnpm 12.25.1.
From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. No game server or credentials are required.

| Command           | Purpose                                    |
| ----------------- | ------------------------------------------ |
| `pnpm test`       | Run all colocated Vitest tests once        |
| `pnpm test:watch` | Rerun tests as files change                |
| `pnpm build`      | Build the browser app into `apps/web/dist` |
| `pnpm preview`    | Serve the last production build locally    |

## Browser checks

Run `mimir test e2e` with Chrome or Chromium. Mimir starts Vite on a free
local port and enables GPU access for WebGL 2 in headless Chrome. On machines
without GPU access, opt into software rendering for the local scenarios.

```sh
mimir test e2e --chrome-arg --use-gl=angle --chrome-arg --use-angle=swiftshader
```

Screenshots are in `.mimir/cache/e2e/runs/`.

## Project layout

- [apps/web](apps/web) contains the Svelte UI and browser entry point.
- [packages/game](packages/game) contains the TypeScript game model shared by the UI and tests.
- [specs](specs) tracks [decisions](specs/adrs), [plans](specs/plans) and [reviews](specs/reviews).
- [Mimir reports](specs/mimir) document tooling issues with reproducible examples.

Start with the [roadmap](specs/roadmap.md) and [gameplay proposal](specs/design/gameplay.md).
