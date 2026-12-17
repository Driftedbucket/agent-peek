'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseAgentsOutput } = require('../src/core/normalize');

const keys = (r) => r.sessions.map((s) => s.key);

test('accepts a JSON array', () => {
  const r = parseAgentsOutput(JSON.stringify([{ sessionId: 'a' }, { sessionId: 'b' }]));
  assert.equal(r.error, null);
  assert.deepEqual(keys(r).sort(), ['a', 'b']);
});

test('accepts {sessions:[...]} and {agents:[...]}', () => {
  assert.deepEqual(keys(parseAgentsOutput('{"sessions":[{"sessionId":"a"}]}')), ['a']);
  assert.deepEqual(keys(parseAgentsOutput('{"agents":[{"sessionId":"b"}]}')), ['b']);
});

test('tolerates junk lines before the JSON', () => {
  const r = parseAgentsOutput('Warning: update available\nsomething else\n[{"sessionId":"a"}]\n');
  assert.equal(r.error, null);
  assert.deepEqual(keys(r), ['a']);
});

test('empty or whitespace output is an empty list, not an error', () => {
  for (const s of ['', '   \n', '[]', '{"sessions":[]}']) {
    assert.deepEqual(parseAgentsOutput(s), { sessions: [], error: null }, JSON.stringify(s));
  }
});

test('invalid input never throws and reports an error', () => {
  for (const s of ['{not json', '[{"sessionId":', 'plain text only', '{"sessions": 5}', 'null', '42']) {
    let r;
    assert.doesNotThrow(() => { r = parseAgentsOutput(s); }, s);
    assert.ok(Array.isArray(r.sessions), s);
    assert.equal(r.sessions.length, 0, s);
  }
  const r = parseAgentsOutput('{not json');
  assert.match(r.error, /^Could not parse/);
});

test('non-string input does not throw', () => {
  for (const v of [undefined, null, 12, {}]) {
    assert.doesNotThrow(() => parseAgentsOutput(v));
  }
});

test('non-object entries inside the array are dropped', () => {
  const r = parseAgentsOutput('[null, 1, "x", {"sessionId":"a"}]');
  assert.deepEqual(keys(r), ['a']);
});

test('sorted by state order then startedAt desc', () => {
  const raw = [
    { sessionId: 'done', state: 'done', startedAt: 9 },
    { sessionId: 'idle', status: 'idle', startedAt: 9 },
    { sessionId: 'failed', state: 'failed', startedAt: 9 },
    { sessionId: 'work-old', state: 'working', startedAt: 1 },
    { sessionId: 'work-new', state: 'working', startedAt: 5 },
    { sessionId: 'wait', status: 'waiting', startedAt: 0 },
  ];
  assert.deepEqual(keys(parseAgentsOutput(JSON.stringify(raw))),
    ['wait', 'work-new', 'work-old', 'failed', 'idle', 'done']);
});

test('keys stay unique when entries lack every id', { todo: 'bug: key collision, see docs/REVIEW.md minor findings' }, () => {
  const r = parseAgentsOutput('[{"state":"working"},{"state":"done"}]');
  assert.equal(r.sessions.length, 2);
  assert.equal(new Set(r.sessions.map((s) => s.key)).size, 2);
});
