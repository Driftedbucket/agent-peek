# PROGRESS

Resume here. Updated as work lands.

## Status (23:00, 17 Dec 2026)
- [x] package.json, .gitignore, interface contract (docs/INTERFACES.md)
- [x] (a) normalize / poller / changes / subagents / hookServer / demo — merged from `sessions`
- [x] (b) renderer UI, per-state animations, toast, chime, mute — merged from `ui`
- [x] (c) avatar generator, logo, logo-mono, icon.png/ico, tray icons — merged from `art`
- [x] (d) 79 unit tests (`npm test`), review in docs/REVIEW.md — both bugs found are fixed
- [x] main process: window, tray (show / mute / quit), notifications, single instance, hook server
- [x] README, hooks.example.json
- [x] Demo mode in Electron: all five states render, toasts fire per transition (screenshots taken)
- [x] Live mode: real sessions listed; hook server 204 for a Claude-style POST, 403 for a browser Origin
- [x] Clean clone: `npm install` → `npm test` (79 pass) → `npm run demo` works

## 0.2.0 (18 Dec 2026): resource use
- [x] Motion timer, activity gate, window freed in tray; numbers in README, reasons in NOTES.md, list in CHANGELOG.md
- [x] 101 unit tests; live, demo, tray, reopen and the packaged build checked on Windows
- Don't trim `electronLanguages`: the clock then ignores the system's time format.

## Known gaps / next ideas
- Electron 45 downloads its binary on first launch, not at install (README says so).
- Real hooks verified with `claude -p --settings hooks.example.json` (Explore subagent showed up).
  Subagents of sessions that `claude agents` doesn't list land in "Other subagents".
- Windows installer: `npm run dist` → `dist/agent-peek Setup 0.1.0.exe` (unsigned, ~122 MB).
  The unpacked build (`dist/win-unpacked/agent-peek.exe --demo`) was smoke-tested; the installer
  itself was not run on this machine.
- Not yet tried: notifications on macOS/Linux; mac/linux build targets.
- Sessions with no sessionId/id/pid get order-based keys, so swapping two of them could re-alert.

## How to resume
- All agent branches (`sessions`, `ui`, `art`, `tests`) are merged into `main`; worktrees removed.
- `npm run demo -- --screenshot=out.png` captures the window after 8 s and quits (smoke test).

## Commits
82 non-merge commits on `main` by 23:00 (`git rev-list --no-merges --count main`), target 50; one is the repo's initial commit.
