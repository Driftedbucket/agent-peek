'use strict';

const KINDS = new Set(['interactive', 'background']);

function str(v) {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function num(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function basename(p) {
  const parts = p.split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : null;
}

function displayState(rawState, rawStatus) {
  rawState = rawState && rawState.toLowerCase();
  rawStatus = rawStatus && rawStatus.toLowerCase();
  if (rawState === 'failed') return 'failed';
  if (rawStatus === 'waiting' || rawState === 'blocked') return 'waiting';
  if (rawStatus === 'busy' || rawState === 'working') return 'working';
  if (rawState === 'done' || rawState === 'stopped') return 'done';
  return 'idle';
}

function normalizeSession(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const sessionId = str(raw.sessionId);
  const shortId = str(raw.id);
  const cwd = str(raw.cwd) || '';
  const startedAt = num(raw.startedAt);
  const pid = num(raw.pid);
  const rawState = str(raw.state);
  const rawStatus = str(raw.status);
  const kind = KINDS.has(raw.kind) ? raw.kind : 'unknown';
  const key = sessionId || shortId || (pid !== null ? `pid:${pid}` : `cwd:${cwd}:${startedAt}`);
  return {
    key,
    sessionId,
    shortId,
    name: str(raw.name) || (cwd && basename(cwd)) || 'session',
    cwd,
    kind,
    startedAt,
    pid,
    rawState,
    rawStatus,
    waitingFor: str(raw.waitingFor),
    state: displayState(rawState, rawStatus),
  };
}

function extractJson(text) {
  const start = text.search(/[[{]/);
  if (start < 0) throw new Error('no JSON found');
  const body = text.slice(start).trim();
  try {
    return JSON.parse(body);
  } catch (err) {
    // Tolerate trailing junk after the JSON value.
    const end = Math.max(body.lastIndexOf(']'), body.lastIndexOf('}'));
    if (end < 0) throw err;
    return JSON.parse(body.slice(0, end + 1));
  }
}

const STATE_ORDER = { waiting: 0, working: 1, failed: 2, idle: 3, done: 4 };

function compareSessions(a, b) {
  return STATE_ORDER[a.state] - STATE_ORDER[b.state] || (b.startedAt || 0) - (a.startedAt || 0);
}

function parseAgentsOutput(stdout) {
  const text = typeof stdout === 'string' ? stdout.trim() : '';
  if (!text) return { sessions: [], error: null };
  let data;
  try {
    data = extractJson(text);
  } catch (err) {
    return { sessions: [], error: `Could not parse claude agents output: ${err.message}` };
  }
  let list = data;
  if (!Array.isArray(list) && list && typeof list === 'object') list = list.sessions || list.agents;
  if (!Array.isArray(list)) {
    return { sessions: [], error: 'Could not parse claude agents output: expected a list of sessions' };
  }
  const seen = new Set();
  const sessions = [];
  for (const raw of list) {
    const s = normalizeSession(raw);
    if (!s) continue;
    // Entries with no id at all get a synthetic `cwd:` key; keep them apart instead of merging.
    if (s.key.startsWith('cwd:')) {
      let n = 2;
      const base = s.key;
      while (seen.has(s.key)) s.key = `${base}#${n++}`;
    }
    if (seen.has(s.key)) continue;
    seen.add(s.key);
    sessions.push(s);
  }
  sessions.sort(compareSessions);
  return { sessions, error: null };
}

module.exports = { normalizeSession, displayState, parseAgentsOutput, compareSessions };
