# 6.3 Lakeside hall

Finish one venue across inspection, practice and singles. Keep the table,
net, player coordinates and match rules independent of the scenery. Revisit
a second and third venue once those views work well together. Pair paddle
finishes with character customization in a separate pass.

## Light and depth

The sill sits below the player's sightline. Timber bays frame the lake,
with near trees, a distant shore and two ridges at different distances.
Check parallax by moving from side to side. The central panes keep the
opponent in view. Place the upper glazing bars so their shadows fall
clear of the playing surface.

Sunny, Cloudy, Rain and Snow vary direct light, sky fill, shadow contrast,
softness and visibility. Snow settles on the upper foliage. Choose the
weather locally before playing or while paused. Keep the same ball flight,
footing and audio for every preset.

## Lake and shoreline

Vary the height and spacing of individual firs along the far bank. Build the
near trees from branching trunks and clusters of leaves. Use smaller leaf clusters
for shrubs across the lake. Switch vertex colors in place to cover leaves,
dry sand and rock tops with snow. Keep the wet edge of the bank dark.

The lake reflects the shore, sailboat and sky through a second camera
mirrored across the water. Wind breaks up the reflection and creates small
highlights. Fade fine detail at a distance to limit shimmer behind the ball.
Snow hides the boat and freezes the surface.

## Rendering budget

- Instance repeated building parts and foliage. Draw the opaque court
  first so the floor and walls can occlude the landscape.
- Render the landscape reflection at 640 × 384 only when the camera,
  projection or weather changes, and after WebGL recovery. Keep the hall,
  players and particles out of that pass. Animate the ripples in the water
  shader using the cached reflection.
- Reuse the directional shadow map across frames. Refresh it on a preset
  change or context restore. Keep moving contact shadows independent.
- Draw precipitation outside the hall in one instanced pass. Advance
  one clock on the CPU and compute each particle's path on the GPU.

## Review

Orbit the table, then check the far corners in first person. Compare a
high toss and a low drive in sun and rain. Look for an uninterrupted
white edge and a distinct ball shadow. Switch weather while paused and
resume the same rally. Check the weather control stays out of play.
