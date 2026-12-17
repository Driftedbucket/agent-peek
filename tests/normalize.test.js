'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSession } = require('../src/core/normalize');

const n = (raw) => normalizeSession(raw);

test('display-state rules, first match wins', () => {
  const cases = [
    [{ state: 'failed', status: 'busy' }, 'failed'],
    [{ state: 'failed', status: 'waiting' }, 'failed'],
    [{ status: 'waiting', state: 'working' }, 'waiting'],
    [{ state: 'blocked' }, 'waiting'],
    [{ state: 'blocked', status: 'busy' }, 'waiting'],
    [{ status: 'busy', state: 'done' }, 'working'],
    [{ state: 'working' }, 'working'],
    [{ state: 'working', status: 'idle' }, 'working'],
    [{ state: 'done' }, 'done'],
    [{ state: 'stopped' }, 'done'],
    [{ state: 'done', status: 'idle' }, 'done'],
    [{ status: 'idle' }, 'idle'],
    [{}, 'idle'],
    [{ state: 'exploded', status: 'confused' }, 'idle'],
  ];
  for (const [raw, want] of cases) {
    assert.equal(n({ sessionId: 's', ...raw }).state, want, JSON.stringify(raw));
  }
});

test('unknown string values are kept in raw fields', () => {
  const s = n({ sessionId: 's', state: 'exploded', status: 'confused' });
  assert.equal(s.rawState, 'exploded');
  assert.equal(s.rawStatus, 'confused');
});

test('non-object entries are dropped', () => {
  for (const v of [null, undefined, 42, 'str', true, [1, 2]]) {
    assert.equal(n(v), null, String(v));
  }
});

test('missing fields get documented defaults', () => {
  const s = n({ sessionId: 'abc' });
  assert.equal(s.key, 'abc');
  assert.equal(s.sessionId, 'abc');
  assert.equal(s.shortId, null);
  assert.equal(s.name, 'session');
  assert.equal(s.cwd, '');
  assert.equal(s.kind, 'unknown');
  assert.equal(s.startedAt, null);
  assert.equal(s.pid, null);
  assert.equal(s.rawState, null);
  assert.equal(s.rawStatus, null);
  assert.equal(s.waitingFor, null);
  assert.equal(s.state, 'idle');
});

test('wrong types do not crash and fall back to defaults', () => {
  const s = n({ sessionId: 'x', name: 5, cwd: {}, pid: 'abc', startedAt: 'not a date',
    state: 7, status: ['busy'], kind: 3, waitingFor: {} });
  assert.ok(s);
  assert.equal(typeof s.name, 'string');
  assert.equal(s.cwd, '');
  assert.equal(s.pid, null);
  assert.equal(s.startedAt, null);
  assert.equal(s.state, 'idle');
  assert.ok(['interactive', 'background', 'unknown'].includes(s.kind));
});

test('key fallbacks: sessionId > id > pid > cwd+startedAt', () => {
  assert.equal(n({ sessionId: 'S', id: 'I', pid: 9 }).key, 'S');
  assert.equal(n({ id: 'I', pid: 9 }).key, 'I');
  assert.equal(n({ id: 'I' }).shortId, 'I');
  assert.equal(n({ pid: 9, cwd: '/a' }).key, 'pid:9');
  const k = n({ cwd: '/a', startedAt: 1000 }).key;
  assert.ok(k.startsWith('cwd:/a:'), k);
});

test('keys differ for different sessions', () => {
  const keys = [{ sessionId: 'a' }, { id: 'b' }, { pid: 1 }, { cwd: '/x', startedAt: 1 }, { cwd: '/x', startedAt: 2 }]
    .map((r) => n(r).key);
  assert.equal(new Set(keys).size, keys.length);
});

test('name falls back to cwd basename (POSIX and Windows paths)', () => {
  assert.equal(n({ sessionId: 'a', name: 'mine', cwd: '/x/y' }).name, 'mine');
  assert.equal(n({ sessionId: 'a', cwd: '/home/me/proj' }).name, 'proj');
  assert.equal(n({ sessionId: 'a', cwd: '/home/me/proj/' }).name, 'proj');
  assert.equal(n({ sessionId: 'a', cwd: 'C:\\Users\\me\\agent-peek' }).name, 'agent-peek');
  assert.equal(n({ sessionId: 'a', cwd: 'C:\\Users\\me\\agent-peek\\' }).name, 'agent-peek');
  assert.equal(n({ sessionId: 'a', cwd: 'C:/Users/me/repo' }).name, 'repo');
  assert.equal(n({ sessionId: 'a', name: '', cwd: '/p/q' }).name, 'q');
});

test('valid fields are passed through', () => {
  const s = n({ sessionId: 's1', name: 'n', cwd: '/c', kind: 'background', pid: 42,
    startedAt: 1700000000000, state: 'blocked', waitingFor: 'permission prompt' });
  assert.equal(s.kind, 'background');
  assert.equal(s.pid, 42);
  assert.equal(s.startedAt, 1700000000000);
  assert.equal(s.waitingFor, 'permission prompt');
  assert.equal(s.state, 'waiting');
});
