// Ritim: the drum beats a steady tempo four times, then goes quiet; keep the tempo going with five taps anywhere.
// Only the gaps between your own taps are measured, so a phone's touch delay does not matter. Six rhythms.
// A gap off by more than the tolerance holds the board and the same rhythm starts again.
(function () {
  'use strict';
  const { h, table, board, finger, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 6, TAPS = 5;
  // A drum seen from above: a chrome rim with lugs, the dark head, a target in its middle.
  const DRUM = '<i class="rt-rim"></i><i class="rt-head"></i><i class="rt-core"></i>';

  A.addGame({
    id: 'ritim', name: 'Ritim', kind: 'race', steps: N, baseStep: 5.8,
    stepAt: (level) => 5.8 + level * 0.2,
    rule: 'Davul tempoyu verip susar: aynı tempoyla sen devam et.',
    hint: 'Ekranın her yerine dokunabilirsin. Beş vuruşun arası davulun arasına yakın olmalı; kaçarsa ritim baştan başlar.',
    tip: 'Davul vururken başını salla, sustuğunda sallamayı sürdür ve ona dokun.',
    twists: [{ at: 3, name: 'Uzun kısa', text: 'Ritim uzun-kısa gider; sen de öyle sürdür.' }, { at: 6, name: 'İki vuruş', text: 'Davul yalnız iki kez vurur.' }],
    make(level, rng, gl) {
      const lv = level || 0;
      return {
        tol: gl >= 3 ? 0.15 : 0.2, guide: gl >= 6 ? 2 : 4, swing: gl >= 3,
        beats: Array.from({ length: N }, () => Math.round(Math.max(0.42, 0.75 - lv * 0.02 - rng.float() * 0.25) * 1000)),
      };
    },
    practicePuzzle() { return { tol: 0.22, guide: 4, swing: false, need: 4, beats: [700, 620, 680, 560] }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'beat' });
      const need = pz.need || pz.beats.length;
      const drum = h('div', { class: 'rt-drum', html: DRUM });
      const dots = h('div', { class: 'rt-beats' });
      const stage = h('div', { class: 'rt-stage' }, drum, dots);
      let i = 0, mine = [], listening = false, run = 0, done = false, first = 0;
      // Gaps of the current rhythm: steady, or long-short from level 3. The long gap is the beat, the short one half more than half.
      const gaps = (T, n) => Array.from({ length: n }, (_, k) => (pz.swing ? (k % 2 ? Math.round(T * 0.55) : T) : T));
      const hit = (cls) => { drum.classList.remove('hit', 'mine'); void drum.offsetWidth; drum.classList.add(cls); const r = h('i', { class: 'rt-ring ' + cls }); drum.append(r); setTimeout(() => r.remove(), 650); };
      const play = () => {
        const id = ++run, T = pz.beats[i], g = gaps(T, pz.guide + TAPS);
        mine = []; listening = false;
        dots.replaceChildren(...Array.from({ length: pz.guide + TAPS }, (_, k) => h('i', { class: k < pz.guide ? 'guide' : '' })));
        drum.classList.remove('quiet');
        t.say('Dinle', 'cue');
        let at = 500;
        for (let k = 0; k < pz.guide; k++) {
          api.ctx.later(() => { if (id !== run) return; hit('hit'); dots.children[k].classList.add('on'); if (A.fx && A.fx.play) A.fx.play('tap'); }, at);
          at += g[k];
        }
        api.ctx.later(() => { if (id !== run) return; listening = true; drum.classList.add('quiet'); t.say('Sıra sende', 'cue'); }, at - g[pz.guide - 1] + 120);
      };
      const tap = (e) => {
        if (!listening || t.locked() || done) return;
        const now = e.timeStamp || performance.now(), T = pz.beats[i];
        mine.push(now);
        hit('mine');
        const k = pz.guide + mine.length - 1, dot = dots.children[k];
        if (mine.length >= 2) {
          const gap = mine[mine.length - 1] - mine[mine.length - 2];
          // From level 3 the taps alternate long and short. The first gap picks which comes first; the rest must alternate.
          const S = T * 0.55, j = mine.length - 2;
          if (j === 0) first = pz.swing && Math.abs(gap - S) < Math.abs(gap - T) ? S : T;
          const want = !pz.swing ? T : j % 2 === 0 ? first : first === T ? S : T;
          const okGap = Math.abs(gap - want) <= want * pz.tol;
          if (dot) dot.classList.add(okGap ? 'on' : 'off');
          if (!okGap) {
            listening = false;
            api.miss();
            t.penalty(gap < want ? 'Hızlandın' : 'Yavaşladın');
            return api.ctx.later(play, PENALTY * 1000 + 200);
          }
        } else if (dot) dot.classList.add('on');
        if (mine.length < TAPS) return;
        listening = false;
        t.flash('good');
        i++;
        if (i >= need) { done = true; return api.done(); }
        api.step(i);
        t.label(`Ritim ${i + 1}/${need}`);
        api.ctx.later(play, 500);
      };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(e); });
      api.keys((e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap(e); } });
      el.style.touchAction = 'none';
      t.label(`Ritim 1/${need}`);
      t.board.append(stage);
      play();
    },
    demo(el, ctx) {
      const drum = h('div', { class: 'rt-drum', html: DRUM }), dots = h('div', { class: 'rt-beats' }, Array.from({ length: 9 }, (_, k) => h('i', { class: k < 4 ? 'guide' : '' })));
      const stage = h('div', { class: 'rt-stage' }, drum, dots), f = finger(stage);
      let k = 0;
      ctx.every(() => {
        const p = k % 11;
        // The drum gives four beats; then the finger keeps the beat on it.
        if (p === 4) f.at(drum, 0.62, 0.62, 0, true);
        if (p >= 4 && p < 9) f.press();
        if (p === 9) f.off();
        if (p === 0) { [...dots.children].forEach((d) => d.classList.remove('on')); drum.classList.remove('quiet'); }
        if (p < 9) { drum.classList.remove('hit', 'mine'); void drum.offsetWidth; drum.classList.add(p < 4 ? 'hit' : 'mine'); const r = h('i', { class: 'rt-ring ' + (p < 4 ? 'hit' : 'mine') }); drum.append(r); setTimeout(() => r.remove(), 650); dots.children[p].classList.add('on'); if (p === 3) drum.classList.add('quiet'); }
        k++;
      }, 520);
      el.append(board(stage));
      el.lastChild.classList.add('dark', 'st-beat');
    },
  });
})();
