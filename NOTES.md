# NOTES — decisions

- **Name**: the app is `agent-peek` (user's request), built from the "Agent Aquarium" brief.
- **Repo**: work happens in `agent-peek/agent-peek` (the clone of github.com/Driftedbucket/agent-peek).
  Nothing is pushed.
- **Parallel agents**: four subagents each work in their own git worktree and branch
  (`wt-sessions`, `wt-ui`, `wt-art`, `wt-tests` next to the repo) and only touch the files they
  own (see docs/INTERFACES.md). The lead merges their branches into `main`, so commits never collide.
- **Stack**: Electron + plain HTML/CSS/JS, CommonJS, no runtime dependencies. Tests use Node's
  built-in `node --test` runner so a clean install needs only `npm install`.
- **State model**: `claude agents --json --all` gives background sessions a `state`
  (working/blocked/done/failed/stopped) and live processes a `status` (busy/waiting/idle) plus
  `waitingFor`. These collapse to five display states: working, idle, waiting, done, failed
  (rules in docs/INTERFACES.md). `stopped` shows as done.
- **Alerts**: the first poll only primes the detector, so old sessions never alert at startup.
- **Hooks**: Claude Code's `http` hook type POSTs the hook JSON straight to the app's server on
  127.0.0.1:47821 — no helper script needed. The server checks the Host header against DNS rebinding.
- **Staying on Electron** (0.2.0): a native rewrite would use less memory, but would give up the one
  cross-platform codebase and needs toolchains contributors may not have. Nearly all the CPU went on things
  Electron was told to do (redrawing at full refresh rate, starting `claude` every 3 s), so that was fixed.
- **Not adopted after measuring**: software rendering (`--disable-gpu`: ~110 MB less GPU memory, 5x the CPU),
  `--in-process-gpu` (no less private memory, and a GPU crash would take the app down), V8 size flags and
  fewer raster threads (no measurable gain).
