// Browser preview only: fakes window.agentPeek when the Electron preload is absent.
(function () {
  if (window.agentPeek) return;
  const states = ['working', 'idle', 'waiting', 'done', 'failed'];
  const listeners = { sessions: [], subagents: [], alert: [], settings: [] };
  const emit = (type, v) => listeners[type].forEach((cb) => cb(v));
  const start = Date.now();
  let muted = false;
  let tick = 0;

  const sessions = states.map((state, i) => ({
    key: `dev-${i}`, sessionId: `dev-${i}`, shortId: null, name: `${state}-crab`,
    cwd: `C:\\Users\\dev\\projects\\${state}-repo`, kind: i % 2 ? 'background' : 'interactive',
    startedAt: start - (i + 1) * 7 * 60000, pid: 1000 + i, rawState: null, rawStatus: null,
    waitingFor: state === 'waiting' ? 'permission prompt' : null, state,
  }));

  setInterval(() => {
    tick++;
    if (tick % 7 === 0) {
      emit('sessions', { ok: false, sessions: [], error: 'claude: command timed out', at: Date.now(), demo: true });
      return;
    }
    if (tick % 3 === 0) {
      const s = sessions[tick % sessions.length];
      const from = s.state;
      s.state = states[(states.indexOf(from) + 1) % states.length];
      s.waitingFor = s.state === 'waiting' ? 'permission prompt' : null;
      if (s.state !== 'working') {
        emit('alert', { id: `${s.key}:${tick}`, key: s.key, name: s.name, from, to: s.state,
          kind: s.state, message: `is now ${s.state}`, at: Date.now() });
      }
    }
    emit('sessions', { ok: true, sessions: sessions.slice(), error: null, at: Date.now(), demo: true });
    emit('subagents', [
      { agentId: 'a1', agentType: 'Explore', sessionId: 'dev-0', status: 'running', startedAt: start, stoppedAt: null, lastMessage: null },
      { agentId: 'a2', agentType: 'Plan', sessionId: 'dev-0', status: tick % 4 < 2 ? 'running' : 'stopped', startedAt: start, stoppedAt: null, lastMessage: 'done planning' },
      { agentId: 'a3', agentType: 'general-purpose', sessionId: 'elsewhere', status: 'running', startedAt: start, stoppedAt: null, lastMessage: null },
    ]);
  }, 1500);

  window.agentPeek = {
    onSessions: (cb) => listeners.sessions.push(cb),
    onSubagents: (cb) => listeners.subagents.push(cb),
    onAlert: (cb) => listeners.alert.push(cb),
    onSettings: (cb) => listeners.settings.push(cb),
    getSettings: () => Promise.resolve({ muted, demo: true, hookPort: null }),
    setMuted: (v) => Promise.resolve((muted = !!v)),
  };
})();
