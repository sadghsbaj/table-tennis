# Mimir Browser & E2E Reference (`mimir test e2e`, `mimir browser`)

Dependency-free native Odin Chrome-CDP engine (zero Playwright, zero Puppeteer, zero Node runtime required). Provides both declarative batch E2E scenarios (`mimir test e2e`) and a persistent interactive background Chrome daemon (`mimir browser`) for AI agents.

## 1. Browser Discovery & Security Contracts

- **Discovery priority:** `--browser <path>` -> `MIMIR_BROWSER` env -> `[test.e2e].browser` -> `PATH` (`chromium`, `chromium-browser`, `google-chrome`, `google-chrome-stable`) -> OS install paths (Linux `/usr/bin/*`, `/snap/bin/chromium`; macOS `/Applications/Google Chrome.app/...`). Missing binary fails fast with `E[X9451]` and exit `2`.
- **Sandbox policy (`--no-sandbox` / `[test.e2e].no_sandbox`):** `auto` (default: adds `--no-sandbox` only inside containers or as root), `always` (always pass `--no-sandbox`), `never` (keep Chrome sandbox enabled).
- **Extra Chrome flags (`[test.e2e].chrome_args` / `--chrome-arg <flag>`):** Appended directly to `exec` argv (zero shell interpolation; CLI flags append after config flags). Every entry must start with `-`; rejects Mimir-managed protocol/isolation flags (`--remote-debugging-port`, `--remote-debugging-pipe`, `--remote-debugging-address`, `--user-data-dir`, `--headless`). When GL/ANGLE/WebGL/GPU flags are present (e.g. `--use-gl=angle`, `--use-angle=swiftshader`, `--enable-unsafe-swiftshader`), Mimir omits its default `--disable-gpu` so software/hardware WebGL2 works cleanly.
- **Zero orphan Chrome processes & lean footprint:** Chrome runs in its own PGID with `PR_SET_PDEATHSIG(SIGKILL)` on Linux, isolated `--user-data-dir` (cleaned up on close), continuous stderr ring-buffer draining, and lean headless/testing flags (`--no-startup-window`, `--disable-background-networking`, `--disable-component-update`, `--disable-component-extensions-with-background-pages`, `--disable-popup-blocking`, `--disable-features=BackForwardCache,SpareRendererForSitePerProcess,Translate,...`) cutting launch RAM & process count dramatically while keeping full Web APIs, Shadow DOM, OOPIFs, Fetch, and DevTools intact.
- **Workspace & download confinement:** All screenshot, recording, upload, `mock` `body_file`, and downloaded files are confined inside `project_root` / `run_dir` (`X9465` on escape). Browser downloads are automatically routed via `Browser.setDownloadBehavior(allowAndName)` into `<run_dir>/downloads/` (or `<cache_dir>/browser/downloads/` for daemon sessions) and never touch host `~/Downloads`.
- **Daemon IPC security:** Per-session AF_UNIX socket (`0600` in `0700` dir, 103-byte `sun_path` hash fallback), exclusive `flock()`, OS peer UID verification (`SO_PEERCRED` / `getpeereid`), constant-time 128-bit random token auth in `<cache_dir>/browser/daemon-<session>.json` (`0600`), and idle auto-shutdown (`--idle-timeout`, default `900s`).
- **Artifacts:** E2E runs write into `<cache_dir>/e2e/runs/<run-id>/` (under `[workspace].cache_dir`, default `.mimir/cache`, with central `<cache_dir>/.gitignore` = `*\n`) and prune oldest runs to `[test.e2e].max_runs` (default `20`).

## 2. Declarative E2E Runner: `mimir test e2e`

```bash
mimir test e2e [files/dirs...] [flags]
```

