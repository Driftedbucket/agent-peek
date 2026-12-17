'use strict';

function alertFor(from, to, session) {
  if (to === 'done') return { kind: 'done', message: 'finished its turn' };
  if (to === 'failed') return { kind: 'failed', message: 'failed' };
  if (to === 'waiting') {
    return { kind: 'waiting', message: session.waitingFor ? `needs input: ${session.waitingFor}` : 'needs input' };
  }
  if (from === 'working' && to === 'idle') return { kind: 'idle', message: 'went idle' };
  return null;
}

const MISSING_GRACE_POLLS = 3;

function createChangeDetector({ graceUpdates = MISSING_GRACE_POLLS } = {}) {
  let known = new Map(); // key -> { state, missing }
  let primed = false;
  let seq = 0;

  function update(sessions) {
    const list = Array.isArray(sessions) ? sessions.filter((s) => s && s.key) : [];
    const alerts = [];
    const at = Date.now();
    const next = new Map();
    for (const s of list) {
      const entry = known.get(s.key);
      const prev = entry && entry.state;
      next.set(s.key, { state: s.state, missing: 0 });
      if (!primed || prev === undefined || prev === s.state) continue;
      const a = alertFor(prev, s.state, s);
      if (a) alerts.push({ id: `${s.key}:${s.state}:${++seq}`, key: s.key, name: s.name, from: prev, to: s.state, ...a, at });
    }
    // Remember sessions absent from this poll for a few polls so a flaky
    // poll does not make them look new (or re-alert) when they come back.
    for (const [key, entry] of known) {
      if (!next.has(key) && entry.missing < graceUpdates) next.set(key, { state: entry.state, missing: entry.missing + 1 });
    }
    known = next;
    primed = true;
    return alerts;
  }

  function reset() {
    known = new Map();
    primed = false;
  }

  return { update, reset };
}

module.exports = { createChangeDetector };
