# Table Tennis

A browser table tennis game in early development. A ball travels back and forth
in a WebGL 2 preview driven by a [120 Hz simulation](specs/adrs/0003-fixed-step.md).
Switch between singles and doubles to see the local lineup. The controls also
work when WebGL 2 is unavailable.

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

Run `mimir test e2e` with Mimir and a WebGL 2 capable Chrome or Chromium.
Mimir starts Vite on a free local port. On Linux without GPU access, run
the local scenarios with Chrome's software renderer instead.

```sh
mimir test e2e --browser "$PWD/tests/e2e/chrome-software.sh"
```

The launcher defaults to `google-chrome-stable`. Set `CHROME_BIN` to select
another Chromium executable. Screenshots are in `.mimir/cache/e2e/runs/`.

## Project layout

- [apps/web](apps/web) contains the Svelte UI and browser entry point.
- [packages/game](packages/game) contains the TypeScript game model shared by the UI and tests.
- [specs](specs) tracks [decisions](specs/adrs), [plans](specs/plans) and [reviews](specs/reviews).

Start with the [roadmap](specs/roadmap.md) and [gameplay proposal](specs/design/gameplay.md).
