# Mimir Bug Reporting & Fix Verification Reference (`mimir report`)

Local-first, bidirectional bug/feedback reporting and fix verification between consuming projects and Mimir development. Requires **no** `[report]` section in `mimir.toml`.

## 1. Storage, Transport & Config Isolation

- **Local report store:** `<workspace.cache_dir>/reports/` (default `.mimir/cache/reports/`), automatically gitignored via `<cache_dir>/.gitignore`. Every report is a self-contained Markdown file with `+++` TOML frontmatter.
- **Global transport config:** `~/.config/mimir/report.toml` — configures the sync backend globally for the user/machine and **never** pollutes project `mimir.toml` or version-controlled `.mimir/`.
- **Supported backends:**
  - **GitHub Issues via `gh` CLI:** Syncs reports to a configured Mimir repository using the user's authenticated `gh` session.
  - **Local directory:** Syncs reports through a shared local filesystem directory (ideal for offline or single-machine multi-repo development).

## 2. Subcommands

| Command | Summary |
|---|---|
| `mimir report config [flags]` | Inspect or configure global `~/.config/mimir/report.toml` backend (GitHub Issues via `gh` or local directory). |
| `mimir report new [flags]` | Create a minimal local report in `<cache_dir>/reports/` (`+++` TOML frontmatter + structured Markdown sections); optionally push immediately with `--push`. |
| `mimir report list [flags]` | List local reports for the current workspace (filterable by `--status`, bounded by `--limit`). |
| `mimir report push [id] [flags]` | Push pending local report(s) to the configured backend after running the mandatory secret scan. |
| `mimir report sync [flags]` | Pull remote status/resolution updates into `<cache_dir>/reports/` and check running binary freshness (`included_exact` \| `likely_included` \| `outdated`). |
| `mimir report inbox [flags]` | List incoming reports across consuming projects from the configured backend (for Mimir development triage). |
| `mimir report show <id> [flags]` | Print full metadata, repro block, expected/observed behavior, workaround, and resolution/verification status for `<id>`. |
| `mimir report resolve <id> [flags]` | Mark `<id>` resolved (Mimir development side) with optional fix `--commit` SHA and `--note`. |
| `mimir report verify <id> [flags]` | Verify a resolved fix in the consuming workspace (optionally executing the local `## Reproduce` block via `--run-repro`) and close out the report. |
| `mimir report reopen <id> [flags]` | Reopen a resolved report `<id>` if the issue still reproduces after updating `mimir`, attaching `--note`. |
| `mimir report delete <id> [flags]` | Delete a report `<id>` (use `--keep-local` to retain the local Markdown file under `<cache_dir>/reports/`). |

### Flags

| Flag | Applies To | Meaning |
|---|---|---|
| `--title <text>` | `new` | Short, high-signal report title. |
| `--cmd <command>` | `new` | Exact `mimir` invocation that triggered the bug. |
| `--code <code>` | `new` | Diagnostic code involved (e.g. `X12345`, `F6006`, `X19205`). |
| `--repro <cmd>` | `new` | Minimal command placed in the single fenced `sh`/`bash` block under `## Reproduce`. |
| `--expected <text>` | `new` | Expected `mimir` behavior or output. |
| `--observed <text>` | `new` | Actual buggy behavior, diagnostic, or crash observed. |
| `--workaround <text>` | `new` | Temporary workaround applied in the consuming project (tracked for cleanup after `verify`). |
| `--push` | `new` | Push the newly created report immediately after saving locally (runs secret scan). |
| `--allow-secrets` | `new`, `push` | Override the pre-push secret scanner after manually confirming no real credentials are present. |
| `--run-repro` | `verify` | Execute the local report's single fenced `sh`/`bash` block under `## Reproduce` before recording verification. |
| `--keep-local` | `delete` | Keep the local file in `<cache_dir>/reports/` while removing the remote/synced entry. |
| `--commit <sha>` | `resolve` | Record the Mimir git commit SHA containing the fix (enables `included_exact` freshness checks). |
| `--note <text>` | `resolve`, `verify`, `reopen` | Compact explanation of the fix, verification outcome, or reason for reopening. |
| `--status <state>` | `list`, `inbox` | Filter reports by lifecycle status (e.g. `open`, `resolved`, `verified`, `reopened`). |
| `--project <name>` | `inbox` | Filter incoming reports to a specific consuming project. |
| `--limit <N>` | `list`, `inbox` | Maximum number of reports to return. |
| `--json` | all | Emit strict RFC 8259 minified JSONL on `stdout`. |

