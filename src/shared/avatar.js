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

  function escapeXml(v) {
    return String(v).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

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

  // Seeded surface pattern, clipped to the body outline.
  function pattern(c, pal, r, clipId) {
    var kind = Math.floor(r() * 4), cx = c.cx || 50, out = '', i;
    if (kind === 0) return '';
    out = '<g class="avatar-pattern" clip-path="url(#' + clipId + ')" fill="' + pal.accent + '" opacity=".45">';
    if (kind === 1) {
      for (i = 0; i < 6; i++) {
        var a = r() * Math.PI * 2, d = 12 + r() * 14;
        out += '<circle cx="' + f(cx + Math.cos(a) * d) + '" cy="' + f(56 + Math.sin(a) * d * 0.8) + '" r="' + f(2 + r() * 3) + '"/>';
      }
    } else if (kind === 2) {
      var w = 4 + r() * 3;
      out = out.replace('opacity=".45"', 'opacity=".28"');
      for (i = -2; i <= 2; i++) out += '<rect x="' + f(cx + i * w * 2.6 - w / 2) + '" y="20" width="' + f(w) + '" height="70" transform="rotate(12 50 55)"/>';
    } else {
      out += '<ellipse cx="' + f(cx) + '" cy="' + f(c.mouthY + 14) + '" rx="18" ry="11" fill="#fff" opacity=".7"/>';
    }
    return out + '</g>';
  }

  // Small top-right state marker: bubbles, "z", "!" bubble, sparkle or sweat drop.
  var BADGES = {
    working: '<g class="avatar-badge avatar-bubbles" fill="none" stroke="#bfefff" stroke-width="1.6"><circle cx="82" cy="24" r="4"/><circle cx="88" cy="12" r="2.6"/></g>',
    idle: '<path class="avatar-badge" d="M79 12h7l-7 8h7" fill="none" stroke="#bfefff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    waiting: '<g class="avatar-badge"><path d="M82 5a11 11 0 1 1-8.6 17.9L70 26l1.6-5.2A11 11 0 0 1 82 5z" fill="#fff"/>' +
      '<path d="M82 10v7" stroke="#e8590c" stroke-width="3" stroke-linecap="round"/><circle cx="82" cy="21.5" r="1.7" fill="#e8590c"/></g>',
    done: '<path class="avatar-badge" d="M83 6l2.2 6.3 6.3 2.2-6.3 2.2L83 23l-2.2-6.3-6.3-2.2 6.3-2.2z" fill="#ffd43b"/>',
    failed: '<path class="avatar-badge" d="M82 8q6 8 6 12a6 6 0 0 1-12 0q0-4 6-12z" fill="#74c0fc"/>'
  };

  // Eyes and mouth vary by state: open (working), lidded (idle), wide with brows (waiting),
  // happy arcs (done), crosses (failed). eyeStyle 'dot' skips the white sclera.
  function face(c, pal, state, eyeStyle) {
    var out = '<g class="avatar-eyes">', cx = c.cx || 50, er = c.eyeR;
    var line = ' fill="none" stroke="' + pal.eye + '" stroke-width="2.4" stroke-linecap="round"';
    [-1, 1].forEach(function (side) {
      var x = cx + side * c.eyeGap, y = c.eyeY;
      if (state === 'done') {
        out += '<path d="M' + f(x - er * 0.8) + ' ' + f(y + 1) + 'q' + f(er * 0.8) + ' ' + f(-er * 1.2) + ' ' + f(er * 1.6) + ' 0"' + line + '/>';
      } else if (state === 'failed') {
        var k = er * 0.6;
        out += '<path d="M' + f(x - k) + ' ' + f(y - k) + 'l' + f(2 * k) + ' ' + f(2 * k) + 'm0 ' + f(-2 * k) + 'l' + f(-2 * k) + ' ' + f(2 * k) + '"' + line + '/>';
      } else {
        var rr = state === 'waiting' ? er * 1.15 : er;
        if (eyeStyle === 'dot') {
          out += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(rr * 0.62) + '" fill="' + pal.eye + '"/>';
        } else {
          out += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(rr) + '" fill="#fff"/>' +
            '<circle cx="' + f(x + 0.8) + '" cy="' + f(y + 0.6) + '" r="' + f(rr * 0.58) + '" fill="' + pal.eye + '"/>';
        }
        out += '<circle cx="' + f(x + rr * 0.3) + '" cy="' + f(y - rr * 0.3) + '" r="' + f(rr * 0.22) + '" fill="#fff"/>';
        if (state === 'idle') {
          // Sleepy lid over the top of the eye.
          out += '<path d="M' + f(x - rr - 0.5) + ' ' + f(y - 0.5) + 'a' + f(rr + 0.5) + ' ' + f(rr + 0.5) + ' 0 0 1 ' + f(2 * rr + 1) + ' 0Z" fill="' + pal.shade + '"/>';
        } else if (state === 'waiting') {
          out += '<path d="M' + f(x - rr) + ' ' + f(y - rr - 5 + side) + 'l' + f(2 * rr) + ' ' + f(-side * 2) + '"' + line + '/>';
        }
      }
    });
    out += '</g>';
    var my = c.mouthY, mx = cx - 5, mouth;
    if (state === 'done') mouth = 'M' + f(mx - 1) + ' ' + f(my) + 'q6 7 12 0';
    else if (state === 'failed') mouth = 'M' + f(mx) + ' ' + f(my + 3) + 'q2.5 -3 5 0t5 0';
    else if (state === 'waiting') return out + '<ellipse class="avatar-mouth" cx="' + f(cx) + '" cy="' + f(my + 1) + '" rx="2.6" ry="3.2" fill="' + pal.eye + '"/>';
    else if (state === 'idle') mouth = 'M' + f(mx + 1) + ' ' + f(my + 1) + 'q4 2 8 0';
    else mouth = 'M' + f(mx) + ' ' + f(my) + 'q5 4 10 0';
    return out + '<path class="avatar-mouth" d="' + mouth + '"' + line + '/>';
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
    var eyeStyle = r() < 0.7 ? 'round' : 'dot';
    // The seed is never written into the markup; ids come from its hash, the label is escaped.
    var label = escapeXml((opts.label ? String(opts.label).slice(0, 120) + ': ' : '') + state + ' ' + shapeName + ' creature');

    return '<svg xmlns="http://www.w3.org/2000/svg" class="avatar avatar--' + state + ' avatar-shape--' + shapeName +
      '" viewBox="0 0 100 100" width="' + size + '" height="' + size + '" role="img" focusable="false" aria-label="' + label + '">' +
      '<defs><radialGradient id="' + uid + '-g" cx="38%" cy="30%" r="75%">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="' + pal.body + '"/>' +
      '<stop offset="1" stop-color="' + pal.shade + '"/></radialGradient>' +
      '<clipPath id="' + uid + '-c"><path d="' + c.body + '"/></clipPath></defs>' +
      appendages(c, pal, r) +
      '<path class="avatar-body" d="' + c.body + '" fill="url(#' + uid + '-g)"/>' +
      pattern(c, pal, r, uid + '-c') +
      face(c, pal, state, eyeStyle) +
      BADGES[state] +
      '</svg>';
  }

  return { hashSeed: hashSeed, avatarPalette: avatarPalette, avatarSvg: avatarSvg, STATES: STATES, escapeXml: escapeXml, _prng: prng };
});
