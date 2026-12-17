# agent-peek â€” test & review notes

Owner: agent (d). Tests live in `tests/*.test.js`, run with `node --test tests/`.
Tests marked `{ todo: 'bug: ...' }` flag real bugs without turning the suite red.

## Bugs

### B1. Poller has no watchdog of its own (src/core/poller.js:48) — FIXED on main (race with `timeoutMs + 500` guard); test re-enabled
- Scenario: `exec` never settles (injected exec, or the default one when `execFile`'s
  `timeout` kills `cmd.exe` on win32 but a grandchild `claude` keeps stdout open, so the
  callback never fires). `pollNow()` hangs forever, and because of the no-overlap guard
  (`inFlight`, line 69) every later poll returns the same hung promise: the app silently
  stops updating.
- Test: `tests/poller.test.js` "an exec that never settles times out" (todo).
- Fix: race the exec promise against a timer of `timeoutMs + small margin` inside
  `runOnce` and report `{ ok:false, error:'timed out after N ms' }`; clear the timer in `finally`.

## Contract ambiguities (resolved in tests as noted)

- `subagents.handleEvent` with no `session_id`: contract lists it as part of the payload but
  does not say it is required. Resolved in ef621e3: events without `session_id` are rejected and
  `list()` returns copies; tests follow that.
- `changes`: a session that returns after the 3-poll grace period is treated as new
  (primes, no alert). Tests assume this.
- `normalizeSession` `startedAt`: contract says ms epoch but not whether ISO strings from the
  CLI are converted. Tests only require non-numeric junk to become `null`.

### B2. Any web page can post fake subagent events (src/core/hookServer.js:22-58)
- Scenario: a page open in the user's browser runs
  `fetch('http://127.0.0.1:47821/hooks/subagent', {method:'POST', mode:'no-cors', body:'{...}'})`.
  That is a CORS "simple request" (text/plain, no preflight); the browser sends
  `Host: 127.0.0.1:47821`, so the DNS-rebinding Host check passes and `onEvent` runs.
  Impact: spoofed subagent rows in the UI and unbounded store growth from random `agent_id`s
  until TTL. No code execution, but the server is meant to accept only local Claude Code hooks.
- Test: `tests/hookServer.test.js` "browser cross-origin POST ... is rejected" (todo).
- Fix: reject (403) any request carrying an `Origin` header (Claude Code's HTTP hooks don't send
  one; browsers always do for cross-origin POST), and/or require
  `Content-Type: application/json`, which forces a preflight the server never approves.

## Minor findings

- `node --test tests/` does not work on Node 24 (a directory argument is loaded as a module:
  "Cannot find module ...\tests"). Use `npm test` (`node --test "tests/**/*.test.js"`);
  the README should say so.
- Key collision (src/core/normalize.js:40): entries with no `sessionId`, `id` or `pid` and the
  same `cwd`/`startedAt` (or both missing: `cwd::null`) share one key, so the UI and change
  detector merge them. Suggest suffixing the array index in `parseAgentsOutput` when a key repeats.
- `startedAt` given as an ISO string (e.g. `"2026-12-17T20:00:00Z"`) becomes `null`
  (normalize.js:9 `num`), losing sort order and age. Suggest `Date.parse` fallback if the CLI
  ever emits ISO times.
- Hook server security otherwise good: binds `127.0.0.1` regardless of `host` (verified by a
  connect attempt to the LAN address), Host check covers DNS rebinding, 1 MB cap, `onEvent`
  errors are caught. Electron window uses `contextIsolation`, `sandbox`, no `nodeIntegration`;
  `setMuted` coerces its IPC argument to boolean.
