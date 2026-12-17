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

  var STATES = ['working', 'idle', 'waiting', 'done', 'failed'];

  function f(n) { return String(Math.round(n * 10) / 10); }

  // Smooth closed path through n points around an ellipse with seeded radial wobble
  // (Catmull-Rom converted to cubic Beziers).
  function blobPath(cx, cy, rx, ry, wobble, r, n) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 - Math.PI / 2;
      var k = 1 + (r() * 2 - 1) * wobble;
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    var d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
    for (var j = 0; j < n; j++) {
      var p0 = pts[(j - 1 + n) % n], p1 = pts[j], p2 = pts[(j + 1) % n], p3 = pts[(j + 2) % n];
      d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' +
        f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' +
        f(p2[0]) + ' ' + f(p2[1]);
    }
    return d + 'Z';
  }

  // Each shape returns { body: pathD, eyeY, eyeGap, eyeR, mouthY }.
  var SHAPES = {
    blob: function (r) {
      return { body: blobPath(50, 56, 30, 27, 0.06, r, 8), eyeY: 50, eyeGap: 11, eyeR: 6, mouthY: 63 };
    },
    bean: function (r) {
      return { body: blobPath(50, 54, 23, 32, 0.05, r, 8), eyeY: 44, eyeGap: 8.5, eyeR: 5.5, mouthY: 55 };
    },
    jelly: function (r) {
      // Dome with a scalloped skirt.
      var n = 4 + Math.floor(r() * 3), w = 60 / n, d = 'M20 60C18 22 82 22 80 60';
      for (var i = 0; i < n; i++) d += 'q' + f(-w / 2) + ' ' + f(6 + r() * 3) + ' ' + f(-w) + ' 0';
      return { body: d + 'Z', eyeY: 46, eyeGap: 10, eyeR: 5.5, mouthY: 55, skirtY: 62 };
    },
    fish: function (r) {
      return { body: blobPath(46, 54, 32, 22, 0.04, r, 8), eyeY: 50, eyeGap: 10, eyeR: 6, mouthY: 61, cx: 46, fish: true };
    },
    newt: function (r) {
      return { body: blobPath(50, 56, 33, 23, 0.04, r, 10), eyeY: 51, eyeGap: 14, eyeR: 5, mouthY: 61, gills: true };
    },
    puff: function (r) {
      return { body: blobPath(50, 54, 27, 27, 0.03, r, 10), eyeY: 49, eyeGap: 10, eyeR: 6.5, mouthY: 62, spikes: true };
    }
  };
  var SHAPE_NAMES = Object.keys(SHAPES);

  // Appendages drawn behind the body: fins, tails, tentacles, gills, spikes, antennae.
  function appendages(c, pal, r) {
    var out = '', i;
    var acc = ' fill="' + pal.accent + '"';
    if (c.fish) {
      out += '<path class="avatar-tail" d="M74 54L94 ' + f(38 + r() * 4) + 'Q88 54 94 ' + f(66 + r() * 4) + 'Z"' + acc + '/>' +
        '<path class="avatar-fin avatar-fin--top" d="M36 35Q' + f(46 + r() * 8) + ' ' + f(18 + r() * 6) + ' 60 34Z"' + acc + '/>';
    } else if (c.skirtY) {
      var n = 3 + Math.floor(r() * 3);
      out += '<g class="avatar-tail" fill="none" stroke="' + pal.accent + '" stroke-width="3" stroke-linecap="round">';
      for (i = 0; i < n; i++) {
        var x = 30 + (40 / (n - 1)) * i, len = 18 + r() * 10;
        out += '<path d="M' + f(x) + ' ' + c.skirtY + 'q4 ' + f(len / 3) + ' 0 ' + f(len * 2 / 3) + 't0 ' + f(len / 3) + '"/>';
      }
      out += '</g>';
    } else if (c.gills) {
      [-1, 1].forEach(function (side) {
        out += '<g class="avatar-fin avatar-fin--' + (side < 0 ? 'left' : 'right') + '" fill="none" stroke="' + pal.accent + '" stroke-width="3.5" stroke-linecap="round">';
        for (i = 0; i < 3; i++) {
          var ang = (-35 + i * 28) * Math.PI / 180, len = 13 + r() * 5;
          var x0 = 50 + side * 28, y0 = 48 + i * 4;
          out += '<path d="M' + f(x0) + ' ' + f(y0) + 'L' + f(x0 + side * Math.cos(ang) * len) + ' ' + f(y0 + Math.sin(ang) * len) + '"/>';
        }
        out += '</g>';
      });
    } else if (c.spikes) {
      out += '<g class="avatar-fin" fill="' + pal.shade + '">';
      for (i = 0; i < 12; i++) {
        var a = (i / 12) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        out += '<path d="M' + f(50 + ca * 24 - sa * 4) + ' ' + f(54 + sa * 24 + ca * 4) + 'L' + f(50 + ca * 34) + ' ' + f(54 + sa * 34) +
          'L' + f(50 + ca * 24 + sa * 4) + ' ' + f(54 + sa * 24 - ca * 4) + 'Z"/>';
      }
      out += '</g>';
    } else {
      // Blob/bean: side fins, plus seeded antennae or a curly tail.
      var fy = c.mouthY + 2, spread = c.eyeGap * 2.6;
      [-1, 1].forEach(function (side) {
        out += '<ellipse class="avatar-fin avatar-fin--' + (side < 0 ? 'left' : 'right') + '" cx="' + f(50 + side * spread) + '" cy="' + f(fy) +
          '" rx="9" ry="5" transform="rotate(' + (side * 30) + ' ' + f(50 + side * spread) + ' ' + f(fy) + ')"' + acc + '/>';
      });
      var extra = r();
      if (extra < 0.5) {
        var top = c.eyeY - c.eyeR - 12;
        out += '<g class="avatar-antennae" stroke="' + pal.shade + '" stroke-width="2.5" stroke-linecap="round">' +
          '<path d="M44 ' + f(top + 10) + 'Q40 ' + f(top) + ' 36 ' + f(top - 6) + '" fill="none"/><path d="M56 ' + f(top + 10) + 'Q60 ' + f(top) + ' 64 ' + f(top - 6) + '" fill="none"/>' +
          '<circle cx="36" cy="' + f(top - 6) + '" r="3.5"' + acc + ' stroke="none"/><circle cx="64" cy="' + f(top - 6) + '" r="3.5"' + acc + ' stroke="none"/></g>';
      } else if (extra < 0.8) {
        out += '<path class="avatar-tail" d="M58 80q10 8 18 2q4 -4 0 -7" fill="none" stroke="' + pal.accent + '" stroke-width="4" stroke-linecap="round"/>';
      }
    }
    return out;
  }

  function eyes(c, pal) {
    var out = '';
    [-1, 1].forEach(function (side) {
      var x = (c.cx || 50) + side * c.eyeGap;
      out += '<circle cx="' + f(x) + '" cy="' + f(c.eyeY) + '" r="' + f(c.eyeR) + '" fill="#fff"/>' +
        '<circle cx="' + f(x + 0.8) + '" cy="' + f(c.eyeY + 0.6) + '" r="' + f(c.eyeR * 0.6) + '" fill="' + pal.eye + '"/>' +
        '<circle cx="' + f(x + 2) + '" cy="' + f(c.eyeY - 1.4) + '" r="' + f(c.eyeR * 0.22) + '" fill="#fff"/>';
    });
    return out;
  }

  function avatarSvg(seed, opts) {
    opts = opts || {};
    var size = Number(opts.size);
    if (!isFinite(size) || size <= 0) size = 96;
    size = Math.min(Math.round(size), 1024);
    var state = STATES.indexOf(opts.state) >= 0 ? opts.state : 'idle';
    var h = hashSeed(seed);
    var r = prng(h);
    var pal = avatarPalette(seed);
    var uid = 'ap' + h.toString(36) + state.charAt(0) + state.length;
    var shapeName = SHAPE_NAMES[Math.floor(r() * SHAPE_NAMES.length)];
    var c = SHAPES[shapeName](r);

    return '<svg xmlns="http://www.w3.org/2000/svg" class="avatar avatar--' + state + ' avatar-shape--' + shapeName +
      '" viewBox="0 0 100 100" width="' + size + '" height="' + size + '" role="img" aria-label="' + shapeName + ' creature, ' + state + '">' +
      '<defs><radialGradient id="' + uid + '-g" cx="38%" cy="30%" r="75%">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="' + pal.body + '"/>' +
      '<stop offset="1" stop-color="' + pal.shade + '"/></radialGradient></defs>' +
      appendages(c, pal, r) +
      '<path class="avatar-body" d="' + c.body + '" fill="url(#' + uid + '-g)"/>' +
      '<g class="avatar-eyes">' + eyes(c, pal) + '</g>' +
      '<path class="avatar-mouth" d="M' + f((c.cx || 50) - 5) + ' ' + f(c.mouthY) + 'q5 4 10 0" fill="none" stroke="' + pal.eye + '" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  return { hashSeed: hashSeed, avatarPalette: avatarPalette, avatarSvg: avatarSvg, STATES: STATES, _prng: prng };
});
