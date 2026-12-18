const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readActivity } = require('../src/core/activity');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-peek-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'sessions'));
  fs.mkdirSync(path.join(dir, 'jobs', 'ab12'), { recursive: true });
  return dir;
}

test('reads session and job files, ignoring everything else', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'sessions', '42.json'), '{}');
  fs.writeFileSync(path.join(dir, 'sessions', '42.abc.key'), 'x');
  fs.writeFileSync(path.join(dir, 'jobs', 'ab12', 'state.json'), '{}');
  fs.writeFileSync(path.join(dir, 'jobs', 'pins.json'), '[]');
  assert.deepEqual([...readActivity(dir, () => true).keys()].sort(), ['job:ab12', 'pid:42']);
});

test('a rewritten file and a dead process both change the stamp', (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, 'sessions', '42.json');
  fs.writeFileSync(file, '{}');
  const before = readActivity(dir, () => true).get('pid:42');
  assert.equal(readActivity(dir, () => true).get('pid:42'), before);
  assert.notEqual(readActivity(dir, () => false).get('pid:42'), before);
  fs.writeFileSync(file, '{"status":"idle"}');
  assert.notEqual(readActivity(dir, () => true).get('pid:42'), before);
});

test('a missing folder gives an empty map', () => {
  assert.equal(readActivity(path.join(os.tmpdir(), 'agent-peek-does-not-exist')).size, 0);
});

const { createActivityGate } = require('../src/core/activity');

function gateSetup(marks = { 'pid:1': 'a' }) {
  const env = { marks, t: 0 };
  env.gate = createActivityGate({ read: () => new Map(Object.entries(env.marks)), maxQuietMs: 30_000, now: () => env.t });
  env.poll = (sessions, ok = true) => { env.gate.begin(); env.gate.end({ ok, sessions }); };
  return env;
}
const live = (pid) => ({ pid, shortId: null });
const job = (shortId) => ({ pid: null, shortId });

test('gate is not quiet before the first poll, quiet after it', () => {
  const env = gateSetup();
  assert.equal(env.gate.isQuiet(), false);
  env.poll([live(1)]);
  assert.equal(env.gate.isQuiet(), true);
});

test('any changed, added or removed mark ends the quiet', () => {
  for (const marks of [{ 'pid:1': 'b' }, { 'pid:1': 'a', 'job:x': 'a' }, {}]) {
    const env = gateSetup();
    env.poll([live(1)]);
    env.marks = marks;
    assert.equal(env.gate.isQuiet(), false);
  }
});

test('a change made while the poll runs is not missed', () => {
  const env = gateSetup();
  env.gate.begin();
  env.marks = { 'pid:1': 'b' };
  env.gate.end({ ok: true, sessions: [live(1)] });
  assert.equal(env.gate.isQuiet(), false);
});

test('a session without a backing file keeps normal polling', () => {
  const env = gateSetup({ 'pid:1': 'a', 'job:x': 'a' });
  env.poll([live(1), job('x')]);
  assert.equal(env.gate.isQuiet(), true);
  env.poll([live(1), job('y')]);
  assert.equal(env.gate.isQuiet(), false);
});

test('failed polls and shrinking lists are polled again', () => {
  const env = gateSetup({ 'pid:1': 'a', 'pid:2': 'a' });
  env.poll([], false);
  assert.equal(env.gate.isQuiet(), false);
  env.poll([live(1), live(2)]);
  env.poll([live(1)]);
  assert.equal(env.gate.isQuiet(), false);
  env.poll([live(1)]);
  assert.equal(env.gate.isQuiet(), true);
});

test('quiet expires so the app always re-checks eventually', () => {
  const env = gateSetup();
  env.poll([live(1)]);
  env.t = 30_000;
  assert.equal(env.gate.isQuiet(), false);
});
