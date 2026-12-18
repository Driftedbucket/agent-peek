# agent-peek — interface contract

Every agent codes against this file. Change it only through the lead (main session).
All modules are plain CommonJS JavaScript, no dependencies beyond Node built-ins and Electron.
Modules used in the renderer are UMD (see "Browser modules") so they load from a `<script>` tag
and from `require()` in tests.

## File ownership

| Owner | Files |
|---|---|
| (a) sessions | `src/core/normalize.js`, `src/core/poller.js`, `src/core/changes.js`, `src/core/hookServer.js`, `src/core/subagents.js`, `src/core/demo.js` |
| (b) UI | `src/renderer/**` (index.html, styles.css, renderer.js, chime.js, toast etc.) |
| (c) art | `src/shared/avatar.js`, `assets/**` (logo.svg, icon png/ico), `scripts/render-icons.js` |
| (d) tests | `tests/**`, `docs/REVIEW.md` |
| lead | `src/main/**` (main.js, preload.js), `package.json`, `README.md`, `NOTES.md`, `PROGRESS.md`, `hooks.example.json`, `docs/INTERFACES.md` |

Nobody edits a file they don't own. Need a change elsewhere? Write it in your final report.

## Session (normalized)

```js
{
  key: string,          // stable unique key: sessionId || id || `pid:${pid}` || `cwd:${cwd}:${startedAt}`
  sessionId: string|null,
  shortId: string|null, // raw `id` (background sessions)
  name: string,         // raw name, else basename(cwd), else 'session'
  cwd: string,          // '' if missing
  kind: 'interactive'|'background'|'unknown',
  startedAt: number|null, // ms epoch
  pid: number|null,
  rawState: string|null,  // raw `state`  (working|blocked|done|failed|stopped)
  rawStatus: string|null, // raw `status` (busy|waiting|idle)
  waitingFor: string|null,
  state: 'working'|'idle'|'waiting'|'done'|'failed'   // display state
}
```

Display-state rules (first match wins):
1. rawState `failed` → `failed`
2. rawStatus `waiting` or rawState `blocked` → `waiting`
3. rawStatus `busy` or rawState `working` → `working`
4. rawState `done` or `stopped` → `done`
5. rawStatus `idle` → `idle`
6. otherwise → `idle`

Unknown string values are kept in raw* but do not crash. Non-object entries are dropped.

## (a) src/core/normalize.js
- `normalizeSession(raw) -> Session|null`
- `parseAgentsOutput(stdout: string) -> { sessions: Session[], error: string|null }`
  - Accepts a JSON array, or an object with a `sessions`/`agents` array. Tolerates leading
    junk lines before the JSON (find first `[`/`{`). Empty output → `{sessions:[], error:null}`.
  - Bad JSON → `{ sessions: [], error: 'Could not parse ...' }`. Never throws.
  - Sessions sorted: waiting, working, failed, idle, done; then startedAt desc.

## (a) src/core/poller.js
- `createPoller({ command='claude', args=['agents','--json','--all'], intervalMs=3000, timeoutMs=10000, exec?, onResult })`
  - `exec(command, args, {timeoutMs}) -> Promise<{stdout, stderr, code}>` injectable (default uses `child_process.execFile`, `windowsHide: true`, `shell` on win32 so `claude.cmd` resolves).
  - `onResult({ ok: boolean, sessions: Session[], error: string|null, at: number })`
  - returns `{ start(), stop(), pollNow() -> Promise<result> }`. No overlapping polls.
  - On error (spawn fail, non-zero exit, timeout, parse error) calls onResult with ok:false and keeps polling.

- Optional `gate` (below) is asked before each scheduled tick; while it is quiet the command is not run and
  `onQuiet(at)` is called instead. `start()` and `pollNow()` always run the command.
- On Windows a native `claude.exe` found by `resolveCommand.js` is started directly; a `.cmd` shim goes through a shell.

## src/core/activity.js
- `readActivity(dir?) -> Map<source, stamp>` — mtime/size of `sessions/<pid>.json` (plus whether the pid is alive)
  and `jobs/<id>/state.json` under `CLAUDE_CONFIG_DIR` or `~/.claude`. File contents are never read.
- `createActivityGate({ read?, maxQuietMs = 30000, now? }) -> { isQuiet(), begin(), end(result) }`
  - Quiet only if the last poll succeeded, every listed session has a backing file, no stamp changed since
    that poll began, and it is less than `maxQuietMs` old. A list that got shorter is polled once more first.
  - These files are internal to Claude Code. If they move or change, the app polls every tick as before.

