# Mimir Performance & Leak Profiling Reference (`mimir perf`)

AI-agent-first performance, V8 CPU/allocation hotspot, Web Vitals, and memory/DOM leak profiling suite with statistical SQLite baseline tracking. Requires **no** `[perf]` section in `mimir.toml` (reads `[workspace].cache_dir`; `mimir perf e2e` reuses `[test.e2e]` browser/dev-server/viewport/timeout settings when present).

## 1. Subcommands & Baseline Storage

| Command | Summary |
|---|---|
| `mimir perf [run] [targets...] [flags]` | Profile Node.js JS/TS functions or `*.bench.*` / `*.perf.*` suites (3-phase: Timing -> V8 CPU/Heap -> GC Leak OLS). Default subcommand when omitted. |
| `mimir perf e2e [scenario.e2e.toml] [flags]` | Profile Chrome Web Vitals, layout/style metrics, JS CPU hotspots (`--cpu`), and DOM/EventListener/JSHeap leaks (`--leak`). |
| `mimir perf list [--config <path>] [--json]` | List saved SQLite performance baselines (`name`, `mode`, `records`, `created_at`, `node_version`, `git_sha`). |
| `mimir perf delete <name> [--config <path>] [--json]` | Delete a saved SQLite performance baseline. |

- **Storage:** `<workspace.cache_dir>/perf/perf.v1.sqlite` (default `.mimir/cache/perf/perf.v1.sqlite`, `PRAGMA user_version = 1`, confined to `project_root`). Baseline names must match `[A-Za-z0-9._-]{1,64}` (no `.` or `..`).
- **Statistical Comparison (`--save <name>`, `--compare <name>`):** Stores raw sample arrays (`samples_blob`) and compares current vs. baseline via tie-corrected two-sided **Mann-Whitney U** (`p < 0.05` AND `|delta_pct| >= --threshold`, default `5.0%`; requires `>= 5` samples in both runs, else `INSUFFICIENT_DATA`). Verdicts: `FASTER`, `SLOWER`, `NOISE`, `INSUFFICIENT_DATA`. Regressions emit `X19206` (warning by default; exit `1` with `--fail-on-regression`).

## 2. Node / Library Profiling: `mimir perf [run]`

Requires Node.js >= 22 (zero-dep native TypeScript stripping, asset import stubbing, isolated `"MMPF"` FD 3/4 binary IPC, and `node:inspector`).

- **Mode A (Ad-hoc export):** `mimir perf run src/parser.ts#parse --args '[ "hello" ]'` — profiles any exported sync/async function or descriptor (`{ setup?, run, teardown?, args?, warmupMs?, iterations? }`).
- **Mode B (Suite files / directories):** `mimir perf run [files/dirs...]` (or omit targets to discover workspace `*.bench.{ts,js,mts,mjs}` and `*.perf.{ts,js,mts,mjs}`) — runs all non-`_`-prefixed exported functions or `{ setup?, run, teardown? }` descriptors (filterable via `--filter`).

```ts
// math.bench.ts — Mode B: zero imports; exported functions or { setup, run, teardown } descriptors
export function benchSum() { return Array.from({ length: 1000 }, (_, i) => i).reduce((a, b) => a + b, 0); }
export const benchJoin = {
  setup: () => Array.from({ length: 500 }, (_, i) => `item-${i}`),
  run: (xs: string[]) => xs.join(","),
};
```

### 3-Phase Methodology (Zero Observer Effect)
1. **Phase A — Pure Timing:** Runs with **zero** `inspector.Session` connected. Performs warmup (`--warmup-ms`, def `250ms`), adaptive batch calibration (`>= 2ms/batch`), and `30..200` samples within `--time-ms` (def `500ms`; or exact `--iterations`). Computes `min`, `p50`, `p95`, `p99`, `mean`, `iqr`, `cv_pct`, `ops_per_sec` in Odin (`cv_pct > 15%` emits `W[X19204]`).
2. **Phase B — V8 CPU & Sampling Heap Profiling (skip with `--no-profile`):** Connects `node:inspector` (`Profiler` at `100us` for `--cpu-ms`, def `500ms`; `HeapProfiler.startSampling` at `16 KiB` incl. GC-collected objects for `--alloc-ms`, def `300ms`). Reports top-N (`--top`, def `5`) CPU hotspots (`self_pct`/`total_pct`, `GC%`) and allocation hotspots (`bytes/op`, `MB/s`) with native sourcemap remapping.
3. **Phase C — Multi-Cycle GC Leak OLS (skip with `--no-leak`):** Runs 2 unrecorded warmup cycles + `--leak-cycles` (def `8`) measured cycles (~50ms/cycle) with double `globalThis.gc()` per cycle. Fits OLS regression in Odin on `heapUsed` and `external + arrayBuffers`: flags `X19205` (`LEAK_SUSPECT`) when `slope > 0 && R² >= 0.75 && t >= 2.5 && total_delta >= 64 KiB && (bytes/op >= 16 || slope >= 16 KiB/cyc)`.

