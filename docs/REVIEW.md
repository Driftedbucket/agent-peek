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
