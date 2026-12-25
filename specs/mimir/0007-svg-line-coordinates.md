# 0007 SVG line coordinates rejected in a Svelte component

Verified fixed · 2026-12-25 · Mimir `check` · `T3136`

Reproduced with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix
`a8bb348ea36b`, in [Table Tennis 2cce1f9](https://github.com/sadghsbaj/table-tennis/tree/2cce1f9)
while drawing the player's facing direction on the practice HUD.

## Reproduce

After `pnpm install --frozen-lockfile`, run in Bash from the repository root.

```sh
(
file=$(mktemp --suffix=.svelte apps/web/src/mimir-line-XXXXXX)
trap 'unlink "$file"' EXIT
cat > "$file" <<'SVELTE'
<svg>
  <line x1="0" />
  <line x1="0" x2="1" y1="0" y2="2" />
  <path d="M0 0L1 2" />
</svg>
SVELTE
mimir check "$file"
)
```

## Expected and observed

Both lines should pass. The installed Svelte `elements.d.ts` declares
`line: SVGAttributes<SVGLineElement>` and accepts numbers or strings for
`x1`, `y1`, `x2` and `y2`.

Mimir reports `E[T3136] no_overload_matches` on lines 2 and 3. The path
passes. Numeric expressions in the original component also failed, although
Vite built it and Chrome rendered the line. An empty `<line />` passed.

The HUD uses an equivalent SVG path so project checks can run without a
suppression.

## Verification

Replayed the example on 2026-12-25 at [Table Tennis 2a86a0f](https://github.com/sadghsbaj/table-tennis/tree/2a86a0f)
with Mimir 0.1.0 on Linux amd64, executable SHA-256 prefix `ded0ed746c16`.

Check accepts both SVG lines and the path.
A second run with numeric expressions for all four coordinates also passes.
