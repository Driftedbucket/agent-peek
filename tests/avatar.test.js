'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { avatarSvg, avatarPalette, hashSeed } = require('../src/shared/avatar');

const STATES = ['working', 'idle', 'waiting', 'done', 'failed'];

test('hashSeed is a deterministic uint32', () => {
  for (const s of ['', 'a', 'session-123', '\u00e9\u{1F47B}']) {
    const h = hashSeed(s);
    assert.equal(h, hashSeed(s));
    assert.ok(Number.isInteger(h) && h >= 0 && h <= 0xffffffff, `${s} -> ${h}`);
  }
  assert.notEqual(hashSeed('a'), hashSeed('b'));
});

test('avatarPalette is deterministic and returns colours', () => {
  const p = avatarPalette('seed-1');
  assert.deepEqual(p, avatarPalette('seed-1'));
  for (const k of ['body', 'accent', 'eye']) assert.match(p[k], /^(#[0-9a-f]{3,8}|hsla?\(|rgba?\()/i, k);
});

test('avatarSvg is deterministic for a seed', () => {
  assert.equal(avatarSvg('abc', { state: 'working' }), avatarSvg('abc', { state: 'working' }));
});

test('different seeds give different avatars', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => `sess-${i}`);
  const svgs = new Set(seeds.map((s) => avatarSvg(s)));
  assert.equal(svgs.size, seeds.length);
});

test('output is a single well-formed-looking <svg> with the documented classes', () => {
  for (const state of STATES) {
    const svg = avatarSvg('x', { state, size: 64 });
    assert.match(svg, /^<svg[\s>]/);
    assert.match(svg, /<\/svg>$/);
    assert.equal(svg.match(/<svg[\s>]/g).length, 1);
    assert.match(svg, new RegExp(`class="avatar avatar--${state}[ "]`));
    assert.match(svg, /width="64"/);
    for (const part of ['avatar-body', 'avatar-eyes']) assert.ok(svg.includes(part), part);
    assert.ok(/avatar-(fin|tail)/.test(svg), 'fin or tail');
    assert.ok(!/NaN|undefined/.test(svg), 'no NaN/undefined in markup');
  }
});

test('default and unknown state fall back to idle; bad sizes fall back', () => {
  assert.match(avatarSvg('x'), /avatar--idle/);
  const evil = avatarSvg('x', { state: '"><script>alert(1)</script>', size: 'huge' });
  assert.match(evil, /avatar--idle/);
  assert.ok(!evil.includes('<script'));
  assert.match(evil, /width="96"/);
});

test('seed text never appears raw in the output', () => {
  for (const seed of ['<script>alert(1)</script>', '" onload="x', 'unique-seed-marker-42']) {
    const svg = avatarSvg(seed);
    assert.ok(!svg.includes(seed), seed);
    assert.ok(!svg.includes('<script'), seed);
  }
});

test('non-string seeds do not throw', () => {
  for (const seed of [undefined, null, 42, {}]) assert.doesNotThrow(() => avatarSvg(seed));
});
