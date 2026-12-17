'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { stateLabel, formatAge, shortPath, groupSubagents } = require('../src/renderer/view-helpers');

test('stateLabel covers every display state and unknowns', () => {
  for (const s of ['working', 'idle', 'waiting', 'done', 'failed']) assert.ok(stateLabel(s).length > 0, s);
  assert.equal(stateLabel('nope'), 'Unknown');
  assert.equal(stateLabel(undefined), 'Unknown');
});

test('formatAge buckets', () => {
  const now = 10_000_000_000;
  assert.equal(formatAge(now - 42_000, now), '42s');
  assert.equal(formatAge(now - 5 * 60_000, now), '5m');
  assert.equal(formatAge(now - (3 * 60 + 12) * 60_000, now), '3h 12m');
  assert.equal(formatAge(now - 3 * 3_600_000, now), '3h');
  assert.equal(formatAge(now - 2 * 86_400_000, now), '2d');
  assert.equal(formatAge(now + 5_000, now), '0s', 'clock skew clamps to 0');
  assert.equal(formatAge(null, now), '');
  assert.equal(formatAge(NaN, now), '');
});

test('shortPath handles POSIX, Windows and junk', () => {
  assert.equal(shortPath('/home/me/proj/'), 'proj');
  assert.equal(shortPath('C:\\Users\\me\\repo'), 'repo');
  assert.equal(shortPath(''), '');
  assert.equal(shortPath(null), '');
});

test('groupSubagents attaches by sessionId and collects orphans', () => {
  const sessions = [{ key: 'k1', sessionId: 's1' }, { key: 'pid:3', sessionId: null }, null];
  const subs = [{ agentId: 'a', sessionId: 's1' }, { agentId: 'b', sessionId: 'gone' }, { agentId: 'c', sessionId: null }, null];
  const { bySession, orphans } = groupSubagents(sessions, subs);
  assert.deepEqual(bySession.k1.map((a) => a.agentId), ['a']);
  assert.deepEqual(orphans.map((a) => a.agentId), ['b', 'c']);
  assert.doesNotThrow(() => groupSubagents(undefined, undefined));
});
