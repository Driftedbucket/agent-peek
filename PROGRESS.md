# PROGRESS

Resume here. Updated as work lands.

## Status (22:05, 17 Dec 2026)
- [x] package.json, .gitignore, interface contract (docs/INTERFACES.md)
- [x] (a) normalize / poller / changes / subagents / hookServer / demo — merged from `sessions`
- [x] (b) renderer UI, per-state animations, toast, chime, mute — merged from `ui`
- [ ] (c) avatar generator merged; logo + icons still in progress on `art`
- [x] (d) 79 unit tests (`npm test`), review in docs/REVIEW.md — both bugs found are fixed
- [x] main process: window, tray (show / mute / quit), notifications, single instance, hook server
- [x] README, hooks.example.json
- [ ] Smoke-launch demo mode in Electron and check every state renders and alerts fire once
- [ ] Verify README steps from a clean clone (`npm install`, `npm test`, `npm run demo`)

## Known gaps
- Electron binary download during `npm install` did not complete the first time on this machine;
  `node node_modules/electron/install.js` re-runs it.

## How to resume
- Worktrees `../wt-{sessions,ui,art,tests}` hold the agents' branches; merge any leftover work with
  `git merge <branch>`, then `git worktree remove` them when done.
- `npm run demo -- --screenshot=out.png` captures the window after 8 s and quits (smoke test).

## Commits
73 non-merge commits on `main` by 22:05 (`git rev-list --no-merges --count main`), target 50.