- **Scenario resolution:** `--steps <json>` (inline JSON array or object) | explicit `[files/dirs...]` (`*.e2e.toml` only; `.e2e.json` files are rejected with `X9470`) | auto-discover `[test.e2e].dir` (default `tests/e2e`) matching `[test.e2e].pattern` (default `["**/*.e2e.toml"]`).
- **Dynamic Dev-Server Lifecycle:** If `[test.e2e].start_command` is set (and `--url` does not override to a different URL), supports three safe modes (always direct `execve`, no shell, `-PGID` teardown on exit):
  1. **Ephemeral `{port}` mode:** Include `"{port}"` in `start_command` (e.g. `["pnpm", "exec", "vite", "--host", "127.0.0.1", "--port", "{port}", "--strictPort"]`) or `url` -> Mimir reserves a free loopback port, expands `{port}`, injects `MIMIR_E2E_PORT=<port>`, and **never** reuses an existing server.
  2. **Stdout/Stderr Auto-Detect mode (`url = "auto"` or `ready_url_pattern`):** Captures combined stdout+stderr, strips ANSI codes, extracts the loopback URL (`http://127.0.0.1:<port>`, `localhost`, `[::1]`) printed by `--port 0` servers (e.g. Vite/Astro) with loopback-only SSRF validation, and probes readiness.
  3. **Static URL mode:** Defaults to `reuse_existing_server = false` (isolated fresh start). If a dev server (e.g. Vite) is already running on the configured port, `mimir test e2e` reports `X9477` with a concise `--url <running-url>` hint so you can target it directly (bypassing `start_command`) or switch `start_command` to `{port}`. When opting into `reuse_existing_server = true`, configure `ready_contains = "<app-marker>"` so Mimir fails closed if a foreign app occupies the port.
- **Isolation:** Shares one Chrome process across all scenarios in a run; each scenario runs in its own isolated `BrowserContext` (fresh cookies/storage).

### `mimir test e2e` Flags
| Flag | Values / Default | Meaning |
|---|---|---|
| `--url <url>` | URL | Override base URL (default `[test.e2e].url` = `http://127.0.0.1:5173`). |
| `--steps <json>` | JSON array/object | Run inline scenario without a file (cannot combine with positional paths). |
| `--browser <path>` | path | Explicit Chrome/Chromium binary. |
| `--chrome-arg <flag>` | flag (repeatable) | Extra Chrome CLI flag appended after `[test.e2e].chrome_args` (e.g. `--use-gl=angle`). |
| `--headed` / `--headless` | bool (def headless) | Visible window vs `--headless=new` (mutually exclusive). |
| `--viewport <v>` | `desktop\|laptop\|tablet\|mobile\|WxH` | Viewport preset (`1440x900`, `1280x800`, `768x1024`, `390x844`) or `WxH` (def `1280x720`). |
| `--video` | bool | Record screencast (MP4 via `ffmpeg` if available, else JPEG frames + `ffconcat`). |
| `--timeout-ms <N>` | `1..300000` | Default step/action/expect/navigation timeout override (CLI > scenario `timeout_ms` > config). |
| `--fail-on-console-error` | bool | Fail scenario on any `console.error` or uncaught `pageerror` (default `true` in config). |
| `--no-fail-on-console-error` | bool | Disable failing scenario on `console.error` or uncaught `pageerror` (overrides config/scenario). |
| `--fail-on-network-error` | bool | Fail scenario on failed or 4xx/5xx HTTP responses. |
| `--no-screenshot-on-failure` | bool | Disable automatic `failure-step-NN.png` artifact on failure. |
| `--no-sandbox <m>` | `auto\|always\|never` | Chrome sandbox policy. |
| `--chaos [profiles]` / `--seed` / `--replay` / `--no-shrink` | UI chaos | Run Stufe A scenario chaos fault injection (`double-click`, `network-race`, `network-503`, `interrupt`, `input-edge`, `all`), replay shrunk `.e2e.toml` repros, or explore autonomously via `mimir test chaos` (see [test.md](./test.md)). |
| `--config <path>` | file path | Explicit `mimir.toml` path. |
| `--json` | bool | Emit strict RFC 8259 JSONL (`step`, `summary`, and `e2e_summary` for multi-scenario runs). |

- **Browser performance & leak profiling:** Run `mimir perf e2e [scenario.e2e.toml] [--url <url>] [--runs <N>] [--cpu] [--leak]` on the same Chrome-CDP engine and `.e2e.toml` scenarios (see [perf.md](./perf.md)).

