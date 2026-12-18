'use strict';

const MAX_MESSAGE = 500;
const MAX_AGENTS = 500;

function str(v) {
  return typeof v === 'string' ? v : null;
}

function createSubagentStore({ ttlMs = 10 * 60 * 1000, staleRunningMs = 2 * 60 * 60 * 1000, now = Date.now } = {}) {
  const agents = new Map(); // agentId -> Subagent

  function handleEvent(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const event = payload.hook_event_name;
    const agentId = str(payload.agent_id);
    if (!agentId || !str(payload.session_id) || (event !== 'SubagentStart' && event !== 'SubagentStop')) return false;
    const t = now();
    const existing = agents.get(agentId);
    const base = existing || {
      agentId,
      agentType: str(payload.agent_type) || 'subagent',
      sessionId: str(payload.session_id),
      status: 'running',
      startedAt: t,
      stoppedAt: null,
      lastMessage: null,
    };
    if (event === 'SubagentStart') {
      agents.set(agentId, { ...base, status: 'running', stoppedAt: null });
    } else {
      const msg = str(payload.last_assistant_message);
      agents.set(agentId, {
        ...base,
        status: 'stopped',
        stoppedAt: t,
        lastMessage: msg ? msg.slice(0, MAX_MESSAGE) : base.lastMessage,
      });
    }
    // Oldest first out, so a long day of subagents (or a misbehaving hook) cannot grow without limit.
    if (agents.size > MAX_AGENTS) agents.delete(agents.keys().next().value);
    return true;
  }

  // Returns true when something expired.
  function prune(at = now()) {
    const before = agents.size;
    for (const [id, a] of agents) {
      // Running entries whose SubagentStop never arrived (crashed session) expire too.
      const expired = a.status === 'stopped' ? at - a.stoppedAt >= ttlMs : at - a.startedAt >= staleRunningMs;
      if (expired) agents.delete(id);
    }
    return agents.size !== before;
  }

  function list() {
    prune();
    return [...agents.values()].map((a) => ({ ...a })).sort((a, b) => b.startedAt - a.startedAt);
  }

  return { handleEvent, list, prune };
}

module.exports = { createSubagentStore };
