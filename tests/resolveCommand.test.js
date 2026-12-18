const test = require('node:test');
const assert = require('node:assert');
const { findNativeExe } = require('../src/core/resolveCommand');

const find = (files, PATH = 'C:\\a;"C:\\b c"') => findNativeExe('claude', { env: { PATH }, exists: (f) => files.includes(f) });

test('finds an .exe on PATH, including quoted folders', () => {
  assert.equal(find(['C:\\b c\\claude.exe']), 'C:\\b c\\claude.exe');
});

test('an earlier .cmd shim wins, so the shell route is used', () => {
  assert.equal(find(['C:\\a\\claude.cmd', 'C:\\b c\\claude.exe']), null);
});

test('.exe beats .cmd in the same folder', () => {
  assert.equal(find(['C:\\a\\claude.cmd', 'C:\\a\\claude.exe']), 'C:\\a\\claude.exe');
});

test('nothing found gives null', () => {
  assert.equal(find([]), null);
  assert.equal(findNativeExe('claude', { env: {}, exists: () => true }), null);
});