## 3. Interactive Browser Daemon: `mimir browser`

Maintains a live persistent tab/session (cookies, DOM, SPA state, `@eN` snapshot refs, mocks) across commands. With `--json`, all commands emit strict RFC 8259 JSONL on `stdout` — including structured error objects (`{"type":"browser_error","ok":false,"code":"...","error":"..."}`) on validation, daemon, or IPC failures. If Chrome exits unexpectedly while the daemon is still alive, re-running `mimir browser start` automatically recycles the stale daemon and launches a fresh Chrome session.

| Command | Flags / Usage | Purpose |
|---|---|---|
| `mimir browser start` | `[--session <name>] [--url <url>] [--browser <path>] [--chrome-arg <flag>] [--headed\|--headless] [--viewport <v>] [--idle-timeout <s>] [--no-sandbox <m>] [--config <path>] [--json]` | Start detached Chrome daemon (idempotent if already running; inherits `[test.e2e].chrome_args`). |
| `mimir browser run` | `[--session <name>] [--timeout-ms <N>] (--steps <json> \| --file <path> \| <action> [args...]) [--config <path>] [--json]` | Execute 1-liner shorthand, batch JSON `--steps` (including multi-line JSON), or `.e2e.toml` `--file` on the live session. Always reports inline delta `js_errors=N net_errors=N` (plus first 1-3 concise error lines when non-zero; `--json` emits `{"type":"browser_run","ok":...,"session":"...","js_errors":N,"net_errors":N,"js_error_tail":[...],"net_error_tail":[...],"result":{...}}`). |
| `mimir browser snapshot` | `[--session <name>] [--scope <sel>] [-i\|--interactive-only] [--diff] [--max-depth <N>] [--max-bytes <N>] [--config <path>] [--json]` | Print compact Accessibility tree with `@e1`, `@e2`, ... element refs usable directly as locators. Pass `--diff` to emit only `- <removed>` / `+ <added>` lines (or `(no changes)`) against the previous session snapshot (`--json` adds `"diff":true|false,"changed":true|false`). |
| `mimir browser inspect` | `<selector> [--props <preset\|csv>] [--matched] [--vars] [--include-ua] [--session <name>] [--timeout-ms <N>] [--config <path>] [--json]` | First-class CDP `CSS` + `DOM` layout & cascade inspector (works on `@eN`, roles, CSS, `display:none`/0×0 nodes, Shadow DOM `>>`, and OOPIFs). Compact presets (`default`, `layout`, `box`, `type`, `colors`, `all`) can be combined or mixed with CSS properties in CSV (e.g. `layout,box`, `layout,--accent`). `--matched` shows winning & `[overridden: ...]` rules with `file:line`; `--vars` resolves all element/inherited/referenced `--*` custom properties. |
| `mimir browser audit` | `[--selector <sel>] [--checks <csv>] [--max-issues <N>] [--session <name>] [--timeout-ms <N>] [--config <path>] [--json]` | Fast single-pass layout sanity audit across `overflow`, `zero_size`, `contrast` (WCAG 2.1 with RGBA/OKLCH compositing, skipping `background-image` gradients/images and `:disabled`/`aria-disabled="true"` controls per SC 1.4.3), and `offscreen` interactive controls (default cap 50 issues; compact text or strict JSONL). |
| `mimir browser screenshot` | `[--session <name>] [--out <path>] [--selector <sel>] [--full-page] [--format png\|jpeg] [--quality <1..100>] [--config <path>] [--json]` | Save PNG/JPEG screenshot confined to workspace (default `<cache_dir>/browser/screenshots/shot-<ms>.png`). |
| `mimir browser status` | `[--session <name>] [--config <path>] [--json]` | Report running/stopped state (`busy: true` if daemon PID is alive but busy on status timeout), PID, Chrome liveness, request count, current URL, `tab_count`, and open `tabs`. |
| `mimir browser stop` | `[--session <name>] [--config <path>] [--json]` | Gracefully shut down daemon and Chrome and wait for clean teardown. |

