# Table Tennis

A browser table tennis game in early development. The first WebGL 2 court
opens in an inspection view. Drag to orbit, scroll or pinch to zoom, and use
**Reset** to return to the starting angle. The paddle and ball on the table
are stationary props for scale. Rallies come later.

## Inspect the player

Open **Character** or go to `/#character`. Toggle **Ready stance** to compare
the playing pose with standing upright. **Skeleton** shows the joints and
**Face** frames the head. Drag to orbit, right-drag to pan and use **Reset**
to restore the full-body camera. The two poses are static.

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
