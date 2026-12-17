(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgentPeekView = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LABELS = {
    working: 'Working',
    idle: 'Idle',
    waiting: 'Needs you',
    done: 'Done',
    failed: 'Failed',
  };

  function stateLabel(state) {
    return LABELS[state] || 'Unknown';
  }

  // Compact age like "42s", "5m", "3h 12m", "2d". Empty string when unknown.
  function formatAge(startedAt, now = Date.now()) {
    if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return '';
    const s = Math.max(0, Math.floor((now - startedAt) / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
    return `${Math.floor(h / 24)}d`;
  }

  // Last path segment of a POSIX or Windows path.
  function shortPath(p) {
    if (typeof p !== 'string' || !p) return '';
    const parts = p.replace(/[\\/]+$/, '').split(/[\\/]/);
    return parts[parts.length - 1] || p;
  }

  // Attach subagents to their parent session by sessionId.
  // Returns { bySession: { [sessionKey]: Subagent[] }, orphans: Subagent[] }.
  function groupSubagents(sessions, subagents) {
    const keyById = new Map();
    for (const s of sessions || []) if (s && s.sessionId) keyById.set(s.sessionId, s.key);
    const bySession = {};
    const orphans = [];
    for (const a of subagents || []) {
      if (!a) continue;
      const key = keyById.get(a.sessionId);
      if (key) (bySession[key] = bySession[key] || []).push(a);
      else orphans.push(a);
    }
    return { bySession, orphans };
  }

  return { stateLabel, formatAge, shortPath, groupSubagents };
});
