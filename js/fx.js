// Feel: synthesized sounds (no audio files), vibration, the 3-2-1 overlay and confetti.
(function () {
  'use strict';
  const { h } = Lab.ui;
  const A = window.Arena;
  let ac = null;

  const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function audio() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ac = new C();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function note(freq, at, dur, type, gain) {
    const c = audio();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    const t = c.currentTime + at;
    o.type = type || 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.12, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  const SOUNDS = {
    tap: () => note(520, 0, 0.05, 'triangle', 0.05),
    ok: () => { note(660, 0, 0.08); note(990, 0.07, 0.1); },
    bad: () => note(150, 0, 0.2, 'sawtooth', 0.08),
    boost: () => { note(700, 0, 0.06, 'triangle', 0.07); note(1050, 0.05, 0.12, 'triangle', 0.07); },
    tick: () => note(440, 0, 0.1, 'square', 0.06),
    go: () => note(880, 0, 0.28, 'square', 0.07),
    heart: () => { note(70, 0, 0.09, 'sine', 0.3); note(60, 0.14, 0.09, 'sine', 0.2); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, 0.22)),
    lose: () => [392, 330, 262].forEach((f, i) => note(f, i * 0.14, 0.26, 'triangle', 0.09)),
    place: () => { note(300, 0, 0.08, 'triangle', 0.12); note(900, 0.06, 0.12, 'sine', 0.06); note(1200, 0.12, 0.1, 'sine', 0.04); },
    fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.3, 'triangle', 0.13)),
  };
  const BUZZ = { ok: 12, bad: [40, 40, 40], win: [30, 50, 80], lose: 120, fanfare: [30, 40, 30, 40, 120] };

  const F = (A.fx = {
    play(name) {
      if (!A.state || A.state.sound === false || !SOUNDS[name]) return;
      try { SOUNDS[name](); } catch (e) { /* audio unavailable */ }
    },
    buzz(name) {
      try { if (navigator.vibrate && BUZZ[name]) navigator.vibrate(BUZZ[name]); } catch (e) { /* not supported */ }
    },
    cue(name) { F.play(name); F.buzz(name); },
    // Right answers in a row: each one a semitone higher, a chord on every fifth.
    combo(n) {
      if (!A.state || A.state.sound === false) return;
      try {
        const f = 587 * Math.pow(2, Math.min(n - 1, 14) / 12);
        note(f, 0, 0.09, 'triangle', 0.1);
        note(f * 1.5, 0.05, 0.1, 'sine', 0.06);
        if (n % 5 === 0) [1, 1.25, 1.5, 2].forEach((k, i) => note(f * k, 0.1 + i * 0.05, 0.16, 'triangle', 0.08));
      } catch (e) { /* audio unavailable */ }
      F.buzz('ok');
    },

    // Full-screen 3-2-1, then done(). Cancelled automatically if the screen changes.
    countdown(done) {
      const num = h('span');
      const layer = h('div', { class: 'overlay count' }, num);
      document.getElementById('phone').append(layer);
      let n = 3;
      const step = () => {
        if (n === 0) { F.play('go'); layer.remove(); done(); return; }
        num.textContent = n;
        num.classList.remove('pop');
        void num.offsetWidth;
        num.classList.add('pop');
        F.play('tick');
        n--;
        A.ctx.later(step, 620);
      };
      step();
    },

    confetti() {
      if (calm()) return;
      const colors = ['var(--blue)', 'var(--red)', 'var(--green)', 'var(--yellow)'];
      const layer = h('div', { class: 'overlay confetti' }, Array.from({ length: 44 }, (_, i) =>
        h('i', { style: { left: Math.random() * 100 + '%', background: colors[i % 4], 'animation-delay': Math.random() * 0.5 + 's', '--spin': (Math.random() * 720 - 360) + 'deg' } })));
      document.getElementById('phone').append(layer);
      setTimeout(() => layer.remove(), 2800);
    },
  });

  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('#phone button')) F.play('tap');
  });
})();
