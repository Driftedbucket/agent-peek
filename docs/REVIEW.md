# agent-peek — test & review notes

Owner: agent (d). Tests live in `tests/*.test.js`, run with `node --test tests/`.
Tests marked `{ todo: 'bug: ...' }` flag real bugs without turning the suite red.

## Bugs

### B1. Poller has no watchdog of its own (src/core/poller.js:48)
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
  does not say it is required. Implementation accepts it (`sessionId: null`); tests follow that.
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
