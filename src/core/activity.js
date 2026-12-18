'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

// `claude agents` starts a whole Claude Code process (~0.2 s of CPU) to report state that Claude
// Code also keeps in small files. Stat-ing those files says whether asking again can matter.
//   sessions/<pid>.json    one per live process
//   jobs/<id>/state.json   one per background session
function defaultDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function stamp(file) {
  try {
    const s = fs.statSync(file);
    return `${s.mtimeMs}:${s.size}`;
  } catch {
    return null;
  }
}

function names(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM'; // exists, but belongs to someone else
  }
}

// Map of source ("pid:123", "job:ab12") -> stamp. Any difference means something happened.
function readActivity(dir = defaultDir(), alive = isAlive) {
  const marks = new Map();
  for (const name of names(path.join(dir, 'sessions'))) {
    const m = /^(\d+)\.json$/.exec(name);
    if (!m) continue;
    const s = stamp(path.join(dir, 'sessions', name));
    // A killed session leaves its file behind, so a dead pid has to count as a change.
    if (s) marks.set(`pid:${m[1]}`, `${s}:${alive(Number(m[1]))}`);
  }
  for (const id of names(path.join(dir, 'jobs'))) {
    const s = stamp(path.join(dir, 'jobs', id, 'state.json'));
    if (s) marks.set(`job:${id}`, s);
  }
  return marks;
}

module.exports = { readActivity, defaultDir };