### `mimir browser run` Shorthand Actions
`goto <url>`, `reload`, `back`, `forward`, `viewport <preset|WxH>`, `click <sel>`, `dblclick <sel>`, `hover <sel>`, `drag <src> (<dst> | <dx> <dy> | dx=<px> [dy=<px>]) [button=left|right|middle] [steps=<N>]`, `fill <sel> <val>`, `type <sel> <text>`, `press <key> [sel]`, `select <sel> <val>`, `check <sel>`, `uncheck <sel>`, `set_cookie <name> <val> [url]`, `clear_cookies`, `get_cookies`, `set_storage <local|session> <key> <val>`, `remove_storage <local|session> <key>`, `clear_storage [local|session|all]`, `wait <ms|networkidle|sel>`, `wait_download [filename_contains]`, `wait_popup`, `switch_tab <index|latest|url_substr|url=...|title=...>`, `close_tab`, `tabs`, `eval <expr>`, `snapshot [scope]`, `screenshot [out]`, `expect <kind> [args...]`.

## 4. Locator Grammar

Locators support strict single-match enforcement (multiple matches fail with `X9455` with top-5 candidate disambiguation) and `>>` chaining across descendant, open Shadow DOM, same-origin `<iframe>`, cross-origin same-site `<iframe>` (e.g. `127.0.0.1:P1 -> 127.0.0.1:P2`), and true cross-site OOPIF `<iframe>` boundaries (`snapshot` surfaces OOPIF `@eN` refs directly too):

| Syntax | Meaning | Example |
|---|---|---|
| `@eN` | Ref from last `snapshot` (works for main frame, same-origin iframes, AND cross-origin OOPIFs; stale after navigation -> `X9456`) | `@e3` |
| `frame=<substr> >> <sel>` | Match attached OOPIF or `<iframe>` by URL substring and resolve `<sel>` inside it | `frame=/widget >> input`, `frame="stripe.com" >> role=button[name="Pay"]` |
| `role=<r>[attrs]` | ARIA role + optional `name="..."`, `name~="..."`, `exact`, `checked`, `disabled`, `level=N`, `pressed` | `role=button[name="Sign in"]` |
| `text=<s\|"s">` / `text==<s>` | Substring / exact visible text match | `text=Welcome`, `text=="Exact"` |
| `label=<s>` / `label==<s>` | Form control (`input` [excl. `hidden`], `select`, `textarea`, `button`, ARIA control roles, `[contenteditable="true"]`) by associated `<label>`, `aria-label`, or `aria-labelledby` (document + open Shadow DOM); optional quotes supported | `label=Email`, `label="Task priority"`, `label==Task title` |
| `placeholder=<s>` / `placeholder==<s>` | Input by `placeholder` attribute | `placeholder="Search..."` |
| `testid=<id>` | Element by `[<testid_attr>="<id>"]` (default `data-testid`; configurable via `[test.e2e].testid_attr`) | `testid=submit-btn` |
| `css=<sel>` or bare `<sel>` | CSS selector (pierces open shadow roots, same-origin `<iframe>`, and cross-origin OOPIF `<iframe>` via `>>`) | `#email`, `form.login >> input[type=email]`, `iframe#checkout >> role=button[name="Pay"]` |
| `first` / `last` / `nth=<N>` | Chain narrowing combinators | `role=listitem >> nth=0` |

## 5. All 39 E2E Step Kinds & 20 Expect Assertions

