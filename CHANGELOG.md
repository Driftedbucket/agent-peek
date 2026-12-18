# Changelog

## 0.2.0 — 2026-12-18

Same app, far less work. CPU with the window open drops from 86% to 19% of one core, and private memory
when closed to the tray from 197 MB to 107 MB. Full table in the README.

### CPU: drawing
- Looping animations are stepped from one timer at 30 fps, or 15 fps while every creature is only
  drifting, instead of redrawing at the display's full refresh rate.
- Bubbles and the "needs you" glow are painted once and then moved or faded by the GPU, instead of being
  repainted every frame.
- Removed an invisible 2 px backdrop blur behind every tile.
- The animation timer stops while the window is hidden, or when reduced motion is on.
- Tiles write to the page only when their text really changed.

### CPU: polling
- `claude agents` starts a whole process (~0.2 s of CPU) and used to run every 3 seconds. The app now checks
  the timestamps of Claude Code's session files every 3 seconds and runs the command only after a change,
  or every 30 seconds as a safety net. If the files do not account for every session, it polls as before.
- A native `claude.exe` is started directly, without a `cmd.exe` in between.

### Memory
- Closing the window to the tray now frees it and its renderer process. Reopening restores its place and content.
- Chromium's network service runs inside the main process (one process fewer).
- The audio device is released after each chime instead of being held open.
- The stores of subagents and shown alerts are bounded.
- Demo and hook server code load only when used; the spellchecker is off.

### Also
- The installer carries only the English Chromium locale.
- Added an architecture diagram, measured results and `scripts/measure.ps1`.

### What to know
- Animation runs at 30 fps at most, where it used to follow the display.
- A change that Claude Code does not record in its session files can take up to 30 seconds to show, instead of 3.

## 0.1.0 — 2026-12-18

First release.
