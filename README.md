# Table Tennis

A browser table tennis game in early development. The current preview switches
between singles and doubles and shows the local player and bot lineup.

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

## Project layout

- [apps/web](apps/web) contains the Svelte UI and browser entry point.
- [packages/game](packages/game) contains the TypeScript game model shared by the UI and tests.
- [specs](specs) tracks [decisions](specs/adrs), [plans](specs/plans) and [reviews](specs/reviews).

Start with the [roadmap](specs/roadmap.md) and [gameplay proposal](specs/design/gameplay.md).
