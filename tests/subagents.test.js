'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSubagentStore } = require('../src/core/subagents');

const ev = (name, extra = {}) => ({
  hook_event_name: name, session_id: 'sess-1', agent_id: 'ag-1', agent_type: 'Explore', ...extra,
});

test('SubagentStart adds a running entry', () => {
  const st = createSubagentStore({});
  assert.equal(st.handleEvent(ev('SubagentStart')), true);
  const [a] = st.list();
  assert.equal(a.agentId, 'ag-1');
  assert.equal(a.agentType, 'Explore');
  assert.equal(a.sessionId, 'sess-1');
  assert.equal(a.status, 'running');
  assert.equal(typeof a.startedAt, 'number');
  assert.equal(a.stoppedAt, null);
});

test('SubagentStop marks it stopped and keeps the last message', () => {
  const st = createSubagentStore({});
  st.handleEvent(ev('SubagentStart'));
  assert.equal(st.handleEvent(ev('SubagentStop', { last_assistant_message: 'all done' })), true);
  const all = st.list();
  assert.equal(all.length, 1);
  assert.equal(all[0].status, 'stopped');
  assert.equal(typeof all[0].stoppedAt, 'number');
  assert.equal(all[0].lastMessage, 'all done');
});

test('SubagentStop without a prior start is still recorded', () => {
  const st = createSubagentStore({});
  assert.equal(st.handleEvent(ev('SubagentStop')), true);
  assert.equal(st.list()[0].status, 'stopped');
});

test('repeated start for the same agent does not duplicate', () => {
  const st = createSubagentStore({});
  st.handleEvent(ev('SubagentStart'));
  st.handleEvent(ev('SubagentStart'));
  assert.equal(st.list().length, 1);
});

test('invalid payloads return false and change nothing', () => {
  const st = createSubagentStore({});
  const bad = [null, undefined, 'x', 42, [], {}, ev('PreToolUse'), ev('SubagentStart', { agent_id: undefined }),
    ev('SubagentStart', { agent_id: 5 })];
  for (const p of bad) assert.equal(st.handleEvent(p), false, JSON.stringify(p));
  assert.deepEqual(st.list(), []);
});

test('missing session_id is rejected', () => {
  const st = createSubagentStore({});
  assert.equal(st.handleEvent(ev('SubagentStart', { session_id: undefined })), false);
  assert.deepEqual(st.list(), []);
});

test('list() returns copies, not internal state', () => {
  const st = createSubagentStore({});
  st.handleEvent(ev('SubagentStart'));
  st.list()[0].status = 'hacked';
  assert.equal(st.list()[0].status, 'running');
});

test('prune removes stopped entries older than ttl, keeps running ones', () => {
  const st = createSubagentStore({ ttlMs: 1000 });
  st.handleEvent(ev('SubagentStart', { agent_id: 'run' }));
  st.handleEvent(ev('SubagentStart', { agent_id: 'stop' }));
  st.handleEvent(ev('SubagentStop', { agent_id: 'stop' }));
  const stoppedAt = st.list().find((a) => a.agentId === 'stop').stoppedAt;
  st.prune(stoppedAt + 500);
  assert.equal(st.list().length, 2);
  st.prune(stoppedAt + 1001);
  assert.deepEqual(st.list().map((a) => a.agentId), ['run']);
});

test('prune reports whether anything expired, and the store is bounded', () => {
  let t = 0;
  const store = createSubagentStore({ ttlMs: 1000, now: () => t });
  const event = (id, hook_event_name) => store.handleEvent({ hook_event_name, session_id: 's', agent_id: id });
  event('a', 'SubagentStart');
  event('a', 'SubagentStop');
  assert.equal(store.prune(500), false);
  assert.equal(store.prune(1000), true);
  for (let i = 0; i < 600; i++) event(`n${i}`, 'SubagentStart');
  const ids = store.list().map((a) => a.agentId);
  assert.equal(ids.length, 500);
  assert.ok(ids.includes('n599') && !ids.includes('n0'));
});
