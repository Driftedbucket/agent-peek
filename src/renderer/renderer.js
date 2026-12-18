(() => {
  'use strict';
  const api = window.agentPeek;
  const View = window.AgentPeekView;
  const $ = (id) => document.getElementById(id);
  const list = $('sessions');
  const tiles = new Map(); // session.key -> { el, state, refs }
  let lastAt = null;
  let lastSessions = [];
  let lastSubagents = [];

  // Writing the same text again still invalidates layout, so only write differences.
  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function setTitle(el, title) {
    if (el.title !== title) el.title = title;
  }

  // toLocaleTimeString builds a new formatter on every call; keep one.
  const clockFormat = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const clock = (ms) => clockFormat.format(ms);

  function avatarMarkup(seed, state) {
    const A = window.AgentPeekAvatar;
    if (A && typeof A.avatarSvg === 'function') {
      try { return A.avatarSvg(seed, { size: 72, state }); } catch (_) { /* fall through */ }
    }
    return `<svg class="avatar avatar--${state}" viewBox="0 0 72 72" width="72" height="72" aria-hidden="true">` +
      '<circle class="avatar-body" cx="36" cy="36" r="26" fill="#4cc9f0"/>' +
      '<g class="avatar-eyes" fill="#03101c"><circle cx="28" cy="32" r="4"/><circle cx="44" cy="32" r="4"/></g></svg>';
  }

  function createTile(s) {
    const el = document.createElement('li');
    el.className = 'tile';
    el.dataset.key = s.key;
    el.innerHTML =
      '<div class="creature"><div class="avatar-wrap"></div><span class="check" aria-hidden="true">✓</span></div>' +
      '<div class="info">' +
        '<div class="row"><h3 class="name"></h3><span class="pill"></span></div>' +
        '<p class="meta"><span class="cwd"></span><span class="kind"></span><span class="age"></span></p>' +
        '<p class="waiting-for"></p>' +
      '</div>' +
      '<ul class="subagents"></ul>';
    const q = (sel) => el.querySelector(sel);
    return {
      el,
      state: null,
      refs: {
        avatar: q('.avatar-wrap'), name: q('.name'), pill: q('.pill'), cwd: q('.cwd'),
        kind: q('.kind'), age: q('.age'), waitingFor: q('.waiting-for'), subagents: q('.subagents'),
      },
    };
  }

  function updateTile(t, s, now) {
    const r = t.refs;
    if (t.state !== s.state) {
      if (t.state) t.el.classList.remove(`tile--${t.state}`);
      t.el.classList.add(`tile--${s.state}`);
      r.avatar.innerHTML = avatarMarkup(s.sessionId || s.key, s.state);
      r.pill.textContent = View.stateLabel(s.state);
      t.state = s.state;
    }
    setText(r.name, s.name);
    setTitle(r.name, s.name);
    setText(r.cwd, View.shortPath(s.cwd) || '—');
    setTitle(r.cwd, s.cwd || '');
    setText(r.kind, s.kind);
    setText(r.age, View.formatAge(s.startedAt, now));
    setText(r.waitingFor, s.waitingFor || '');
    r.waitingFor.hidden = !s.waitingFor;
  }

  function renderSessions(sessions) {
    const now = Date.now();
    const seen = new Set();
    sessions.forEach((s, i) => {
      seen.add(s.key);
      let t = tiles.get(s.key);
      if (!t) { t = createTile(s); tiles.set(s.key, t); }
      updateTile(t, s, now);
      // Only move nodes that are out of place so running animations are not restarted.
      if (list.children[i] !== t.el) list.insertBefore(t.el, list.children[i] || null);
    });
    for (const [key, t] of tiles) {
      if (!seen.has(key)) { t.el.remove(); tiles.delete(key); }
    }
  }

  // Rebuild a subagent list only when its content changed, so bubble animations keep running.
  function fillSubagents(ul, agents) {
    const sig = agents.map((a) => `${a.agentId}:${a.status}`).join('|');
    if (ul.dataset.sig === sig) return;
    ul.dataset.sig = sig;
    ul.replaceChildren(...agents.map((a) => {
      const li = document.createElement('li');
      li.className = `sub sub--${a.status === 'running' ? 'running' : 'stopped'}`;
      li.title = a.lastMessage || '';
      li.innerHTML = '<span class="sub-fish" aria-hidden="true"></span><span class="sub-type"></span><span class="sub-status"></span>';
      li.children[1].textContent = a.agentType || 'subagent';
      li.children[2].textContent = a.status === 'running' ? 'running' : 'stopped';
      return li;
    }));
  }

  function renderSubagents() {
    const { bySession, orphans } = View.groupSubagents(lastSessions, lastSubagents);
    for (const [key, t] of tiles) {
      const agents = bySession[key] || [];
      fillSubagents(t.refs.subagents, agents);
      t.refs.subagents.hidden = agents.length === 0;
    }
    const section = $('orphans');
    section.hidden = orphans.length === 0;
    fillSubagents(section.querySelector('.subagents'), orphans);
  }

  function renderStatus(res) {
    const status = $('status');
    const n = res.sessions.length;
    status.classList.toggle('ok', res.ok);
    status.classList.toggle('error', !res.ok);
    $('tank').classList.toggle('stale', !res.ok && tiles.size > 0);
    $('demo-badge').hidden = !res.demo;
    if (res.ok) {
      lastAt = res.at;
      $('status-text').textContent = `${n} session${n === 1 ? '' : 's'} · updated ${clock(res.at)}`;
    } else {
      $('status-text').textContent = `Error: ${res.error || 'poll failed'}` +
        (lastAt ? ` · showing data from ${clock(lastAt)}` : '');
    }
  }

  // A check that found nothing new: move the clock and the ages, leave everything else alone.
  function onChecked(at) {
    const now = Date.now();
    for (const s of lastSessions) {
      const t = tiles.get(s.key);
      if (t) setText(t.refs.age, View.formatAge(s.startedAt, now));
    }
    renderStatus({ ok: true, sessions: lastSessions, at, demo: false });
  }

  const shownAlerts = new Set();
  const TOAST_MS = 6000;

  // Returns false for a repeated alert id so callers can skip the chime too.
  function showToast(alert) {
    if (!alert || !alert.id || shownAlerts.has(alert.id)) return false;
    shownAlerts.add(alert.id);
    // Repeats only ever arrive close together; don't remember every alert for weeks.
    if (shownAlerts.size > 100) shownAlerts.delete(shownAlerts.values().next().value);
    const el = document.createElement('div');
    el.className = `toast toast--${alert.kind || 'idle'}`;
    el.innerHTML = '<strong></strong><span></span>';
    el.firstChild.textContent = alert.name || 'Session';
    el.lastChild.textContent = alert.message || alert.to || '';
    const dismiss = () => {
      clearTimeout(timer);
      el.classList.add('toast--out');
      setTimeout(() => el.remove(), 250);
    };
    const timer = setTimeout(dismiss, TOAST_MS);
    el.addEventListener('click', dismiss);
    $('toasts').prepend(el);
    return true;
  }

  function onSessions(res) {
    res = res || {};
    const sessions = Array.isArray(res.sessions) ? res.sessions : [];
    const r = { ok: !!res.ok, sessions, error: res.error || null, at: res.at || Date.now(), demo: !!res.demo };
    // On a failed poll keep the last known sessions on screen (marked stale).
    if (r.ok) {
      lastSessions = sessions;
      renderSessions(sessions);
      renderSubagents();
    }
    renderStatus(r);
    $('empty').hidden = tiles.size > 0 || !r.ok;
  }

  if (window.AgentPeekMotion) window.AgentPeekMotion.attach(document);

  if (!api) {
    $('status-text').textContent = 'Preload bridge missing';
    return;
  }
  api.onSessions(onSessions);
  if (typeof api.onChecked === 'function') api.onChecked(onChecked);
  let muted = false;
  const muteBtn = $('mute');

  function applyMuted(value) {
    muted = !!value;
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.title = muted ? 'Unmute alerts' : 'Mute alerts';
    muteBtn.querySelector('.mute-label').textContent = muted ? 'Muted' : 'Sound on';
  }

  muteBtn.addEventListener('click', async () => {
    const want = !muted;
    applyMuted(want);
    try { applyMuted(await api.setMuted(want)); } catch (_) { applyMuted(!want); }
  });

  api.getSettings().then((s) => {
    applyMuted(s && s.muted);
    if (s && s.demo) $('demo-badge').hidden = false;
  }).catch(() => {});
  if (typeof api.onSettings === 'function') api.onSettings((s) => s && applyMuted(s.muted));

  api.onAlert((alert) => {
    if (showToast(alert) && !muted && window.AgentPeekChime) window.AgentPeekChime.play();
  });
  api.onSubagents((list) => {
    lastSubagents = Array.isArray(list) ? list : [];
    renderSubagents();
  });
})();
