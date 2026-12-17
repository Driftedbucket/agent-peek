'use strict';

const http = require('http');

const HOST = '127.0.0.1';
const MAX_BODY = 1024 * 1024;

function createHookServer({ port = 47821, onEvent = () => {} } = {}) {
  let server = null;

  function send(res, status, body = '') {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
    res.end(body);
  }

  function hostAllowed(req) {
    const actual = server ? server.address().port : port;
    const host = String(req.headers.host || '').toLowerCase();
    return host === `127.0.0.1:${actual}` || host === `localhost:${actual}`;
  }

  function handle(req, res) {
    // Reject foreign Host headers so a web page using DNS rebinding cannot post events.
    if (!hostAllowed(req)) return send(res, 403, 'forbidden');
    const path = (req.url || '').split('?')[0];
    if (req.method === 'GET' && path === '/health') return send(res, 200, 'ok');
    if (path !== '/hooks/subagent') return send(res, 404, 'not found');
    if (req.method !== 'POST') return send(res, 405, 'method not allowed');
    // Claude Code sends no Origin and a JSON content type. Browsers always send Origin on
    // cross-site POSTs, and can't send application/json without a CORS preflight we never answer.
    if (req.headers.origin) return send(res, 403, 'forbidden');
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) {
      return send(res, 415, 'expected application/json');
    }

    const chunks = [];
    let size = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      size += chunk.length;
      if (size > MAX_BODY) {
        aborted = true;
        send(res, 413, 'payload too large');
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (aborted) return;
      let payload;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return send(res, 400, 'bad json');
      }
      try {
        onEvent(payload);
      } catch (err) {
        console.error('hook onEvent threw:', err);
      }
      send(res, 204);
    });
  }

  function start() {
    return new Promise((resolve, reject) => {
      if (server) return resolve({ port: server.address().port });
      const s = http.createServer(handle);
      s.once('error', reject);
      // Always loopback only, whatever the caller asks for.
      s.listen(port, HOST, () => {
        s.removeListener('error', reject);
        server = s;
        resolve({ port: s.address().port });
      });
    });
  }

  function stop() {
    return new Promise((resolve) => {
      if (!server) return resolve();
      const s = server;
      server = null;
      s.close(() => resolve());
      if (s.closeAllConnections) s.closeAllConnections();
    });
  }

  return { start, stop };
}

module.exports = { createHookServer };