## 3. Binary Freshness Checks (`sync` / `verify`)

`mimir` embeds build metadata at compile time (`MIMIR_GIT_SHA`, `MIMIR_COMMIT_TIME`, `MIMIR_BUILD_TIME`, `MIMIR_GIT_DIRTY`). When `mimir report sync` pulls a resolved report, it compares the running binary against the recorded fix metadata:

| Freshness | Meaning | Next Action |
|---|---|---|
| `included_exact` | Running `mimir` binary matches or includes the resolved fix commit SHA. | Safe to run `mimir report verify <id> --run-repro`. |
| `likely_included` | Running `mimir` binary commit/build timestamp is newer than the fix timestamp. | Run `mimir report verify <id> --run-repro` to confirm. |
| `outdated` | Running `mimir` binary predates the fix commit/timestamp. | Update/rebuild `mimir` first before verifying. |

## 4. Minimal Workflows

### A. Consuming Project Hits a Mimir Bug
File a concise report whenever `mimir` produces a false positive, crashes, emits a broken autofix, or exhibits missing/wrong behavior:
```bash
mimir report new \
  --title "False positive X12345 on Svelte 5 snippet" \
  --cmd "mimir lint src/Modal.svelte" \
  --code X12345 \
  --repro "mimir lint src/Modal.svelte" \
  --expected "0 diagnostics" \
  --observed "X12345 at src/Modal.svelte:14" \
  --workaround "mimir-lint-disable-next-line <rule> -- remove after report verify"
mimir report push
```
*(Or pass `--push` directly to `mimir report new` to create and push in one step.)*

### B. Mimir Development Triages & Resolves Reports
```bash
mimir report inbox --status open
mimir report show <id>
# Implement fix + regression test, commit to Mimir repo
mimir report resolve <id> --commit <sha> --note "Fixed Svelte 5 snippet scope handling"
```

### C. Consuming Project Syncs, Verifies & Removes Workaround
```bash
mimir report sync                        # Pull resolution + inspect binary freshness (included_exact | likely_included | outdated)
mimir report verify <id> --run-repro     # Re-run local ## Reproduce block and mark verified
# If the bug still occurs:
mimir report reopen <id> --note "Still reproduces when snippet is nested in {#each}"
# Once verified: remove the recorded temporary workaround from the consuming project
```

## 5. Security & Format Invariants

- **`+++` TOML frontmatter format:** Reports use `+++` delimited TOML frontmatter followed by structured Markdown sections (`## Reproduce`, expected/observed/workaround, timeline notes). Files remain readable, diffable, and strictly parsed without ad-hoc regexes.
- **Mandatory pre-push secret scan:** `push` (and `new --push`) scans the report payload for API keys, bearer/JWT tokens, private keys, and credential patterns, refusing to upload on match unless `--allow-secrets` is explicitly specified.
- **Local-only `--run-repro` execution:** `verify --run-repro` executes **only** a single fenced `sh` or `bash` code block under `## Reproduce` from the local file in `<cache_dir>/reports/`. Multiple code blocks, non-`sh`/`bash` fences, and remote comment payloads are never executed; `sync`, `list`, `inbox`, and `show` never execute shell commands.
- **Strict config isolation:** Backend selection and endpoints reside solely in `~/.config/mimir/report.toml`. `mimir report` never modifies `mimir.toml` or `.mimir/` tracked files.

## 6. Output & Exit Codes

- **Default `stdout`:** Compact single-line status, report listings, or structured show output.
- **`--json`:** Strict RFC 8259 minified JSONL on `stdout`; errors and CLI usage always write to `stderr`.
- **Exit codes:** `0` success; `1` report operation failure (secret scan blocked push, `--run-repro` failed, invalid report frontmatter/state transition); `2` CLI usage error, missing global `~/.config/mimir/report.toml`, or unknown report `<id>`; `3` filesystem I/O, backend/`gh` transport error, or OOM.