## (a) src/core/changes.js
- `createChangeDetector() -> { update(sessions) -> Alert[], reset() }`
  - First `update` only primes: returns `[]` (no alerts for old sessions at startup).
  - Later: alert when a known session's display state changes TO `done`, `failed` or `waiting`,
    or `working` → `idle`. A session first seen after priming: alert only if it appears already
    in `failed`/`waiting`? **No** — new sessions never alert on first sight; they only prime.
  - Each (key, state) transition alerts once: no repeat until the session leaves that state and re-enters.
  - Sessions missing from one poll are remembered for 3 polls so a flaky poll does not re-alert.
- `Alert = { id: string, key, name, from, to, kind: 'done'|'failed'|'waiting'|'idle', message: string, at: number }`
  - `message` examples: "finished its turn", "failed", "needs input: permission prompt", "went idle".

## (a) src/core/subagents.js
- `createSubagentStore({ ttlMs = 10*60*1000 }) -> { handleEvent(payload) -> boolean, list() -> Subagent[], prune(now) }`
- `Subagent = { agentId, agentType, sessionId, status: 'running'|'stopped', startedAt, stoppedAt|null, lastMessage|null }`
  - payload is the raw hook JSON (`hook_event_name` SubagentStart/SubagentStop, `session_id`, `agent_id`, `agent_type`, `last_assistant_message`). Invalid → false.
  - stopped entries are pruned after ttlMs.

## (a) src/core/hookServer.js
- `createHookServer({ port = 47821, host = '127.0.0.1', onEvent }) -> { start() -> Promise<{port}>, stop() -> Promise }`
  - Always binds `127.0.0.1` (ignore other hosts). `POST /hooks/subagent` with JSON body (max 1 MB)
    → `onEvent(payload)`, responds `204`. Bad JSON → 400. Other paths → 404. `GET /health` → 200 `ok`.
  - Rejects requests whose `Host` header is not `127.0.0.1:<port>` / `localhost:<port>` (DNS rebinding).

## (a) src/core/demo.js
- `createDemo({ intervalMs = 2500, onResult })` → `{ start(), stop() }`; emits the same `onResult` shape as the poller with ~6 fake sessions that cycle so every display state appears and transitions happen (so alerts fire). Also `demoSubagentEvents()` generator or an `onSubagentEvent` option emitting fake SubagentStart/Stop payloads.

## (c) src/shared/avatar.js (UMD, global `AgentPeekAvatar`)
- `avatarSvg(seed: string, { size = 96, state = 'idle' } = {}) -> string` — a complete `<svg>` string.
  Deterministic for a seed. Original creature design (not any existing character). Includes
  class names `avatar avatar--<state>` on the root so CSS can animate it; parts with classes
  `avatar-body`, `avatar-eyes`, `avatar-fin`/`avatar-tail` for animations.
- `avatarPalette(seed) -> { body, accent, eye }` — colours, deterministic.
- `hashSeed(str) -> uint32`.

## Assets (c)
- `assets/logo.svg` — ghost peeking from behind a terminal window. Original.
- `assets/icon.png` (256×256), `assets/tray.png` (32×32), `assets/tray@2x.png`, `assets/icon.ico` if possible.
  PNG renders produced by `scripts/render-icons.js` (run with Electron).

## (b) Renderer ↔ main (preload API, `window.agentPeek`)
- `onSessions(cb)` — cb({ ok, sessions, error, at, demo: boolean })
- `onChecked(cb)` — cb(at) when a check found nothing new; the renderer only moves the clock and ages
- `onSubagents(cb)` — cb(Subagent[])
- `onAlert(cb)` — cb(Alert)  → renderer shows in-app pop-up and plays chime unless muted.
- `onSettings(cb)` — cb({ muted }) when mute is changed from the tray menu.
- `getSettings() -> Promise<{ muted: boolean, demo: boolean, hookPort: number|null }>`
- `setMuted(bool) -> Promise<boolean>`
- Closing the window destroys it and its renderer process. On reopening, main replays the last good result,
  the latest result and the subagents. Alerts raised meanwhile play the chime through a short-lived hidden
  window (`chime.html`).
- `motion.js` owns every endless CSS animation: it pauses them and steps them at 30 fps, or 15 fps when all of
  them last 5 s or longer. One-shot animations (toasts) are left to the browser.
- Main shows the desktop `Notification` (skipped when muted).

The renderer loads `../shared/avatar.js` via `<script>` before `renderer.js`. CSP: `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`.
