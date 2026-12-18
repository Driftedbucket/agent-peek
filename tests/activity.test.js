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
