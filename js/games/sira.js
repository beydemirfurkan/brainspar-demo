// Sıra: sixteen coloured tiles, the numbers 1 to 16 scattered over them. Touch them in order, as fast as you can.
// A touched tile empties, so the board thins out as you go. From the second league the colours change on every touch.
(function () {
  'use strict';
  const { h, table, board, PENALTY } = Lab.ui;
  const A = window.Arena;
  const COLS = ['#F27BA8', '#5CCB7A', '#4C9BF5', '#F2B84B', '#C9A2FF', '#F08A4B', '#2CC4C0'];
  const N = 16;

  A.addGame({
    id: 'sira', name: 'Sıra', kind: 'race', steps: N, baseStep: 0.62,
    stepAt: (level) => 0.62 + level * 0.07,
    rule: '1’den 16’ya kadar sayılara sırayla dokun.',
    hint: 'Dokunduğun kare boşalır. Yanlış sayı kısa bir an bekletir.',
    tip: 'Gözünü ortada tut ve sıradakini çevreden yakala; kareleri tek tek tarama.',
    twists: [{ at: 3, name: 'Renk değişir', text: 'Her dokunuşta renkler yer değiştirir.' }, { at: 6, name: 'Tersten', text: '16’dan 1’e geri say.' }],
    make(level, rng, gl) {
      return { at: rng.shuffle(Array.from({ length: N }, (_, k) => k + 1)), cols: Array.from({ length: N * N }, () => rng.rnd(COLS.length)), shift: gl >= 3, back: gl >= 6 };
    },
    mount(el, pz, api) {
      const t = table(el);
      // Level 6 counts down: the first number is 16 and each touch goes one lower.
      const first = pz.back ? N : 1, stepBy = pz.back ? -1 : 1;
      let next = first, turn = 0, done = 0;
      const tiles = pz.at.map((n, k) => {
        const b = h('button', { class: 'tile num', type: 'button', style: { '--c': COLS[pz.cols[k]] } }, String(n));
        b.addEventListener('click', () => {
          if (t.locked() || b.classList.contains('gone')) return;
          if (n !== next) {
            api.miss();
            b.classList.add('bad');
            t.penalty(`Sıradaki ${next}`);
            api.ctx.later(() => b.classList.remove('bad'), PENALTY * 1000);
            return;
          }
          b.classList.add('gone');
          next += stepBy;
          done++;
          // From the second league the colours move after every touch, so a colour cannot be learned as a place.
          if (pz.shift) { turn++; tiles.forEach((x, j) => x.style.setProperty('--c', COLS[pz.cols[(j + turn * 7) % pz.cols.length]])); }
          if (done >= N) return api.done();
          api.step(done);
          t.label(`Sıradaki ${next}`);
        });
        return b;
      });
      t.label(`Sıradaki ${first}`);
      t.board.append(h('div', { class: 'grid nums', style: { '--cols': 4 } }, tiles));
      t.say(pz.back ? '16’dan geri say' : 'Sırayla dokun');
    },
    demo(el, ctx) {
      const at = [7, 1, 12, 4, 10, 3, 16, 6, 2, 14, 9, 11, 5, 15, 8, 13];
      const tiles = at.map((n, k) => h('div', { class: 'tile num', style: { '--c': COLS[k % COLS.length] } }, String(n)));
      let n = 0;
      ctx.every(() => { n = n >= 5 ? 0 : n + 1; tiles.forEach((x, k) => x.classList.toggle('gone', at[k] <= n)); }, 520);
      el.append(board(h('div', { class: 'grid nums', style: { '--cols': 4 } }, tiles)));
    },
  });
})();
