<p align="center"><img src="assets/logo.svg" width="128" alt="agent-peek logo: a ghost peeking from behind a terminal window"></p>

# agent-peek

A small desktop aquarium for your Claude Code sessions. Every session becomes a floating
creature whose motion shows what it is doing, and you get a chime, a pop-up and a desktop
notification when one finishes, fails, or needs you.

- Checks for session changes every 3 seconds, and runs `claude agents --json --all` only when there are some.
- Five states, each with its own animation: **working**, **idle**, **waiting** (needs you), **done**, **failed**.
- Alerts on a change to done, failed or waiting, and on busy → idle. Each alert fires once, and
  sessions that already existed when the app started never alert.
- Mute button in the window and in the tray menu (remembered between runs).
- Subagents appear under their parent session through Claude Code's `SubagentStart` / `SubagentStop`
  hooks, which post to a server bound to `127.0.0.1` only.
- Demo mode with fake agents that cycles through every state.

![agent-peek in demo mode](assets/screenshot.png)

## Requirements

- Node.js 20+ and npm
- Claude Code on your `PATH` (`claude --version`); not needed for demo mode

## Install and run

```sh
git clone https://github.com/Driftedbucket/agent-peek.git
cd agent-peek
npm install
npm start        # live sessions
npm run demo     # fake agents, every state
npm test         # unit tests (Node's built-in runner)
```

Use `npm test` rather than `node --test tests/`: on Node 22+ the bare folder form fails.

The first `npm start` / `npm run demo` downloads the Electron binary (~110 MB), so it can take a
while on a slow connection. To fetch it up front run `npx install-electron --no`; set
`ELECTRON_MIRROR` to use a closer mirror.

### Windows installer

```sh
npm run dist     # builds dist/agent-peek Setup <version>.exe
```

The installer is unsigned, so Windows SmartScreen will warn on first run ("More info" → "Run anyway").
Installed copies start in live mode; to see the demo, run `agent-peek.exe --demo` from the install folder.

Closing the window hides agent-peek to the tray so alerts keep coming. Use **Quit** in the tray menu to exit.

## Showing subagents (hooks)

agent-peek listens on `http://127.0.0.1:47821/hooks/subagent`. To make Claude Code report
subagents there, add the `hooks` block from [`hooks.example.json`](hooks.example.json) to a
Claude Code settings file:

- all projects: `~/.claude/settings.json`
- one project: `.claude/settings.json` (shared) or `.claude/settings.local.json` (just you)

To try it without editing any settings file, pass the example for one run:
`claude --settings path/to/agent-peek/hooks.example.json`.

If the file already has a `"hooks"` key, merge the `SubagentStart` and `SubagentStop` entries
into it rather than replacing it. Start a new Claude Code session (or run `/hooks` to check they loaded).
When agent-peek is not running the hook fails quietly and Claude Code carries on.

To use another port, set `AGENT_PEEK_PORT` before starting the app and change the URLs to match.
If you use the Bash sandbox with network rules, allow `127.0.0.1`.

## How states are worked out

`claude agents --json` reports a `state` for background sessions (`working`, `blocked`, `done`,
`failed`, `stopped`) and a `status` while the process is alive (`busy`, `waiting`, `idle`).
agent-peek maps them, first match wins:

| Display | When |
|---|---|
| failed | `state` is `failed` |
| waiting | `status` is `waiting` or `state` is `blocked` |
| working | `status` is `busy` or `state` is `working` |
| done | `state` is `done` or `stopped` |
| idle | anything else (e.g. `status` is `idle`) |

## Icons

`assets/logo.svg` is the source. `node scripts/render-icons.js` (uses headless Chrome/Edge) or
`npx electron scripts/render-icons.js` regenerates `icon.png`, `tray.png`, `tray@2x.png` and `icon.ico`.

## Architecture

```mermaid
flowchart LR
  subgraph CC["Claude Code"]
    files[("~/.claude<br/>sessions/*.json<br/>jobs/*/state.json")]
    cli["claude agents --json --all"]
    hooks["SubagentStart / SubagentStop hooks"]
  end

  subgraph MAIN["Main process (always running)"]
    gate["activity gate<br/>stat files every 3 s"]
    poller["poller"]
    norm["normalize"]
    detect["change detector"]
    server["hook server<br/>127.0.0.1:47821"]
    store["subagent store"]
    main["main.js<br/>window, tray, settings"]
    notify["desktop notification"]
  end

  subgraph WIN["Window (exists only while open)"]
    preload["preload bridge"]
    ui["renderer<br/>tiles, pop-ups, chime"]
    motion["motion timer<br/>15 or 30 fps"]
    avatar["avatar generator"]
  end

  files -. "mtime, size, pid alive?" .-> gate
  gate -- "changed, or 30 s passed" --> poller
  poller -- runs --> cli
  cli -- JSON --> norm
  norm -- sessions --> detect
  norm -- sessions --> main
  detect -- alerts --> main
  main --> notify
  hooks -- "HTTP POST" --> server --> store --> main
  main <-- IPC --> preload <--> ui
  ui --> avatar
  ui --> motion
```

In demo mode `src/core/demo.js` replaces the gate, poller and hook server with scripted sessions.

## Resource use

Measured on an 8-thread AMD laptop (Windows 11, 60 Hz, two sessions), 30 s per run. CPU is percent of **one** core.

| | v0.1.0 | v0.2.0 |
|---|---|---|
| Window open, live | 86% | 19% |
| Window open, demo mode | 106% | 32% |
| Closed to tray | 0.5% | 0.3% |
| `claude` runs while nothing changes | 20 per minute (~7%) | 2 per minute (~0.7%) |
| Memory, window open (working set / private) | 549 / 283 MB | 403 / 212 MB |
| Memory, closed to tray (working set / private) | 482 / 197 MB | 277 / 107 MB |

Working set counts memory shared between processes more than once; private is the fairer figure.
Closing the window to the tray is the cheapest way to run it: alerts and the chime still work.
Measure your own machine with `powershell -File scripts/measure.ps1` (add `-Tray` or `-Demo`).

## Project layout

```
src/main/       Electron main process, preload, settings
src/core/       activity gate, polling, parsing, change detection, hook server, demo data
src/renderer/   the aquarium UI
src/shared/     seeded SVG avatar generator (also used by tests)
assets/         logo and icons
scripts/        icon rendering, resource measurement
tests/          node --test suites
```
