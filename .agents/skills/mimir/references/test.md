# Mimir Testing Platform Reference (`mimir test`)

Unified, AI-agent-first testing engine: unit test execution (Vitest / `node --test` / custom), git + `mimir map` `--changed` blast-radius scoping, informative dual-path `--coverage` with uncovered-export joins, native Chrome-CDP E2E (`mimir test e2e`), UI chaos testing (`mimir test e2e --chaos` & `mimir test chaos`), AST mutation testing (`mimir test mutate`), and coverage-guided property/fuzz testing (`mimir test fuzz`).

## 1. Core Contracts

- **Default scope = all tests:** `mimir test` runs the full unit test suite unless explicit `[paths...]` or `--changed` is provided.
- **Informative-only coverage & mutation score by default:** `--coverage` ALWAYS reports metrics + uncovered lines/functions/exports and NEVER fails a passing test run due to coverage percentage (`--coverage.thresholds.*=0` / `thresholds.100=false`, `--coverage.reportOnFailure=true`). Likewise, `mimir test mutate` exits `0` on surviving mutants by default unless `--min-score <0..100>` is explicitly requested.
- **Zero-shell PGID isolation:** Every test/mutate/fuzz subprocess runs in its own process group (`PGID == child PID`) with file-redirected stdio or bounded pipe framing and `SIGTERM` -> grace -> `SIGKILL` teardown of `-PGID` on timeout (zero orphan/zombie grandchildren).
- **Config optionality:** Uses `mimir.toml` (`[test]`, `[test.mutate]`, `[test.fuzz]`, `[test.e2e]`) when present (strictly validated; invalid `mimir.toml` exits `1`); falls back to canonical defaults if absent and `--config` was not passed.
- **Target path fidelity:** Positional paths passed to Vitest are normalized relative paths (NEVER regex-escaped; SvelteKit `[slug]`, `(group)`, `$` routes work verbatim; `-`-leading paths are prefixed `./`).

## 2. Subcommands & Exact Flags

