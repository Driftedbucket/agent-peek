'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPoller } = require('../src/core/poller');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (stdout) => async () => ({ stdout, stderr: '', code: 0 });

function make(exec, extra = {}) {
  const results = [];
  const p = createPoller({ exec, intervalMs: 20, onResult: (r) => results.push(r), ...extra });
  return { p, results };
}

test('passes command, args and timeout to exec', async () => {
  let seen;
  const { p } = make(async (c, a, o) => { seen = [c, a, o]; return { stdout: '[]', stderr: '', code: 0 }; },
    { timeoutMs: 1234 });
  await p.pollNow();
  assert.equal(seen[0], 'claude');
  assert.deepEqual(seen[1], ['agents', '--json', '--all']);
  assert.equal(seen[2].timeoutMs, 1234);
});

test('success yields ok result with normalized sessions', async () => {
  const { p, results } = make(ok('[{"sessionId":"a","state":"working"}]'));
  const r = await p.pollNow();
  assert.equal(r.ok, true);
  assert.equal(r.error, null);
  assert.equal(r.sessions[0].key, 'a');
  assert.equal(r.sessions[0].state, 'working');
  assert.equal(typeof r.at, 'number');
  assert.deepEqual(results, [r]);
});

test('non-zero exit is reported as ok:false', async () => {
  const { p } = make(async () => ({ stdout: '', stderr: 'boom', code: 1 }));
  const r = await p.pollNow();
  assert.equal(r.ok, false);
  assert.ok(r.error);
  assert.deepEqual(r.sessions, []);
});

test('thrown or rejected exec is reported, never thrown', async () => {
  for (const exec of [async () => { throw new Error('spawn ENOENT'); }, () => { throw new Error('sync'); }]) {
    const { p } = make(exec);
    const r = await p.pollNow();
    assert.equal(r.ok, false);
    assert.ok(r.error);
  }
});

test('parse errors are reported as ok:false', async () => {
  const { p } = make(ok('{garbage'));
  const r = await p.pollNow();
  assert.equal(r.ok, false);
  assert.ok(r.error);
});

test('an exec that never settles times out', async () => {
  const { p } = make(() => new Promise(() => {}), { timeoutMs: 30 });
  const r = await Promise.race([p.pollNow(), sleep(1000).then(() => 'hung')]);
  assert.notEqual(r, 'hung', 'pollNow hung past timeoutMs');
  assert.equal(r.ok, false);
});

test('keeps polling after an error', async () => {
  let n = 0;
  const { p, results } = make(async () => {
    n++;
    if (n === 1) throw new Error('first fails');
    return { stdout: '[]', stderr: '', code: 0 };
  });
  p.start();
  await sleep(120);
  p.stop();
  assert.ok(results.length >= 2, `only ${results.length} results`);
  assert.equal(results[0].ok, false);
  assert.ok(results.some((r) => r.ok));
});

test('no overlapping polls', async () => {
  let running = 0, maxRunning = 0, calls = 0;
  const { p } = make(async () => {
    calls++;
    running++; maxRunning = Math.max(maxRunning, running);
    await sleep(60);
    running--;
    return { stdout: '[]', stderr: '', code: 0 };
  }, { intervalMs: 5 });
  p.start();
  await Promise.all([p.pollNow(), p.pollNow()]);
  await sleep(150);
  p.stop();
  await sleep(80);
  assert.equal(maxRunning, 1);
  assert.ok(calls >= 1);
});

test('stop() stops polling', async () => {
  let calls = 0;
  const { p } = make(async () => { calls++; return { stdout: '[]', stderr: '', code: 0 }; });
  p.start();
  await sleep(70);
  p.stop();
  await sleep(10);
  const after = calls;
  await sleep(100);
  assert.equal(calls, after);
  assert.ok(after >= 1);
});

test('a quiet gate skips the command and reports the check instead', async () => {
  let execs = 0;
  let quiet = false;
  let checks = 0;
  const results = [];
  const gate = { begin() {}, end() {}, isQuiet: () => quiet };
  const poller = createPoller({
    intervalMs: 5,
    gate,
    exec: async () => { execs++; quiet = true; return { stdout: '[]', stderr: '', code: 0 }; },
    onResult: (r) => results.push(r),
    onQuiet: () => { if (++checks === 3) quiet = false; },
  });
  poller.start();
  while (execs < 2) await new Promise((r) => setTimeout(r, 5));
  poller.stop();
  assert.equal(checks >= 3, true);
  assert.equal(execs, 2);
  assert.equal(results.length, 2);
});
