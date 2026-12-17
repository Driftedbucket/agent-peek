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

function createChangeDetector() {
  let known = new Map(); // key -> last display state
  let primed = false;
  let seq = 0;

  function update(sessions) {
    const list = Array.isArray(sessions) ? sessions.filter((s) => s && s.key) : [];
    const alerts = [];
    const at = Date.now();
    const next = new Map();
    for (const s of list) {
      const prev = known.get(s.key);
      next.set(s.key, s.state);
      if (!primed || prev === undefined || prev === s.state) continue;
      const a = alertFor(prev, s.state, s);
      if (a) alerts.push({ id: `${s.key}:${s.state}:${++seq}`, key: s.key, name: s.name, from: prev, to: s.state, ...a, at });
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
