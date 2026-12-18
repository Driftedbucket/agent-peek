'use strict';

const fs = require('fs');
const path = require('path');

// Full path of a native Windows executable on PATH, or null when the command resolves to
// something only a shell can run (npm's `claude.cmd` shim) or to nothing.
function findNativeExe(command, { env = process.env, exists = fs.existsSync } = {}) {
  if (/[\\/]/.test(command)) return /\.exe$/i.test(command) && exists(command) ? command : null;
  const PATH = env.PATH || env.Path || '';
  for (const raw of PATH.split(';')) {
    const dir = raw.trim().replace(/^"|"$/g, '');
    if (!dir) continue;
    const base = path.win32.join(dir, command);
    // Same precedence as cmd.exe's default PATHEXT, so both routes run the same program.
    if (exists(`${base}.com`)) return null;
    if (exists(`${base}.exe`)) return `${base}.exe`;
    if (exists(`${base}.bat`) || exists(`${base}.cmd`)) return null;
  }
  return null;
}

module.exports = { findNativeExe };
