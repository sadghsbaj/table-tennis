# 014 · Desktop menus

The menu at `/` starts local games. The original `/design` link opens the
same screen. Use `/lab` for the inspection tools and test HUD.

## Direction

- Frame the paddle and ball in the real hall. A small camera orbit follows
  the mouse unless reduced motion is enabled. Keep the controls within a
  centered desktop frame while the hall fills ultrawide windows.
- Use Outfit with a slanted heavy heading, large one-line labels and Lucide
  strokes of 2, 2.25 and 2.5 for weights 400, 500 and 600.
- Reserve mint for the selected mode and primary actions. Use translucent
  navy over the court, soft inset highlights, squircle corners and a standard
  radius fallback. Keep the default cursor and visible keyboard focus.
- Let the court fill the window during play. Fade the pause hint and
  show the fullscreen button in the menu. F switches fullscreen during play.

## Behavior

- Navigate with mouse, arrow keys and Enter on the home screen. Use Tab
  throughout the menus. Escape goes back or pauses play.
- The home weather picker changes the backdrop. Setup starts on Random and
  resolves the weather when entering the court.
- Singleplayer runs the existing singles simulation. Show scores at service,
  between points, on pause and at the end. Rematches switch the first server.
  Training supports centre or alternating feeds, rallies and serve practice.
- Keep multiplayer, invitations and doubles visibly disabled until playable.
  Skip unavailable modes in keyboard navigation.
- Capture the mouse during play and release it on pause or game end. Request
  only Escape in fullscreen. Use Space to pause or resume even when the
  browser reserves Escape. Remember mouse and audio preferences locally.
- Animate the selected surface separately from its contents. Keep text sharp,
  leave the backdrop live and skip motion when reduced motion is requested.