### Unit Tests: `mimir test [paths...] [flags]`
| Flag | Values / Default | Meaning |
|---|---|---|
| `[paths...]` | files / dirs | Optional test targets (cannot combine with `--changed`; use `--` before `-`-prefixed paths). |
| `--changed` | bool | Collect git-changed files (`escalate_on_test_configs = true`, `skip_workspace_include = true`) + `mimir map` reverse-dependent blast radius, filtered by `[test].test_patterns` (or `[map].test_patterns`). Escalates to full suite on config/manifest/lockfile/`.env*`/setup-file edits, deletions/renames, or unavailable map cache (`escalated=true`, preserving `changed=N`). Exits `0` with `test: pass (0 affected test files)` when 0 tests are affected. |
| `--base <ref>` | git ref | Include committed changes in `<ref>...HEAD` (requires `--changed`; must not start with `-`). |
| `--coverage` | bool | Emit informative coverage report immediately after test summary (never alters exit code). |
| `--coverage-provider <p>` | `mimir-v8\|auto\|v8\|istanbul` | Coverage engine override (default `mimir-v8` for both omitted and `auto`: Mimir's zero-dep native Odin AST-aware V8 engine; `v8`/`istanbul` opt into `@vitest/coverage-v8` / `@vitest/coverage-istanbul`, warning `X9405` and falling back to `mimir-v8` if uninstalled). |
| `--filter`, `-t <pat>` | string | Forward test name filter (`-t` for Vitest, `--test-name-pattern` for `node --test`). |
| `--bail` | bool | Stop on first failure (`--bail=1` for Vitest). |
| `--timeout-ms <N>` | `1..3600000` (def `30000`) | Hard wall-clock timeout per test run. |
| `--runner <r>` | `auto\|vitest\|node\|custom` | Runner selection (`auto` walks upward for `node_modules/.bin/vitest`, then `pnpm exec`/`yarn`/`npm exec --no`/`bunx --no-install`). |
| `--config <path>` | file path | Explicit `mimir.toml` path. |
| `--json` | bool | Emit strict RFC 8259 minified JSONL on `stdout`. |
| `-h`, `--help` | bool | Print usage and exit `0`. |

### Dual-Path `--coverage` Contract
1. **Default Path (`mimir-v8`, zero-dep native Odin AST-aware engine):** Used automatically when `--coverage-provider` / `[test].coverage_provider` is omitted, `mimir-v8`, or `auto`. Generates ephemeral `<cache>/test/run-*/vitest.cov.mjs` + `setup-cov.mjs` capturing V8 `Profiler.takePreciseCoverage` + `Debugger.getScriptSource` post-transform source maps, then remaps UTF-16 offsets back to original JS/TS/JSX/TSX/Svelte/Astro lines, branches, and functions natively in Odin.
2. **Opt-In Vitest Plugin Path (`v8` / `istanbul`):** Selected explicitly via `--coverage-provider v8|istanbul` (or `[test].coverage_provider = "v8"|"istanbul"`). Runs Vitest with `--coverage.enabled=true --coverage.reporter=json --coverage.clean=true --coverage.reportOnFailure=true --coverage.thresholds.100=false --coverage.thresholds.*=0` and parses `coverage-final.json` (warns `X9405` and falls back to `mimir-v8` when the plugin is not installed).
3. **Read-only Map Export Join:** Both paths open `<cache_dir>/map/index.v1.sqlite` strictly read-only (silently degrading if absent/stale) to attach `uncovered_export` entries (`qualname@L<line>`) for 0-hit exported value symbols and class methods.
4. **Output sorting:** Files sorted lowest `line_pct` first; files at 100% across lines, branches, and functions are folded into `(+N files at 100%)` in compact mode.

### AST Mutation Testing: `mimir test mutate [paths...] [flags]`
Native 17-family StrykerJS v8+ & beyond AST mutant schemata (JS/TS/JSX/TSX/Svelte/Astro, zero disk pollution via Vite `enforce: 'pre'` hook), `Overlay_FS` TypeScript type-check pre-filter, dry-run per-test coverage pruning, SQLite incremental cache, and warm multi-worker PGID Vitest pool with adaptive timeouts.

**17 Canonical Mutator Families (default `all`):**
- `arithmetic` (`+`↔`-`, `*`↔`/`, `%`→`*`, `**`→`*`), `equality` (`===`↔`!==`, `==`↔`!=`, `<`/`>`/`<=`/`>=`), `logical` (`&&`↔`||`, `??`→`&&`), `conditional` (`if`/ternary/loop tests, `switch` case bodies, standalone `&&`/`||` conditions), `boolean` (`true`↔`false`), `block` (non-empty `{ ... }`→`{}`), `string` (`"..."`↔`""`, untagged template literals `` `...` ``↔`` `` ``, guarding tagged templates/imports/`typeof`/directives), `array` (`[a,b]`→`[]`, `[]`→`["__mimir_mut__"]`, `new Array(...)`↔`new Array()`/`new Array("__mimir_mut__")`), `object` (`{...}`→`{}`), `optional_chain` (remove `?.` per link), `method_expr` (10 inverse pairs incl. `toLocaleUpperCase`↔`toLocaleLowerCase`, 14 receiver-passthroughs `filter`/`slice`/`sort`/`toSorted`/`reverse`/`toReversed`/`trim*`/`substring`/`substr`/`flat`, plus `charAt`→`""`), `assignment` (`+=`↔`-=`, `*=`↔`/=`, `%=`→`*=`, `**=`→`*=`, `&=`↔`|=`, `<<=`↔`>>=`, `>>>=`→`>>=`, `^=`→`&=`, `&&=`↔`||=`, `??=`→`=`), `update` (`++`↔`--`), `regex` (native `mimir:regex` AST: `\d`/`\w`/`\s`/`\b` flips, `^`/`$` strip, quantifier removal & `{n,m}` narrowing, greedy↔lazy, `[...]`↔`[^...]`, lookaround flip, `i`/`m`/`s` flag strip; capped at 16/literal), `arrow` (concise `(x) => expr`→`undefined`), `unary` (`+x`→`-x`, `-x`→`+x`, `~x`→`x`, `!x`→`x`), `bitwise` (`&`↔`|`, `<<`↔`>>`, `>>>`→`>>`, `^`→`&`).
- Case-insensitive with aliases (`optional-chain`, `method-expr`, `arrow-function`/`arrow_function`, `unary-operator`/`unary_operator`, `bitwise-operator`/`bitwise_operator`) and `!` exclusion prefix.

| Flag | Values / Default | Meaning |
|---|---|---|
| `[paths...]` | files / dirs | Optional source targets (cannot combine with `--changed`; use `--` before `-`-prefixed paths). |
| `--changed` | bool | Scope mutation targets to git-changed workspace source files (exits `0` with 0 mutants when no mutable files changed). |
| `--base <ref>` | git ref | Include committed changes in `<ref>...HEAD` (requires `--changed`; must not start with `-`). |
| `--budget <N>` | `0..100000` (def `0`) | Maximum mutants to execute (`0` = unlimited). |
| `--mutators <csv>` | CSV / repeatable (def `all`) | Mutator families: `all`, `arithmetic`, `equality`, `logical`, `conditional`, `boolean`, `block`, `string`, `array`, `object`, `optional_chain`, `method_expr`, `assignment`, `update`, `regex`, `arrow`, `unary`, `bitwise` (aliases + prefix `!` to exclude). |
| `--workers <N>` | `0..64` (def `0` = auto) | Parallel warm Vitest worker processes. |
| `--timeout-ms <N>` | `500..600000` (def `5000`) | Base per-mutant timeout in ms. |
| `--timeout-factor <N>` | `1..20` (def `3`) | Adaptive timeout multiplier applied to covering test duration. |
| `--include <glob>` | glob (repeatable) | Override `[test.mutate].include` source globs (def `["src/**"]`). |
| `--exclude <glob>` | glob (repeatable) | Override `[test.mutate].exclude` globs. |
| `--type-check` / `--no-type-check` | bool (def `true`) | Enable/disable TypeScript `Overlay_FS` mutant pre-filter. |
| `--cache` / `--no-cache` | bool (def `true`) | Enable/disable SQLite incremental mutation cache. |
| `--dry-run` | bool | Discover mutants and run dry-run coverage only without executing mutations (cannot combine with `--min-score`). |
| `--min-score <0..100>` | float (def disabled) | Opt-in CI gate: exit `1` if Stryker mutation score falls below `<pct>` (cannot combine with `--dry-run`). |
| `--config <path>` | file path | Explicit `mimir.toml` path. |
| `--json` | bool | Emit strict RFC 8259 JSONL (`mutate_mutant`, `mutate_diagnostic`, `mutate_summary`). |
| `-h`, `--help` | bool | Print usage and exit `0`. |

### Coverage-Guided Fuzzing: `mimir test fuzz [targets...] [flags]`
Two target modes: **Mode A** (`file#exportName` — auto-lowers TS/JSDoc parameter schemas via `packages/check`) and **Mode B** (`*.fuzz.*` / `*.prop.*` property files). Uses V8 coverage-guided Entropic corpus, deterministic shrinking, and built-in oracles (uncaught throw, async rejection, OS-level hang/ReDoS watchdog, prototype pollution).

| Flag | Values / Default | Meaning |
|---|---|---|
| `[targets...]` | `file#export` \| file \| dir | Targets to fuzz; omit to auto-discover `[test.fuzz].patterns` (`["**/*.fuzz.*", "**/*.prop.*"]`). |
| `--time`, `--time-ms <d>` | `100..3600000`ms (def `5000`) | Time budget per target; accepts raw ms or `ms`/`s`/`m` suffixes (e.g. `500ms`, `5s`, `2m`). Defaults to time-boxed unlimited (`--runs 0`) when `--runs` is omitted. |
| `--runs <N>` | `0..10000000` (def `5000`) | Max executions per target (`0` = unlimited within `--time`; defaults to `0` when `--time`/`--time-ms` is passed without `--runs`). |
| `--seed <u64>` | decimal or `0x` hex | Deterministic PRNG seed. |
| `--timeout-ms <N>` | `50..60000` (def `250`) | Per-execution hang/ReDoS watchdog timeout in ms. |
| `--allow-throws <csv>` | policy (def `custom`) | Expected throw policy: `none`, `custom` (`Error` subclasses excluding JS built-ins), `error` (any `Error` instance), `all`, or comma-separated error class names. |
| `--loader <mode>` | `auto\|native\|tsx\|esbuild` | Module loader policy (`auto`/`native` use built-in Node ESM/TS strip-types worker). |
| `--stub-assets` / `--no-stub-assets` | bool (def `false`) | Stub static asset imports (`.css`, `.svg`, `.png`, etc.) in worker. |
| `--repro <crash-file>` | JSON path | Deterministically replay a single persisted crash artifact (exits `0` if fixed, `1` if still failing, `2` if missing, `3` on I/O error). |
| `--regression` | bool | Replay all persisted crash files under `.mimir/cache/fuzz/crashes/` (both Mode A & Mode B; exits `0` with 0 targets when no saved crashes exist). |
| `--no-shrink` | bool | Report raw counterexample without delta shrinking. |
| `--workers <N>` | `0..64` | Worker concurrency hint. |
| `--tsconfig <path>` | file path | Explicit `tsconfig.json` for TS schema lowering (overrides `[check].tsconfig`). |
| `--config <path>` | file path | Explicit `mimir.toml` path. |
| `--json` | bool | Emit strict RFC 8259 JSONL (`fuzz_summary`, `fuzz_target`, `fuzz_finding`, plus `mimir:diag`). |
| `-h`, `--help` | bool | Print usage and exit `0`. |

```ts
// roundtrip.prop.ts — Mode B: zero library imports; exported fuzz*/prop* functions auto-lower TS types
export function fuzzRoundtrip(s: string, n: number) {
  if (JSON.parse(JSON.stringify(s)) !== s || (Number.isFinite(n) && n - n !== 0)) throw new Error("invariant");
}
export const propBounded = { params: [{ kind: "int", min: 0, max: 100 }, { kind: "string", maxLen: 32 }],
  run(n: number, s: string) { if (n < 0 || n > 100 || s.length > 32) throw new Error("out of bounds"); } };
```

### Declarative E2E & UI Chaos Testing (`mimir test e2e --chaos`, `mimir test chaos`)
See [browser.md](./browser.md) for base `mimir test e2e` and `mimir browser` flags (`inspect`, `audit`, dynamic dev-server ports), 39 step kinds, 20 `expect` assertions, `.e2e.toml` scenarios, and locator grammar.

Two UI chaos stages run on the native Chrome-CDP engine with deterministic SplitMix64 seeding, ddmin trace shrinking, and automatic standard `.e2e.toml` repro export under `<cache_dir>/e2e/chaos-repros/<name>-<seed>.e2e.toml`:

- **Stufe A — Scenario Chaos (`mimir test e2e --chaos [profiles] [files/dirs...]`):** Replays existing `.e2e.toml` scenarios while injecting fault profiles: `double-click`, `network-race`, `network-503`, `interrupt`, `input-edge` (or `all` / `default`; built-in default = `double-click,network-race,interrupt,input-edge`).
  - Flags: `--chaos [profiles]` / `--chaos=<csv>`, `--seed <u64|0x...>`, `--replay <seed|file>`, `--no-shrink` (plus all standard `mimir test e2e` flags).
- **Stufe B — Autonomous Explorer Chaos (`mimir test chaos [url] [flags]`):** Coverage-guided autonomous UI explorer that discovers interactive controls and injects chaos faults without pre-written scenarios.

| `mimir test chaos` Flag | Values / Default | Meaning |
|---|---|---|
| `[url]` | URL | Target URL (defaults to `[test.e2e].url` / managed `start_command` when omitted). |
| `--seed <u64\|0x...>` | decimal or `0x` hex | Deterministic PRNG seed (default: random, always printed). |
| `--steps <N>` | `1..500` (def `40`) | Maximum exploration steps. |
| `--time <dur>` | `ms\|s\|m` (def `30s`) | Exploration wall-clock budget (e.g. `30s`, `1m`, `5000ms`). |
| `--profile <csv>` | CSV (alias `--profiles`) | Profiles: `double-click`, `network-race`, `network-503`, `interrupt`, `input-edge`, `all`, `default`. |
| `--ignore-selector <sel>` | CSS selector (repeatable) | Skip matching elements during exploration. |
| `--replay <seed\|file>` | seed or `.e2e.toml` path | Deterministically replay a saved chaos repro from `<cache_dir>/e2e/chaos-repros/` or explicit path. |
| `--no-shrink` | bool | Report raw failing trace without ddmin shrinking. |
| `--viewport <v>` / `--browser <p>` / `--chrome-arg <f>` / `--headed\|--headless` / `--no-sandbox <m>` / `--config <p>` / `--json` | same as `mimir test e2e` | Browser & output options (JSONL emits `chaos_finding`, `chaos_error`, `chaos_summary`). |

- **UI Chaos Oracles (`X9480..=X9488`):**
  - `X9480` uncaught JS exception or `console.error`
  - `X9481` unexpected HTTP 5xx response (excludes chaos-injected 503s)
  - `X9482` XSS canary triggered (`window.__mimirXss === true`)
  - `X9483` duplicate mutating `POST`/`PUT`/`PATCH` (same method/URL/body hash within window, distinct `request_id`; policy `error|warn|off`)
  - `X9484` white-screen collapse (differential: baseline had content + persists after 300ms settle)
  - `X9485` stuck scroll-lock / inert `body` without visible modal/overlay (differential + 250ms settle)
  - `X9486` differential horizontal overflow (`x`-axis)
  - `X9487` scenario `expect` assertion race failure
  - `X9488` chaos repro not found or invalid `.e2e.toml`
- **`[test.e2e.chaos]` config block** (included explicitly with defaults in `templates/mimir.toml`, optional in validator): `profiles`, `steps`, `hold_ms`, `duplicate_post`, `duplicate_post_window_ms`, `ignore_selectors`, `ignore_duplicate_post_urls` (see [config.md](./config.md)).

## 3. Output Formats

### Compact (`stdout`)
```text
scope: changed changed=1 impacted=2
FAIL src/math.test.ts:14:5 math > adds numbers
  msg: expected 3 to be 4
  expected: 4 | got: 3
  at src/math.test.ts:14:5
test: fail passed=1 failed=1 skipped=0 total=2 suites=0/1 duration=184ms
coverage (mimir-v8): lines=18/20 (90.0%) branches=4/6 (66.7%) funcs=3/4 (75.0%) files=2
src/math.ts  L:80.0% (8/10)  B:50.0% (2/4)  F:66.7% (2/3)
  uncovered: L22-23
  uncovered_fn: divide@L21
  uncovered_export: divide@L21
(+1 file at 100%)
```

### JSONL (`--json` on `stdout`)
- **Unit test:** `test_failure`, `test_diagnostic`, `test_summary` (`status`, `runner`, `exit_code`, `timed_out`, `duration_ms`, `passed`, `failed`, `skipped`, `total`, `suites_*`, `report_valid`, optional `scope`).
- **Coverage (`--coverage`):** `coverage_file` (lowest `line_pct` first: `file`, `lines`, `branches`, `functions`, `uncovered_lines`, `uncovered_functions`, `uncovered_exports`), `coverage_summary` (`provider`, `files_total`, `files_at_100`, `map_joined`, `lines`, `branches`, `functions`).
- **Mutation (`test mutate`):** `mutate_mutant` (`id`, `hash`, `file`, `line`, `col`, `end_line`, `end_col`, `mutator`, `status`, `original`, `replacement`, `killing_test`, `duration_ms`, `tests`, `static_hit`, `from_cache`), `mutate_diagnostic`, `mutate_summary` (`ok`, `score`, `total`, `killed`, `timeout`, `survived`, `no_coverage`, `compile_error`, `runtime_error`, `ignored`, `pending`, `cache_hits`, `files`, `budget_truncated`, `dry_run_ms`, `duration_ms`).
- **Fuzz (`test fuzz`):** `fuzz_summary` (`passed`, `seed`, `runs`, `edges`, `elapsed_ms`, `findings`), `fuzz_target`, `fuzz_finding` (`code`, `oracle`, `target`, `file`, `export`, `line`, `col`, `seed`, `args`, `error_name`, `error_message`, `stack`, `polluted_target`, `polluted_key`, `shrink_steps`, `crash_file`), plus `mimir:diag` records with exact export `at`/`loc` spans on findings and engine/target errors.
- **UI Chaos (`test e2e --chaos` / `test chaos`):** `chaos_finding` (`code`, `severity`, `profile`, `scenario`, `seed`, `step_index`, `url`, `detail`, `repro_path`, `shrunk_steps`, `original_steps`), `chaos_error`, `chaos_summary` (`mode`, `target`, `seed`, `passed`, `profiles_run`, `steps_executed`, `states_discovered`, `findings_count`, `warnings_count`, `duration_ms`).

## 4. Exit Codes & Diagnostic Code Partitions

### Exit Codes
| Code | `mimir test` | `mimir test mutate` | `mimir test fuzz` | `mimir test chaos` |
|---|---|---|---|---|
| `0` | All tests passed (or `--changed` found 0 affected tests). Coverage never causes non-zero exit. | Mutation run succeeded, or `--changed` found 0 mutable changes (surviving mutants are informative; exit `0` unless `--min-score` fails). | Zero crashes/hangs/pollution/errors (or all replayed crashes fixed / 0 saved crashes under `--repro`/`--regression`). | Zero chaos oracle failures (or replayed repro passed after fix). |
| `1` | Test failure, timeout, runner/report error, or invalid `mimir.toml`. | Baseline test suite failed (`X9420`), schemata/worker error (`X9423`/`X9424`), score below `--min-score`, or invalid `mimir.toml`. | Crash, hang/ReDoS, prototype pollution, worker crash, failing/corrupt `--repro`/`--regression`, or invalid `mimir.toml`. | One or more chaos oracle failures (`X9480..X9487`), dev-server/runtime failure, or invalid `mimir.toml`. |
| `2` | Usage/flag error, missing `--config`/path, or runner not found (`X9401`). | Usage/flag error (including `--min-score` with `--dry-run`), no targets (`X9421`), runner unavailable (`X9422`), invalid options (`X9425`). | Usage/flag error (including invalid `--allow-throws`), target or `--repro` file not found (`X19100`), unsupported signature (`X19101`), unsupported Node/loader (`X19102`), invalid target (`X19108`). | Usage/flag error, invalid profile/seed/steps, missing `--replay` repro (`X9488`), missing URL/config, or Chrome not found (`X9451`). |
| `3` | Filesystem/sandbox I/O error or OOM. | Cache/filesystem I/O error (`X9426`) or OOM. | Filesystem I/O (including unreadable `--repro` path) or OOM error (`X19109`). | Filesystem/artifact I/O error or OOM. |

### Diagnostic Partitions (`X9400..X9499` & `X19100..X19199`)
| Code Range | Domain | Exact Codes |
|---|---|---|
| `X9400..X9419` | `test_core` / `test_coverage` | `X9401` runner not found; `X9402` runner spawn/execution failure or missing report; `X9403` wall-clock timeout (PGID killed); `X9404` malformed JSON report; `X9405` non-fatal coverage warning/fallback. |
| `X9420..X9449` | `test_mutate` | `X9420` baseline dry-run failed; `X9421` no mutable targets matched; `X9422` runner unavailable; `X9423` schemata parse/write error; `X9424` worker/sandbox error; `X9425` invalid mutate options/mutator; `X9426` cache error. |
| `X9450..X9499` | `browser` / `e2e` / `chaos` | `X9450..X9479` native Chrome-CDP launch, locator, actionability, DSL, expect, console, network errors (see [browser.md](./browser.md)); `X9480..X9488` UI chaos oracles & repro lookup. |
| `X19100..X19199` | `test_fuzz` | `X19100` target not found; `X19101` unsupported signature/export; `X19102` unsupported Node version or external loader; `X19103` worker error; `X19104` crash found; `X19105` hang/ReDoS timeout found; `X19106` prototype pollution found; `X19107` repro failed/corrupt crash file; `X19108` invalid target specifier; `X19109` I/O or OOM error. |

## 5. Minimal Recipes & Config Example

```bash
mimir test                                      # Run full unit suite
mimir test --changed --base main                # Run only tests impacted by main...HEAD + working tree
mimir test --coverage --json                    # Run tests + informative coverage + uncovered exports (JSONL)
mimir test mutate src/math.ts --budget 50       # AST mutation testing on src/math.ts (informative exit 0)
mimir test mutate --changed --min-score 80      # Mutation testing on changed files with CI 80% score gate
mimir test fuzz src/parse.ts#parse --time 5s    # Fuzz exported function for 5 seconds
mimir test fuzz --repro .mimir/cache/fuzz/crashes/<key>/crash-*.json  # Replay single crash artifact
mimir test fuzz --regression                    # Replay all saved crash files
mimir test e2e --chaos tests/e2e/checkout.e2e.toml --seed 0x1234  # Stufe A scenario chaos
mimir test chaos http://127.0.0.1:5173 --steps 50 --time 30s      # Stufe B autonomous UI explorer
mimir test chaos --replay 0x1234                                  # Replay shrunk .e2e.toml chaos repro
```

```toml
[test]
runner = "auto"                         # auto|vitest|node|custom
test_patterns = ["**/*.test.*", "**/*.spec.*", "**/__tests__/**"]
timeout_ms = 30000
coverage_provider = "mimir-v8"          # mimir-v8|auto|v8|istanbul (default & auto use mimir-v8)
setup_files = ["tests/setup.ts"]

[test.mutate]
include = ["src/**"]
mutators = ["all"]
budget = 100
type_check = true
cache = true

[test.fuzz]
patterns = ["**/*.fuzz.*", "**/*.prop.*"]
default_time_ms = 5000
default_runs = 5000
timeout_ms = 250
allow_throws = "custom"
```
