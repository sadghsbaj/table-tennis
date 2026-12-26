# Player profiles

## 9.1 · Character preview

Open the editor from the portrait. A draft belongs to that visit. Preview
the ready loop in the hall, rotate with a drag or the arrows and switch
between full body, face, outfit and paddle. Only load the second body when
selected. A late response cannot replace a newer selection. Under reduced
motion, redraw on changes only.

## 9.2 · Shared wardrobe

The two [fitted rigs](009-animated-partner.md) have different limb lengths
and use the same six actions with their original joint transforms. A haircut
attaches to the head. Skin, eyes, hair, kit and paddle colors belong to the
individual actor. Changes reuse geometry and animation. Paddle dimensions,
reach, strike timing and bot decisions stay in the simulation.

The [source studies](004-player-models.md) and hair use the CC0 Quaternius
Universal Base Characters Standard kit. Runtime GLBs live in
`apps/web/src/rendering/partner/`. To stage the additional assets from local
sources, place the hair glTFs and their buffers in `art/work/quaternius/`.
Run these commands from the repository root.

```sh
blender --background --factory-startup --disable-autoexec -noaudio \
  art/work/rally/010-Female-Rally.blend --python-exit-code 1 \
  --python tools/blender/export_partner.py
blender --background --factory-startup --disable-autoexec -noaudio \
  --python-exit-code 1 --python tools/blender/export_hair.py
```

Both exporters write to `art/work/player/`. Use the
[art review workflow](../../README.md#review-artwork) before replacing a
shipped model. Inspect the combined hair pack one cut at a time in the editor.

## 9.3 · Persistence and play

The [catalog](../../packages/game/src/appearance.ts) encodes seven indices
after `v1-`. Keep the order stable. Unknown saved values use the default
player. The server rejects invalid updates. Save through the existing
authenticated profile API and SQLite worker. A failed write keeps the draft.
Vite stores the same code in local storage per development alias.

Publish the confirmed code on the social socket. Invitations and seats show
the portrait. Pin both codes in the server's match record at start so a
reconnecting client sees the same opponent. Appearance adds no bytes to
match inputs or simulation snapshots. First person uses the selected
paddle. Singles gives the practice opponent a contrasting kit. In doubles,
the teammate wears blue and both opponents wear orange.

Run `mimir test` for the codec, lobby, grip and motion checks, then
`mimir test e2e tests/e2e/wardrobe.e2e.toml tests/e2e/lobby.e2e.toml` for
the rendered preview, save failure, reload, local blade and both online
seats. Run `pnpm build && pnpm test:server` to check persistence after a
server restart and continued play during a blocked database write.
