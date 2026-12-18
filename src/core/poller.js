'use strict';

const { execFile } = require('child_process');
const { parseAgentsOutput } = require('./normalize');
const { findNativeExe } = require('./resolveCommand');

function quoteWin(arg) {
  return /^[\w.:\\/=-]+$/.test(arg) ? arg : `"${String(arg).replace(/"/g, '""')}"`;
}

function defaultExec(command, args, { timeoutMs }) {
  const win = process.platform === 'win32';
  // A native claude.exe is started directly. npm's .cmd shim needs a shell: pass one pre-quoted
  // command line (args are ours, not user input) to avoid Node's DEP0190.
  const exe = win ? findNativeExe(command) : command;
  const shell = !exe;
  const file = shell ? [command, ...args].map(quoteWin).join(' ') : exe;
  return new Promise((resolve) => {
    let timedOut = false;
    const child = execFile(
      file,
      shell ? [] : args,
      { windowsHide: true, shell, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => {
        clearTimeout(timer);
        if (timedOut || (err && typeof err.code !== 'number')) {
          // Spawn failure or timeout (killed): no usable exit code.
          const reason = timedOut ? `timed out after ${timeoutMs} ms` : err.message;
          resolve({ stdout: String(stdout || ''), stderr: String(stderr || reason), code: -1, error: reason });
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || ''), code: err ? err.code : 0 });
      }
    );
    // Our own timeout: on Windows, killing the cmd.exe shell would orphan `claude`, so kill the tree.
    const timer = setTimeout(() => {
      timedOut = true;
      if (win && child.pid) execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
      else child.kill();
    }, timeoutMs);
  });
}

function createPoller({
  command = 'claude',
  args = ['agents', '--json', '--all'],
  intervalMs = 3000,
  timeoutMs = 10000,
  exec = defaultExec,
  onResult = () => {},
  gate = null, // see activity.js; without one every tick polls
  onQuiet = () => {},
} = {}) {
  let timer = null;
  let running = false;
  let inFlight = null;

  async function runOnce() {
    let result;
    if (gate) gate.begin();
    try {
      // Guard against an exec that never settles (the default one times out itself).
      let guard;
      const timeout = new Promise((resolve) => {
        guard = setTimeout(resolve, timeoutMs + 500, { stdout: '', stderr: '', code: -1, error: `timed out after ${timeoutMs} ms` });
      });
      const { stdout, stderr, code, error } = await Promise.race([exec(command, args, { timeoutMs }), timeout])
        .finally(() => clearTimeout(guard));
      if (code !== 0) {
        const detail = (error || String(stderr || '').trim() || `exit code ${code}`).split(/\r?\n/)[0];
        result = { ok: false, sessions: [], error: `claude agents failed: ${detail}` };
      } else {
        const parsed = parseAgentsOutput(stdout);
        result = { ok: !parsed.error, sessions: parsed.sessions, error: parsed.error };
      }
    } catch (err) {
      result = { ok: false, sessions: [], error: `claude agents failed: ${err && err.message ? err.message : err}` };
    }
    result.at = Date.now();
    if (gate) gate.end(result);
    try {
      onResult(result);
    } catch (err) {
      console.error('poller onResult threw:', err);
    }
    return result;
  }

  function pollNow() {
    if (!inFlight) inFlight = runOnce().finally(() => { inFlight = null; });
    return inFlight;
  }

  function schedule() {
    if (!running || timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (gate && gate.isQuiet()) {
        onQuiet(Date.now());
        schedule();
      } else {
        pollNow().then(schedule);
      }
    }, intervalMs);
  }

  return {
    start() {
      if (running) return;
      running = true;
      pollNow().then(schedule);
    },
    stop() {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    pollNow,
  };
}

module.exports = { createPoller, defaultExec };