### `mimir perf run` Flags
| Flag | Values / Default | Meaning |
|---|---|---|
| `--filter <substr>` | string | Filter Mode B exports by substring. |
| `--args <json>` | JSON | JSON argument(s) passed to target (array spreads as positional args). |
| `--clone-args` | bool | Deep-clone `--args` per invocation via `structuredClone`. |
| `--iterations <N>` | `1..100000` (def adaptive) | Exact number of timing samples (default: adaptive `30..200` within `--time-ms`). |
| `--warmup-ms <N>` | `0..60000` (def `250`) | Warmup duration in ms. |
| `--time-ms <N>` | `1..300000` (def `500`) | Timing phase budget in ms. |
| `--cpu-ms <N>` | `1..300000` (def `500`) | V8 CPU profiler duration in ms. |
| `--alloc-ms <N>` | `1..300000` (def `300`) | V8 sampling heap profiler duration in ms. |
| `--top <N>` | `1..50` (def `5`) | Top-N CPU and allocation hotspots reported. |
| `--no-profile` | bool | Skip Phase B (V8 CPU & heap allocation sampling). |
| `--no-leak` | bool | Skip Phase C (multi-cycle GC leak OLS). |
| `--leak-cycles <N>` | `3..100` (def `8`) | Measured leak cycles after 2 warmups. |
| `--no-stub-assets` | bool | Disable automatic stubbing of static asset imports (`.css`, `.svg`, etc.). |
| `--timeout-ms <N>` | `500..600000` (def `60000`) | Per-target Node worker timeout in ms. |
| `--save <name>` | `[A-Za-z0-9._-]{1,64}` | Save baseline to `<cache_dir>/perf/perf.v1.sqlite`. |
| `--compare <name>` | baseline name | Compare against saved baseline via Mann-Whitney U. |
| `--threshold <pct>` | `0..1000` (def `5.0`) | Minimum `\|delta_pct\|` for `FASTER` / `SLOWER` verdict. |
| `--fail-on-regression` | bool | Exit `1` if any target regresses (`X19206`). |
| `--fail-on-leak` | bool | Exit `1` if any target is a leak suspect (`X19205`). |
| `--node <path>` | path | Explicit Node.js >= 22 binary path. |
| `--config <path>` | path | Explicit `mimir.toml` path. |
| `--json` | bool | Emit strict RFC 8259 JSONL on `stdout`. |

## 3. Browser E2E Profiling: `mimir perf e2e`

Runs native Chrome-CDP performance passes against a `.e2e.toml` scenario or a direct `--url <url>` (reuses `[test.e2e]` `start_command`, `browser`, `chrome_args`, `viewport`, `no_sandbox`, and timeouts when present).

### 3-Pass Browser Methodology
1. **Pass 1 — Web Vitals & Render Metrics (`--runs <N>`, def `1`; `>= 5` enables MWU `--compare`):** Captures `TTFB`, `DCL`, `Load`, `FCP`, `LCP`, session-window `CLS`, `longtask` count/max, `TBT`, and CDP `Performance.getMetrics` deltas (`LayoutCount`/`LayoutDuration`, `RecalcStyleCount`/`RecalcStyleDuration`, `ScriptDuration`, `TaskDuration`, `JSHeapUsedSize`, `Nodes`, `JSEventListeners`). Flags `LAYOUT_THRASHING_SUSPECT` when `LayoutCount >= 20 && LayoutDuration >= 16ms`. Emits advisory `W[X19210]` (`dev_server_caveat`) if Vite/Astro/webpack dev-server markers are detected.
2. **Pass 2 — Browser JS CPU Hotspots (`--cpu`):** Runs a separate clean session with CDP `Profiler` (`100us` interval) and reports top-N JS CPU hotspots + `GC%`.
3. **Pass 3 — DOM, EventListener & JSHeap Leak Loop (`--leak`):** Executes 2 warmup cycles + `--leak-cycles` (def `8`) measured cycles with double `HeapProfiler.collectGarbage` per cycle (`--leak-mode auto|full` or `--leak-from-step <N>`). Fits OLS regression over `JSHeapUsedSize` (`R² >= 0.75, t >= 2.5, slope >= 16 KiB/cyc, delta >= 64 KiB`), `Nodes` (`R² >= 0.80, t >= 2.5, slope >= 1/cyc, delta >= 5`), and `JSEventListeners` (`R² >= 0.80, t >= 2.5, slope >= 1/cyc, delta >= 3`) -> `X19205`.

