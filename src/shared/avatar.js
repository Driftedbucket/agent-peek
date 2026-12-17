/* agent-peek avatar generator: deterministic, original SVG sea creatures.
 * UMD: require('./avatar') in Node, global AgentPeekAvatar in the browser. No deps. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgentPeekAvatar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // FNV-1a 32-bit hash of a string -> uint32.
  function hashSeed(str) {
    var s = String(str == null ? '' : str);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  // mulberry32 PRNG: returns a function yielding floats in [0, 1).
  function prng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hsl(h, s, l) {
    return 'hsl(' + Math.round(h % 360) + ',' + Math.round(s) + '%,' + Math.round(l) + '%)';
  }

  // Deterministic colours: body hue from the seed, accent offset 140-220deg around the wheel.
  function avatarPalette(seed) {
    var r = prng(hashSeed(seed) ^ 0x9e3779b9);
    var hue = Math.floor(r() * 360);
    var sat = 62 + r() * 22;
    var accentHue = hue + 140 + r() * 80;
    return {
      body: hsl(hue, sat, 62 + r() * 8),
      shade: hsl(hue, sat, 44),
      accent: hsl(accentHue, 75, 66),
      eye: hsl(hue + 200, 45, 16)
    };
  }

  return { hashSeed: hashSeed, avatarPalette: avatarPalette, _prng: prng };
});
