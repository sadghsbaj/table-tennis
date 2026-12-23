# Mimir issues

When a suspected Mimir bug affects work in this repository, record it in
[`specs/mimir/`](specs/mimir/) before handing the work back. Update the existing
report if the same issue recurs. For a new issue, increment the highest numeric
prefix and use `NNNN-short-description.md`. Keep the original number after a fix.

Write each report in English so it can be forwarded on its own. Include the
affected build and project revision, a minimal reproduction, expected and
observed behavior, and the impact on this project. Record any workaround or
verification of a fix in the same file. Keep personal paths and secrets out of
reports and include the steps needed to recreate any temporary files.

# Art reviews

Follow the [local review workflow](README.md#review-artwork). Keep drafts in
`art/work/`. Publish only review candidates to `apps/web/review/exports/`,
check them in the browser, and share the local review link with the filename.
Use a new number for a side-by-side comparison across tabs. Keep the approved
game asset unchanged until the user chooses the replacement.
