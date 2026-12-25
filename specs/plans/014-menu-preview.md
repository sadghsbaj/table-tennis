# 014 · Desktop menus

The menu at `/` starts local games. The original `/design` link opens the
same screen. Use `/lab` for the inspection tools and test HUD.

## Direction

- Frame the paddle and ball in the real hall. A small camera orbit follows
  the mouse unless reduced motion is enabled. Keep the controls within a
  centered desktop frame while the hall fills ultrawide windows.
- Use Outfit with a slanted heavy heading, large one-line labels and Lucide
  strokes of 2, 2.25 and 2.5 for weights 400, 500 and 600.
- Invert selected controls and primary actions to white with dark ink. Use translucent
  navy over the court, soft inset highlights, squircle corners and a standard
  radius fallback. Keep the default cursor and visible keyboard focus.
- Let the court fill the window during play. Fade the pause hint and
  show the fullscreen button in the menu. F switches fullscreen during play.

## Behavior

- In the home, pause and result menus, use Up and Down to move the highlight.
  Enter, Space or N activates the selected row. Tab keeps a visible focus ring.
  Escape goes back from settings and resumes from pause.
- Weather selection lives in setup. Random resolves when entering the court.
- Keep the singles score visible at the top left throughout play. Mark the
  server with a dot. Rematches switch the first server.
  Training supports centre or alternating feeds, rallies and serve practice.
- Keep multiplayer, invitations and doubles visibly disabled until playable.
  Skip unavailable modes in keyboard navigation.
- Capture the mouse during play and release it on pause or game end. Request
  only Escape in fullscreen. Use Space to pause or resume even when the
  browser reserves Escape. Remember mouse and audio preferences locally.
- Animate the selected surface separately from its contents. Keep text sharp,
  crossfade the backdrop after the court renders its first frame and respect
  reduced motion.
