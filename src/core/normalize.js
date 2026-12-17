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

module.exports = { normalizeSession, displayState };
