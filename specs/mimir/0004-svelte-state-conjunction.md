# 0004 Mutable Svelte booleans trigger an always-true warning

Open · 2026-12-24 · Mimir `lint` · `X15004`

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