### `mimir perf e2e` Flags
| Flag | Values / Default | Meaning |
|---|---|---|
| `[scenario.e2e.toml]` | path | Optional declarative E2E scenario file (omit with `--url` for quick page audit). |
| `--url <url>` | URL | Target URL (quick page audit or `base_url` override). |
| `--runs <N>` | `1..50` (def `1`) | Number of clean Pass 1 runs (`>= 5` enables Mann-Whitney U `--compare`). |
| `--cpu` | bool | Enable Pass 2 browser JS CPU hotspot profiling. |
| `--leak` | bool | Enable Pass 3 DOM, EventListener & JS heap leak loop. |
| `--leak-cycles <N>` | `3..50` (def `8`) | Measured leak cycles after 2 warmups (implies `--leak`). |
| `--leak-mode <m>` | `auto\|full` (def `auto`) | Leak loop setup boundary (`auto` skips initial setup/navigation; `full` repeats all steps). |
| `--leak-from-step <N>` | `>= 1` | Start repeated leak loop at 1-based step `N` (implies `--leak`). |
| `--top <N>` | `1..50` (def `5`) | Top-N CPU hotspots reported. |
| `--browser <path>` / `--chrome-arg <flag>` / `--viewport <v>` / `--headed\|--headless` / `--no-sandbox <m>` / `--timeout-ms <N>` | same as `mimir test e2e` | Browser launch & execution overrides (see [browser.md](./browser.md)). |
| `--save <name>` / `--compare <name>` / `--threshold <pct>` / `--fail-on-regression` / `--fail-on-leak` | same as `perf run` | SQLite baseline save, Mann-Whitney U comparison, and opt-in CI gates. |
| `--config <path>` / `--json` | path / bool | Explicit `mimir.toml` path / strict RFC 8259 JSONL output. |

## 4. Diagnostic Codes (`X19200..=X19249`), JSONL & Exit Codes

| Code | Slug | Default Severity | Meaning |
|---|---|---|---|
| `X19200` | `target_not_found` | `error` | Benchmark file, export, or `.e2e.toml` scenario not found. |
| `X19201` | `invalid_target` | `error` | Invalid target specifier or missing `--url`/scenario for `perf e2e`. |
| `X19202` | `node_unsupported` | `error` | Node.js < 22 or binary not found. |
| `X19203` | `worker_error` | `error` | Target threw, timed out, or Node worker IPC failed. |
| `X19204` | `noisy_result` | `warning` | Timing sample coefficient of variation `cv_pct > 15%`. |
| `X19205` | `leak_suspect` | `warning` (`error` with `--fail-on-leak`) | Positive linear growth (`OLS`) in Node heap/external or browser heap/DOM nodes/event listeners. |
| `X19206` | `regression` | `warning` (`error` with `--fail-on-regression`) | Statistically significant `SLOWER` verdict (`p < 0.05`, `delta_pct >= threshold`). |
| `X19207` | `baseline_not_found` | `error` | Requested `--compare` or `perf delete` baseline name does not exist. |
| `X19208` | `store_error` | `error` | Invalid baseline name, cache path escape, schema mismatch, or SQLite I/O error. |
| `X19209` | `browser_error` | `error` | Chrome/Chromium not found, dev server failed, or browser flow/CDP error. |
| `X19210` | `dev_server_caveat` | `warning` | Advisory notice that Vite/Astro/webpack dev server overhead was detected during `perf e2e`. |

- **JSONL record types (`--json`):** `perf_bench`, `perf_e2e`, `perf_compare`, `perf_saved`, `perf_baseline`, `perf_deleted`, `perf_diag`, `perf_error`.
- **Exit codes:** `0` success (warnings like `X19204`/`X19205`/`X19206`/`X19210` exit `0` unless `--fail-on-leak` or `--fail-on-regression` is set); `1` target failure, gated leak/regression, or invalid `mimir.toml`; `2` CLI usage error, missing baseline (`X19207`), missing scenario (`X19200`), or missing browser/dev server (`X19209`); `3` SQLite/filesystem I/O error or OOM.

## 5. Minimal Recipes

```bash
mimir perf run src/parse.ts#parse --args '["input"]' --save base     # Ad-hoc profile + save baseline
mimir perf run benches/ --compare base --fail-on-regression --json   # Suite compare with CI gate
mimir perf e2e tests/e2e/app.e2e.toml --runs 5 --cpu --leak --json   # Full Web Vitals + CPU + DOM leak
mimir perf e2e --url http://127.0.0.1:4173 --save prod-before        # Quick page audit against preview build
mimir perf list && mimir perf delete prod-before                     # Inspect / remove SQLite baselines
```
