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

  return { hashSeed: hashSeed, _prng: prng };
});
