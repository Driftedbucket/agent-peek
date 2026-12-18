// Short two-note bell generated with WebAudio (no audio files). Global: AgentPeekChime.play()
(function () {
  let ctx = null;
  let closing = null;

  function note(freq, start, duration, gain) {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    overtone.type = 'sine';
    osc.frequency.value = freq;
    overtone.frequency.value = freq * 2.01;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.25;
    osc.connect(env);
    overtone.connect(overtoneGain).connect(env);
    env.connect(ctx.destination);
    for (const o of [osc, overtone]) { o.start(start); o.stop(start + duration); }
  }

  function play() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = ctx || new AC();
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + 0.02;
      note(880, t, 0.9, 0.18);         // A5
      note(1318.51, t + 0.12, 1.1, 0.14); // E6
      // An open AudioContext keeps an audio thread and Chromium's audio process busy forever.
      clearTimeout(closing);
      closing = setTimeout(() => { ctx.close(); ctx = null; }, 2000);
    } catch (_) { /* audio unavailable: stay silent */ }
  }

  window.AgentPeekChime = { play };
})();
