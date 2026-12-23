# 0001 Keep the game model independent of the browser

Accepted on 2026-12-23.

## Context

The first playable version runs locally with bots. A future server should be
able to decide points and match results using the same rules as the client.

## Decision

Use one pnpm workspace. The Vite app in `apps/web` owns Svelte 5, CSS, input
devices and, eventually, rendering. It imports `@table-tennis/game` through
the workspace package's public entry point.

The game package uses TypeScript without DOM types. Keep game rules, simulation
and bot decisions independent of Svelte, rendering, network transport and wall
time. Supply player input and elapsed simulation steps explicitly. Keep Vitest
tests beside the behavior they cover.

## Consequences

The browser can run a complete local match without a backend. The workspace
exports TypeScript source directly, so a future server must support that source
or add a build step. Add a server app when the first network experiment needs it.

Keep networking decisions open. Identical inputs alone do not guarantee that
different clients will agree forever. A network prototype should test correction
of divergent state along with input latency.
