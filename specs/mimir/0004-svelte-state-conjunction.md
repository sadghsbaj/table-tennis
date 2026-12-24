# 0004 Mutable Svelte booleans trigger an always-true warning

Verified fixed · 2026-12-24 · Mimir `lint` · `X15004`

Reproduced with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`e99dc0874c60`, at [Table Tennis 9d8462b](https://github.com/sadghsbaj/table-tennis/tree/9d8462b)
while adding the spin controls. The result is the same with one thread and
automatic thread selection.

## Reproduce

Run in Bash from the repository root after `pnpm install --frozen-lockfile`.

```sh
(
  set -eu
  file=$(mktemp --suffix=.svelte /tmp/mimir-flight-XXXXXX)
  trap 'unlink "$file"' EXIT
  cat > "$file" <<'SVELTE'
<script lang="ts">
  let air = $state(true);
  let shot = $state(true);
</script>
<button onclick={() => air = !air}>Air</button>
<button onclick={() => shot = !shot}>Shot</button>
{#if air && shot}
  <p>Spin</p>
{/if}
SVELTE
  mimir check "$file"
  mimir lint --only type-aware "$file"
)
```

## Expected and observed

Either button can make the condition false. The paragraph should initially
appear and disappear on the first click. The type check passes, but lint
reports `ts/no-unnecessary-condition` at 7:6–7:17 with
`got="always truthy condition"`. Removing the condition as suggested would
show the spin reset control in the drop and gravity-only views.

## Workaround

Nesting `{#if shot}` inside `{#if air}` preserves the UI behavior. The
minimal example with nested blocks and the updated `FlightControls.svelte`
both pass lint without suppressions.

## Verification

Verified with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`a99708923e17`, at [Table Tennis 519760c](https://github.com/sadghsbaj/table-tennis/tree/519760c).
The reproduction passes `mimir check`, `mimir lint --only type-aware` and
`mimir lint` with both `--threads 0` and `--threads 1`.

- For a positive control, replace the declarations with `const air = true;`
  and `const shot = true;` and remove both buttons. Type-aware lint correctly
  reports `X15004` in both modes.
- In a temporary sibling copy of `FlightControls.svelte`, wrap **Clear spin**
  in a single `{#if air && shot}` and keep a separate `{#if air}` around
  the comparison. Check and type-aware lint pass in both modes. The original
  component keeps the shared outer guard because both controls depend on air.
- In Chrome, open `/#flight` and click **Air**, **Drop**, **Air**, **Shot**
  in order. **Clear spin** starts visible, stays hidden after the first three
  clicks and reappears after the last one. Mimir E2E confirmed all four states.