### Step Actions (`action` / `kind` / `do`)
| Category | Actions & Key Fields |
|---|---|
| Navigation | `goto` (`url`, `wait_until`: `load\|domcontentloaded\|networkidle\|commit`), `reload` (`wait_until`), `back`, `forward` |
| Emulation | `viewport` (`preset` or `width`+`height`), `media` (`color_scheme`: `dark\|light\|no-preference`, `reduced_motion`: `reduce\|no-preference`) |
| Pointer & Form | `click` (`selector`), `dblclick` (`selector`), `hover` (`selector`), `drag` (`selector` = source; EITHER `target`/`to` = destination selector OR relative pixel offset `dx`/`dy` [at least one non-zero, mutually exclusive with `target`/`to`, ideal for 3D WebGL/OrbitControls & sliders]; optional `button`: `"left"` default \| `"right"` \| `"middle"`, optional `steps`: `1..200` interpolated `mouseMoved` events, default `8` for element drag / `10` for relative drag; always dispatches `mouseReleased`), `fill` (`selector`, `value`), `type` (`selector`, `text`, `delay_ms`), `press` (`key`, optional `selector`), `select` (`selector`, `value`), `check` (`selector`), `uncheck` (`selector`), `upload` (`selector`, `files` or `file`), `scroll` (`dx`, `dy`, optional `selector`) |
| Cookies & Storage | `set_cookie` (`name`, `value`, optional `url`, `domain`, `path`, `http_only`/`httpOnly`, `secure`, `same_site`/`sameSite`: `Strict\|Lax\|None`, `expires`), `clear_cookies`, `get_cookies` (optional `url`; outputs JSON array), `set_storage` (`kind`: `local\|session`, `key`, `value`), `remove_storage` (`kind`: `local\|session`, `key`), `clear_storage` (`kind`: `local\|session\|all`) |
| Tabs, Popups & Downloads | `wait_download` (optional `filename_contains`, `min_bytes`, `timeout_ms`; confines file to `<run_dir>/downloads/` and outputs JSON metadata), `wait_popup` (optional `timeout_ms`; attaches & switches to new tab in isolated `BrowserContext`), `switch_tab` (`index` \| `url_contains` \| `title_contains` \| `latest`), `close_tab` (refuses closing last tab with `X9464`), `tabs` (outputs JSON array of open tabs) |
| Dialogs & Waits | `dialog` (`accept` bool, `prompt_text`), `wait` (`ms` \| `selector` + `state`: `visible\|attached\|hidden\|detached` \| `url` + `exact` \| `text` \| `state="networkidle"`) |
| Assertions | `expect` (`assert`, `selector`, `text`, `value`, `contains`, `prop`, `axis`, `attr`, `count`, `url`, `expr`, `exact`, `negate`/`not`, `timeout_ms`) |
| Network Mocks | `mock` (`url` pattern, `method`, `status`, `content_type`, `body` \| `body_json` \| `body_file`, `headers`, `delay_ms`, `times`, `fail_reason`, `passthrough` bool — forwards matched request to real backend with optional `delay_ms` instead of stubbing), `unmock` (optional `url`). Note: `body_json` is a JSON string in `.e2e.toml` (`body_json = '{"ok":true}'`), while inline JSON `--steps` accepts either a JSON string or an inline JSON object/array (`"body_json":{"ok":true}`). |
| Inspection & Media | `eval` (`expr`), `snapshot` (`scope`, `interactive_only`, `max_depth`, `max_bytes`), `screenshot` (`out`, `mode`: `viewport\|full_page\|selector`, `selector`, `format`: `png\|jpeg`, `quality`), `record_start` (`out`, `quality`), `record_stop` (`out`). Note: `screenshot.out` relative paths resolve against `run_dir` in `mimir test e2e` (absolute paths rejected with `X9465`), against `cwd` in `mimir browser screenshot` / shorthand `browser run screenshot`, and against `project_root` in batch `browser run --steps`/`--file` (all confined to `project_root`). |

### Scenario Top-Level Keys (`.e2e.toml` / inline JSON `--steps`)
`name`, `base_url`, `viewport`, `color_scheme`, `reduced_motion`, `timeout_ms`, `fail_on_console_error`, `fail_on_network_error`, `ignore_console_errors` (`string[]`, substring or `*` glob patterns merged with `[test.e2e].ignore_console_errors`), `ignore_network_urls` (`string[]`, substring or `*` glob patterns merged with `[test.e2e].ignore_network_urls`), `steps`.

