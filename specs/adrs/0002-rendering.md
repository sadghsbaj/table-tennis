# 0002 Try Three.js with WebGL 2 for the first court

Proposed on 2026-12-23.

## Context

The game needs readable ball trajectories, stylized characters and animated
strokes on Windows and Linux. We want direct control of camera placement,
shading and the frame loop.

## Proposal

Use Three.js with a WebGL 2 renderer inside the web app. Use its scene graph,
asset loading and animation tools. Keep collision detection and scoring in the
game package. Let Svelte own the canvas lifetime, menus and score display.
Render per-frame transforms directly in the scene.

Writing the renderer from scratch would also require maintaining shaders,
skinning, asset loading and GPU resource handling. Three.js adds bundle weight
and still requires explicit resource cleanup.

## Validation

Start with the [canvas experiment](../plans/002-webgl-canvas.md) in phase 1.1.
Check repeated scene creation and disposal, then assess ball visibility and
frame times on the first court in phase 2. Record results on Windows and Linux
before accepting this decision.
