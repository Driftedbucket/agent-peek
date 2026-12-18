// Plays the looping CSS animations at a capped frame rate. Left alone, Chromium redraws the
// window at the display's full refresh rate for as long as anything loops, which is always here.
// Looping animations are paused and stepped from one timer, so every creature shares one frame,
// and the rate halves while nothing on screen moves quickly.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgentPeekMotion = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FPS = 30;
  // Loops this long (drifting, sinking, light, bubbles) move a pixel or two per frame even at half rate.
  const SLOW_MS = 5000;

  function createMotion({
    getAnimations,
    now = () => performance.now(),
    setTimer = (fn, ms) => setInterval(fn, ms),
    clearTimer = (id) => clearInterval(id),
    fps = FPS,
  }) {
    const fullMs = 1000 / fps;
    let frameMs = fullMs;
    let loops = [];
    let stale = true;
    let timer = null;
    let last = 0;

    function rescan() {
      stale = false;
      loops = getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations === Infinity);
      for (const a of loops) a.pause();
      setFrame(loops.every((a) => a.effect.getTiming().duration >= SLOW_MS) ? fullMs * 2 : fullMs);
    }

    function setFrame(ms) {
      if (ms === frameMs) return;
      frameMs = ms;
      if (timer === null) return;
      clearTimer(timer);
      timer = setTimer(step, frameMs);
    }

    function step() {
      const t = now();
      // A late timer (busy or sleeping machine) must not make the creatures jump.
      const dt = Math.min(t - last, frameMs * 4);
      last = t;
      if (stale) rescan();
      for (const a of loops) {
        // Seeking an animation whose element is gone would bring it back to life.
        if (a.playState !== 'idle') a.currentTime = (a.currentTime || 0) + dt;
      }
      if (!loops.length) stop(); // e.g. prefers-reduced-motion: nothing to draw
    }

    function start() {
      if (timer !== null) return;
      last = now();
      timer = setTimer(step, frameMs);
    }

    function stop() {
      if (timer !== null) clearTimer(timer);
      timer = null;
    }

    return {
      step,
      start,
      stop,
      refresh() { stale = true; },
    };
  }

  function attach(doc) {
    const motion = createMotion({ getAnimations: () => doc.getAnimations() });
    const sync = () => (doc.hidden ? motion.stop() : motion.start());
    doc.addEventListener('animationstart', () => { motion.refresh(); sync(); });
    doc.addEventListener('visibilitychange', sync);
    sync();
    return motion;
  }

  return { createMotion, attach, FPS };
});
