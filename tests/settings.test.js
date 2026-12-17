'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSettings } = require('../src/main/settings');

const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-peek-settings-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('defaults to unmuted when no file exists', (t) => {
  assert.equal(createSettings(path.join(tmp(t), 'missing')).get('muted'), false);
});

test('set() persists across instances', (t) => {
  const dir = tmp(t);
  createSettings(dir).set('muted', true);
  assert.equal(createSettings(dir).get('muted'), true);
});

test('corrupt or non-object file falls back to defaults', (t) => {
  const dir = tmp(t);
  for (const body of ['{oops', 'null', '42']) {
    fs.writeFileSync(path.join(dir, 'settings.json'), body);
    assert.equal(createSettings(dir).get('muted'), false, body);
  }
});
