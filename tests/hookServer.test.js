'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createHookServer } = require('../src/core/hookServer');

const events = [];
let server, port;

before(async () => {
  server = createHookServer({ port: 0, onEvent: (p) => events.push(p) });
  ({ port } = await server.start());
});
after(() => server.stop());

function req({ method = 'POST', path = '/hooks/subagent', body, host, headers = {} }) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port, method, path,
      headers: { 'content-type': 'application/json', host: host ?? `127.0.0.1:${port}`, ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    r.on('error', (e) => (e.code === 'ECONNRESET' || e.code === 'EPIPE' ? resolve({ status: 'reset' }) : reject(e)));
    if (body !== undefined) r.write(body);
    r.end();
  });
}

test('start() resolves with the real port', () => {
  assert.equal(typeof port, 'number');
  assert.ok(port > 0);
});

test('valid POST -> 204 and onEvent gets the payload', async () => {
  events.length = 0;
  const payload = { hook_event_name: 'SubagentStart', session_id: 's', agent_id: 'a', agent_type: 'Explore' };
  const r = await req({ body: JSON.stringify(payload) });
  assert.equal(r.status, 204);
  assert.deepEqual(events, [payload]);
});

test('localhost Host header is accepted', async () => {
  const r = await req({ body: '{}', host: `localhost:${port}` });
  assert.equal(r.status, 204);
});

test('bad JSON -> 400 and no event', async () => {
  events.length = 0;
  assert.equal((await req({ body: '{nope' })).status, 400);
  assert.equal(events.length, 0);
});

test('other paths -> 404', async () => {
  assert.equal((await req({ path: '/nope', body: '{}' })).status, 404);
  assert.equal((await req({ path: '/hooks/subagent/x', body: '{}' })).status, 404);
});

test('GET /health -> 200 ok', async () => {
  const r = await req({ method: 'GET', path: '/health' });
  assert.equal(r.status, 200);
  assert.equal(r.body.trim(), 'ok');
});

test('body over 1 MB is rejected', async () => {
  events.length = 0;
  const big = JSON.stringify({ x: 'a'.repeat(1024 * 1024 + 10) });
  const r = await req({ body: big });
  assert.ok(r.status === 413 || r.status === 'reset', `got ${r.status}`);
  assert.equal(events.length, 0);
});

test('foreign Host header is rejected (DNS rebinding)', async () => {
  events.length = 0;
  for (const host of ['evil.example.com', `evil.example.com:${port}`, `127.0.0.1:${port + 1}`, '127.0.0.1']) {
    const r = await req({ body: '{}', host });
    assert.ok(r.status >= 400 && r.status < 500, `${host} -> ${r.status}`);
  }
  assert.equal(events.length, 0);
});

test('browser cross-origin POST (Origin header, text/plain) is rejected',
  { todo: 'bug: any web page can post fake subagent events; see docs/REVIEW.md B2' }, async () => {
  events.length = 0;
  const r = await req({ body: '{"hook_event_name":"SubagentStart","agent_id":"x"}',
    headers: { origin: 'https://evil.example', 'content-type': 'text/plain' } });
  assert.ok(r.status >= 400 && r.status < 500, `got ${r.status}`);
  assert.equal(events.length, 0);
});

test('an onEvent that throws does not crash the server', async () => {
  const s = createHookServer({ port: 0, onEvent: () => { throw new Error('boom'); } });
  const { port: p2 } = await s.start();
  try {
    const status = await new Promise((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port: p2, method: 'POST', path: '/hooks/subagent',
        headers: { host: `127.0.0.1:${p2}` } }, (res) => { res.resume(); resolve(res.statusCode); });
      r.on('error', reject);
      r.end('{}');
    });
    assert.ok(status < 600);
  } finally {
    await s.stop();
  }
});

function lanAddress() {
  for (const list of Object.values(require('node:os').networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

test('binds 127.0.0.1 only, even if host 0.0.0.0 is requested', async (t) => {
  const lan = lanAddress();
  if (!lan) return t.skip('no non-loopback IPv4 interface');
  const s = createHookServer({ port: 0, host: '0.0.0.0', onEvent() {} });
  const { port: p2 } = await s.start();
  try {
    const err = await new Promise((resolve) => {
      const sock = require('node:net').connect({ host: lan, port: p2 }, () => { sock.destroy(); resolve(null); });
      sock.on('error', (e) => resolve(e.code));
      sock.setTimeout(1000, () => { sock.destroy(); resolve('timeout'); });
    });
    assert.ok(err, `server reachable on ${lan}`);
  } finally {
    await s.stop();
  }
});
