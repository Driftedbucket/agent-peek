'use strict';

const { normalizeSession, compareSessions } = require('./normalize');

// One letter per tick; the script loops. Interactive sessions use `status`,
// background ones use `state`, mirroring real `claude agents --json` output.
//   W working  I idle  Q waiting  D done  F failed
const AGENTS = [
  { id: 'demo-reef', name: 'Refactor auth module', kind: 'interactive', script: 'WWQQWWII' },
  { id: 'demo-kelp', name: 'Write release notes', kind: 'background', script: 'DDWWWWDD' },
  { id: 'demo-coral', name: 'Flaky integration tests', kind: 'background', script: 'WFFFWWWW' },
  { id: 'demo-tide', name: 'Docs review', kind: 'interactive', script: 'IIIWWIII' },
  { id: 'demo-shoal', name: 'Migrate database', kind: 'background', script: 'QQWWQQQQ' },
  { id: 'demo-drift', name: 'Lint cleanup', kind: 'background', script: 'WWWDDDDD' },
];

const WAITING_FOR = ['permission prompt', 'input needed', 'sandbox request'];
const SUBAGENT_TYPES = ['Explore', 'general-purpose', 'Plan', ''];

function rawFor(agent, letter, tick, baseTime, index) {
  const raw = {
    id: agent.id.slice(5, 13),
    sessionId: `${agent.id}-0000-4000-8000-${String(index).padStart(12, '0')}`,
    name: agent.name,
    cwd: `C:\\demo\\${agent.id.slice(5)}`,
    kind: agent.kind,
    startedAt: baseTime - (index + 1) * 7 * 60 * 1000,
  };
  if (agent.kind === 'interactive') {
    raw.pid = 40000 + index;
    raw.status = { W: 'busy', I: 'idle', Q: 'waiting' }[letter] || 'idle';
  } else {
    raw.state = { W: 'working', Q: 'blocked', D: 'done', F: 'failed' }[letter] || 'stopped';
  }
  if (letter === 'Q') raw.waitingFor = WAITING_FOR[(tick + index) % WAITING_FOR.length];
  return raw;
}

function snapshot(tick, baseTime = 0) {
  return AGENTS.map((a, i) => normalizeSession(rawFor(a, a.script[tick % a.script.length], tick, baseTime, i)))
    .sort(compareSessions);
}

// Every 3rd tick a subagent starts on the first session; it stops 2 ticks later.
function subagentEventsAt(tick) {
  const events = [];
  const session = `${AGENTS[0].id}-0000-4000-8000-000000000000`;
  const make = (n, hook_event_name) => ({
    session_id: session,
    cwd: 'C:\\demo\\reef',
    transcript_path: '',
    hook_event_name,
    agent_id: `demo-sub-${n}`,
    agent_type: SUBAGENT_TYPES[n % SUBAGENT_TYPES.length],
  });
  if (tick % 3 === 0) events.push(make(tick / 3, 'SubagentStart'));
  if (tick >= 2 && (tick - 2) % 3 === 0) {
    events.push({ ...make((tick - 2) / 3, 'SubagentStop'), stop_hook_active: false, last_assistant_message: 'Demo subagent finished.' });
  }
  return events;
}

function createDemo({ intervalMs = 2500, onResult = () => {}, onSubagentEvent = () => {}, now = Date.now } = {}) {
  let tick = 0;
  let timer = null;
  const baseTime = now();

  function step() {
    const result = { ok: true, sessions: snapshot(tick, baseTime), error: null, at: now() };
    const events = subagentEventsAt(tick);
    tick += 1;
    onResult(result);
    for (const e of events) onSubagentEvent(e);
    return result;
  }

  return {
    start() {
      if (timer) return;
      step();
      timer = setInterval(step, intervalMs);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    step,
  };
}

module.exports = { createDemo, snapshot, subagentEventsAt, DEMO_AGENTS: AGENTS };
