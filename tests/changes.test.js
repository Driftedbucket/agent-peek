'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createChangeDetector } = require('../src/core/changes');

const s = (key, state, extra = {}) => ({ key, name: key, state, ...extra });

function primed(sessions) {
  const d = createChangeDetector();
  assert.deepEqual(d.update(sessions), []);
  return d;
}

test('first update only primes, even for alert-worthy states', () => {
  const d = createChangeDetector();
  assert.deepEqual(d.update([s('a', 'done'), s('b', 'failed'), s('c', 'waiting')]), []);
});

test('alerts on change to done, failed and waiting', () => {
  for (const to of ['done', 'failed', 'waiting']) {
    const d = primed([s('a', 'working')]);
    const alerts = d.update([s('a', to)]);
    assert.equal(alerts.length, 1, to);
    const a = alerts[0];
    assert.equal(a.key, 'a');
    assert.equal(a.name, 'a');
    assert.equal(a.from, 'working');
    assert.equal(a.to, to);
    assert.equal(a.kind, to);
    assert.equal(typeof a.id, 'string');
    assert.ok(a.message.length > 0);
    assert.equal(typeof a.at, 'number');
  }
});

test('working -> idle alerts with kind idle; other moves to idle do not', () => {
  const d = primed([s('a', 'working'), s('b', 'waiting')]);
  const alerts = d.update([s('a', 'idle'), s('b', 'idle')]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].key, 'a');
  assert.equal(alerts[0].kind, 'idle');
});

test('moves to working never alert', () => {
  const d = primed([s('a', 'idle'), s('b', 'waiting')]);
  assert.deepEqual(d.update([s('a', 'working'), s('b', 'working')]), []);
});

test('waiting alert message mentions waitingFor', () => {
  const d = primed([s('a', 'working')]);
  const [a] = d.update([s('a', 'waiting', { waitingFor: 'permission prompt' })]);
  assert.match(a.message, /permission prompt/);
});

test('no repeats while a session stays in the state', () => {
  const d = primed([s('a', 'working')]);
  assert.equal(d.update([s('a', 'done')]).length, 1);
  assert.equal(d.update([s('a', 'done')]).length, 0);
  assert.equal(d.update([s('a', 'done')]).length, 0);
});

test('leaving and re-entering a state alerts again with a new id', () => {
  const d = primed([s('a', 'working')]);
  const [first] = d.update([s('a', 'waiting')]);
  d.update([s('a', 'working')]);
  const [second] = d.update([s('a', 'waiting')]);
  assert.ok(second);
  assert.notEqual(first.id, second.id);
});

test('new sessions never alert on first sight, but do on later changes', () => {
  const d = primed([]);
  assert.deepEqual(d.update([s('n', 'failed'), s('m', 'waiting')]), []);
  assert.equal(d.update([s('n', 'working'), s('m', 'done')]).length, 1);
});

test('a session missing for one poll does not re-alert when it returns', () => {
  const d = primed([s('a', 'working')]);
  assert.equal(d.update([s('a', 'done')]).length, 1);
  assert.deepEqual(d.update([]), []);
  assert.deepEqual(d.update([s('a', 'done')]), []);
});

test('a session missing for two polls is still remembered', () => {
  const d = primed([s('a', 'waiting')]);
  d.update([]);
  d.update([]);
  assert.deepEqual(d.update([s('a', 'waiting')]), []);
});

test('a session gone longer than the grace period is forgotten (no alert on return)', () => {
  const d = primed([s('a', 'working')]);
  for (let i = 0; i < 5; i++) d.update([]);
  assert.deepEqual(d.update([s('a', 'done')]), []);
});

test('reset() makes the next update prime again', () => {
  const d = primed([s('a', 'working')]);
  d.reset();
  assert.deepEqual(d.update([s('a', 'done')]), []);
  assert.deepEqual(d.update([s('a', 'done')]), []);
});

test('tolerates junk in the session list', () => {
  const d = createChangeDetector();
  assert.doesNotThrow(() => d.update([null, s('a', 'working')]));
  assert.doesNotThrow(() => d.update(undefined));
});
