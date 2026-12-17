'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../src/core/demo');
const { createChangeDetector } = require('../src/core/changes');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STATES = ['working', 'idle', 'waiting', 'done', 'failed'];
const timers = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;

// Run the demo fast until every state was seen and alerts fired (or 3 s elapsed).
async function runDemo() {
  const results = [];
  const d = demo.createDemo({ intervalMs: 5, onResult: (r) => results.push(r) });
  const before = timers();
  d.start();
  const seen = new Set();
  const detector = createChangeDetector();
  const alerts = [];
  for (let i = 0; i < 300; i++) {
    await sleep(10);
    if (results.length) for (const s of results[results.length - 1].sessions) seen.add(s.state);
    if (STATES.every((s) => seen.has(s)) && results.length > 40) break;
  }
  d.stop();
  for (const r of results) alerts.push(...detector.update(r.sessions));
  return { d, results, seen, alerts, before };
}

test('demo emits poller-shaped results with ~6 sessions', async () => {
  const { results } = await runDemo();
  assert.ok(results.length > 0, 'no results emitted');
  for (const r of results) {
    assert.equal(r.ok, true);
    assert.equal(r.error, null);
    assert.equal(typeof r.at, 'number');
    assert.ok(r.sessions.length >= 5 && r.sessions.length <= 8, `got ${r.sessions.length}`);
    for (const s of r.sessions) {
      assert.equal(typeof s.key, 'string');
      assert.ok(STATES.includes(s.state), s.state);
    }
    assert.equal(new Set(r.sessions.map((s) => s.key)).size, r.sessions.length, 'duplicate keys');
  }
});

test('every display state appears and transitions produce alerts of every kind', async () => {
  const { seen, alerts } = await runDemo();
  assert.deepEqual([...seen].sort(), [...STATES].sort());
  const kinds = new Set(alerts.map((a) => a.kind));
  for (const k of ['done', 'failed', 'waiting', 'idle']) assert.ok(kinds.has(k), `no ${k} alert`);
});

test('stop() halts emissions and leaves no timers', async () => {
  const { results, before } = await runDemo();
  const n = results.length;
  await sleep(50);
  assert.equal(results.length, n, 'emitted after stop()');
  assert.ok(timers() <= before, 'timers left behind');
});

test('start() twice does not double the rate; stop() before start() is safe', async () => {
  const results = [];
  const d = demo.createDemo({ intervalMs: 20, onResult: (r) => results.push(r) });
  assert.doesNotThrow(() => d.stop());
  d.start();
  d.start();
  await sleep(110);
  d.stop();
  assert.ok(results.length <= 8, `too many results: ${results.length}`);
});

test('fake subagent events are valid hook payloads', async (t) => {
  const { createSubagentStore } = require('../src/core/subagents');
  const store = createSubagentStore({});
  let events = [];
  if (typeof demo.demoSubagentEvents === 'function') {
    const it = demo.demoSubagentEvents();
    for (let i = 0; i < 10; i++) { const { value, done } = it.next(); if (done) break; events.push(value); }
  } else {
    const d = demo.createDemo({ intervalMs: 5, onResult() {}, onSubagentEvent: (e) => events.push(e) });
    d.start();
    await sleep(300);
    d.stop();
  }
  if (!events.length) return t.skip('demo exposes no subagent events');
  for (const e of events) assert.equal(store.handleEvent(e), true, JSON.stringify(e));
  const names = new Set(events.map((e) => e.hook_event_name));
  assert.ok(names.has('SubagentStart'));
});
