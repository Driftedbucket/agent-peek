const test = require('node:test');
const assert = require('node:assert');
const { createMotion } = require('../src/renderer/motion');

function fakeAnimation(iterations = Infinity, duration = 1000) {
  return {
    playState: 'running',
    currentTime: 0,
    effect: { getTiming: () => ({ iterations, duration }) },
    pause() { this.playState = 'paused'; },
  };
}

function setup(animations) {
  const env = { t: 0, timers: 0, scans: 0, animations };
  env.motion = createMotion({
    getAnimations: () => { env.scans++; return env.animations; },
    now: () => env.t,
    setTimer: (_fn, ms) => { env.timers++; env.ms = ms; return 1; },
    clearTimer: () => { env.timers--; },
  });
  env.advance = (ms) => { env.t += ms; env.motion.step(); };
  return env;
}

test('loops are paused and advanced by elapsed time', () => {
  const a = fakeAnimation();
  const env = setup([a]);
  env.motion.start();
  env.advance(33);
  env.advance(33);
  assert.equal(a.playState, 'paused');
  assert.equal(a.currentTime, 66);
});

test('one-shot animations are left to the browser', () => {
  const toast = fakeAnimation(1);
  const env = setup([toast, fakeAnimation()]);
  env.motion.start();
  env.advance(33);
  assert.equal(toast.playState, 'running');
  assert.equal(toast.currentTime, 0);
});

test('a long gap does not make creatures jump', () => {
  const a = fakeAnimation();
  const env = setup([a]);
  env.motion.start();
  env.advance(60_000);
  assert.ok(a.currentTime < 200);
});

test('animations are only rescanned after refresh()', () => {
  const env = setup([fakeAnimation()]);
  env.motion.start();
  env.advance(33);
  env.advance(33);
  assert.equal(env.scans, 1);
  env.motion.refresh();
  env.advance(33);
  assert.equal(env.scans, 2);
});

test('cancelled animations are not revived', () => {
  const a = fakeAnimation();
  const env = setup([a]);
  env.motion.start();
  env.advance(33);
  a.playState = 'idle';
  a.currentTime = null;
  env.advance(33);
  assert.equal(a.currentTime, null);
});

test('the timer stops when nothing loops and starts only once', () => {
  const env = setup([]);
  env.motion.start();
  env.motion.start();
  assert.equal(env.timers, 1);
  env.advance(33);
  assert.equal(env.timers, 0);
});

test('frame rate halves while only slow loops run, and recovers', () => {
  const slow = fakeAnimation(Infinity, 7000);
  const env = setup([slow]);
  env.motion.start();
  env.advance(33);
  assert.equal(Math.round(1000 / env.ms), 15);
  env.animations = [slow, fakeAnimation(Infinity, 350)];
  env.motion.refresh();
  env.advance(66);
  assert.equal(Math.round(1000 / env.ms), 30);
  assert.equal(env.timers, 1);
});
