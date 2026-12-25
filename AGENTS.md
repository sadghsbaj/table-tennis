# Mimir issues

Use the [Mimir report workflow](.agents/skills/mimir/references/report.md).
When a reproducible Mimir bug affects the project, check `mimir report list`
for duplicates and submit new reports with `mimir report new ... --push`.
Tell the user in chat what happened and include the report ID and push status.
If delivery fails, keep the draft and retry with `mimir report push <id>`.

Write reports in English. Include the command, diagnostic, minimal local
reproduction, expected and observed behavior, project revision, impact and
any workaround. Keep private paths and secrets out of reports.

After a Mimir update, run `mimir skill sync` and `mimir report sync`. Check
binary freshness and review the local reproduction before running
`mimir report verify <id> --run-repro`. Remove obsolete workarounds after
verification. Use `mimir report reopen <id> --note "..."` for regressions.

# Test files

Keep reusable browser scenarios in `tests/e2e/` and one-off probes in a
temporary directory under `/tmp`. Reserve `.mimir/cache/` for Mimir output.
An alternate config inside the cache creates a nested workspace cache.

# Art reviews

Follow the [local review workflow](README.md#review-artwork). Keep drafts in
`art/work/`. Publish only review candidates to `apps/web/review/exports/`,
check them in the browser, and share the local review link with the filename.
Use a new number for a side-by-side comparison across tabs. Keep the approved
game asset unchanged until the user chooses the replacement.
