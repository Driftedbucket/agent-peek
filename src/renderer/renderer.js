(() => {
  'use strict';
  const api = window.agentPeek;
  const View = window.AgentPeekView;
  const $ = (id) => document.getElementById(id);
  const list = $('sessions');
  const tiles = new Map(); // session.key -> { el, state, refs }
  let lastAt = null;

  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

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
    r.name.textContent = s.name;
    r.cwd.textContent = View.shortPath(s.cwd) || '—';
    r.cwd.title = s.cwd || '';
    r.kind.textContent = s.kind;
    r.age.textContent = View.formatAge(s.startedAt, now);
    r.waitingFor.textContent = s.waitingFor || '';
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

  function onSessions(res) {
    res = res || {};
    const sessions = Array.isArray(res.sessions) ? res.sessions : [];
    const r = { ok: !!res.ok, sessions, error: res.error || null, at: res.at || Date.now(), demo: !!res.demo };
    // On a failed poll keep the last known sessions on screen (marked stale).
    if (r.ok) renderSessions(sessions);
    renderStatus(r);
    $('empty').hidden = tiles.size > 0 || !r.ok;
  }

  if (!api) {
    $('status-text').textContent = 'Preload bridge missing';
    return;
  }
  api.onSessions(onSessions);
})();
