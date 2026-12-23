# 1.4 Keyboard and mouse input

**Implemented.** Test free paddle movement first. Keep the left button available
for the [hybrid and drag experiments](../design/gameplay.md). Leave contact,
power, spin and character movement for later.

## 1. Capture in the web app

- Click the canvas to activate [Pointer Lock](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API).
  Consume that click. Request unadjusted movement and retry ordinary lock if
  unsupported. If denied, leave menus usable and offer a retry. Esc releases.
- Track WASD and arrows by [physical key](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code).
  Combine equivalent keys, cancel opposites and cap diagonal speed.
- Queue timestamped key changes, mouse deltas and button transitions.
  Use one movement stream.
  For [coalesced events](https://www.w3.org/TR/pointerevents3/#coalesced-events),
  consume either the samples or their parent. Apply adjustable sensitivity once.

## 2. Consume in the 120 Hz simulation

Extend the [clock](../../apps/web/src/fixed-step.ts) to expose each tick's end
time. [Buffer input](https://bevy.org/examples/movement/physics-in-fixed-timestep/)
on frames with zero ticks. Even when catching up, consume each event once at
the first open tick ending at or after its timestamp. For gaps over 100 ms,
discard motion from the skipped interval and restore held keys and buttons.

Emit plain data per tick. Use player-relative right and forward axes for
movement and paddle displacement. Sliding the mouse away from the player means
forward. Track the primary button's held, pressed and released flags. Preserve
both edges of a quick tap. Clear input on blur, hidden tab, lock loss, format
change or unmount.

## 3. Prove it

- Replay one timestamped trace at 30, 60, 144 and 240 FPS. Require identical
  per-tick inputs, including a quick tap and a mouse reversal.
- In a test view, show a paddle marker and movement axes. Verify a stationary
  mouse stays still, focus loss stops movement and re-entry causes no jump.

[Replay tests](../../apps/web/src/input/buffer.test.ts) cover the tick data.
Chrome scenarios cover [capture and reset](../../tests/e2e/input.e2e.toml)
and [denial and retry](../../tests/e2e/input-retry.e2e.toml). Real mouse feel
on Linux and Windows still needs a playtest.