### All 20 `expect` Assert Kinds
`visible`, `hidden`, `text`, `text_contains`, `value`, `checked`, `unchecked`, `enabled`, `disabled`, `count`, `attr` (`attribute`), `url`, `url_contains`, `title`, `title_contains`, `eval` (`truthy`), `console_clean`, `network_ok`, `style` (`selector`, `prop`, `value` exact or `contains` substring; supports standard computed styles & `--*` custom props), `no_overflow` (optional `selector` defaulting to document viewport, optional `axis`: `"x"` default \| `"y"` \| `"both"`). (Auto-retries up to `timeout_ms`; supports `negate = true`; hard locator/CDP errors never invert to pass.)

## 6. Exit Codes & Error Codes (`X9450..X9479`)

| Exit Code | Meaning |
|---|---|
| `0` | All E2E scenarios / browser commands succeeded (or `status`/`stop` succeeded). |
| `1` | Scenario/step/assertion/console/network failure, daemon not running, or invalid `mimir.toml`. |
| `2` | CLI usage/flag error, invalid TOML/JSON DSL (`X9470..X9473`), missing scenario files, or Chrome not found (`X9451`). |
| `3` | IPC/filesystem I/O error or OOM. |

| Code | Meaning | Code | Meaning |
|---|---|---|---|
| `X9450` | CDP protocol/transport failure | `X9463` | JS `eval` exception |
| `X9451` | Chrome/Chromium binary not found | `X9464` | Invalid driver argument |
| `X9452` | Chrome process launch failure | `X9465` | Path escapes workspace/run_dir |
| `X9453` | Invalid locator syntax | `X9466` | Artifact/file I/O error |
| `X9454` | Element not found | `X9467` | Memory allocation failure |
| `X9455` | Ambiguous locator (>1 match) | `X9470` | DSL TOML/JSON syntax error |
| `X9456` | Stale `@eN` snapshot ref | `X9471` | Unknown DSL key |
| `X9457` | Element not actionable | `X9472` | DSL field type mismatch |
| `X9458` | Element not visible | `X9473` | DSL step validation error |
| `X9459` | Element not enabled | `X9474` | `expect` assertion failed |
| `X9460` | Element not editable | `X9475` | `console.error` / uncaught `pageerror` |
| `X9461` | Element obscured by another node | `X9476` | Failed or 4xx/5xx HTTP response |
| `X9462` | Action / wait / navigation timeout | `X9477` | Dev-server startup / `ready_contains` failure |

## 7. Copy-Pasteable Examples

### Declarative `.e2e.toml` Scenario
```toml
name = "login-flow"
base_url = "http://127.0.0.1:5173"
viewport = "desktop"
fail_on_console_error = true

[[steps]]
action = "goto"
url = "/login"

[[steps]]
action = "fill"
selector = "label=Email"
value = "alice@example.com"

[[steps]]
action = "click"
selector = "role=button[name=\"Sign in\"]"

[[steps]]
action = "expect"
assert = "url_contains"
url = "/dashboard"
```

### Relative 3D Canvas Drag (`.e2e.toml` & Interactive CLI)
```toml
[[steps]]
action = "drag"
selector = "canvas"
dx = 160
dy = -40
button = "left"  # "left" (orbit), "right" (pan), "middle" (zoom)
steps = 12       # smooth interpolated pointermove steps (default: 10)
```
```bash
mimir browser run drag "canvas" 160 -40
mimir browser run drag "canvas" -80 30 button=right steps=15
```

### Inline E2E & Interactive Agent Session
```bash
# One-shot inline E2E check (JSONL)
mimir test e2e --url http://127.0.0.1:5173 --json \
  --steps '[{"action":"goto","url":"/"},{"action":"expect","assert":"text_contains","selector":"h1","text":"Dashboard"}]'

# Persistent interactive agent workflow
mimir browser start --url http://127.0.0.1:5173
mimir browser snapshot -i
mimir browser inspect "@e2" --matched --vars
mimir browser audit --checks overflow,zero_size,contrast
mimir browser run fill "#email" "alice@example.com"
mimir browser run click "@e2"
mimir browser run expect text_contains "#status" "Signed in"
mimir browser run expect style "#status" display flex
mimir browser run expect no_overflow
mimir browser screenshot --out .mimir/cache/browser/after-login.png
mimir browser stop
```
