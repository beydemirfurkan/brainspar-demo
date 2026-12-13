// Hesap: a sum in large type and four coloured answers. Touch the right one. Ten sums, harder as they go:
// adding, taking away, then times tables and two-digit sums. A wrong answer holds the board for a moment.
(function () {
  'use strict';
  const { h, table, board, PENALTY } = Lab.ui;
  const A = window.Arena;
  const COLS = ['#F27BA8', '#5CCB7A', '#4C9BF5', '#F2B84B'];

  function sum(i, level, rng, gl) {
    const hard = i + level * 2;
    let a, b, op, v;
    // Level 6: from the fourth sum on, every other one has two steps: multiply, then add.
    if (gl >= 6 && i >= 3 && i % 2) {
      a = 2 + rng.rnd(7); b = 2 + rng.rnd(7); const c = 2 + rng.rnd(hard < 8 ? 15 : 30);
      v = a * b + c;
      const opts = new Set([v]);
      rng.shuffle([1, -1, a, -a, b, -b, 10, -10]).forEach((d) => { if (opts.size < 4 && v + d > 0) opts.add(v + d); });
      return { text: `${a} × ${b} + ${c}`, v, opts: rng.shuffle([...opts]), long: true };
    }
    // Level 3 brings times tables; before that a round is adding and taking away.
    const ops = gl >= 3 ? ['+', '-', '×'] : ['+', '-'];
    const kind = hard < 2 ? '+' : ops[rng.rnd(ops.length)];
    if (kind === '×') { a = 3 + rng.rnd(hard < 8 ? 7 : 10); b = 3 + rng.rnd(7); v = a * b; }
    else {
      const big = hard < 3 ? 40 : hard < 6 ? 90 : 180;
      a = 12 + rng.rnd(big); b = 3 + rng.rnd(hard < 3 ? 9 : 40);
      if (kind === '-' && b > a) [a, b] = [b, a];
      v = kind === '+' ? a + b : a - b;
    }
    op = kind === '-' ? '−' : kind;
    // Wrong answers sit close to the right one: off by one, by ten, or a neighbour in the table.
    const near = kind === '×' ? [a, b, -a, -b, 1, -1] : [1, -1, 10, -10, 2, -2, 9, 11];
    const opts = new Set([v]);
    rng.shuffle(near).forEach((d) => { if (opts.size < 4 && v + d > 0) opts.add(v + d); });
    while (opts.size < 4) opts.add(v + opts.size * 3);
    return { text: `${a} ${op} ${b}`, v, opts: rng.shuffle([...opts]) };
  }

  A.addGame({
    id: 'hesap', name: 'Hesap', kind: 'race', steps: 10, baseStep: 1.5,
    stepAt: (level) => 1.5 + level * 0.25,
    rule: 'İşlemin sonucu hangisi? Doğru cevaba dokun.',
    hint: 'Önce toplama, sonra çıkarma ve çarpım. Yanlış cevap kısa bir an bekletir.',
    tip: 'Hepsini hesaplama: son basamağa bak, çoğu zaman tek doğru odur.',
    twists: [{ at: 3, name: 'Çarpım', text: 'İşlemlere çarpım geldi.' }, { at: 6, name: 'İki adım', text: 'Bazı işlemler iki adımlı: önce çarp, sonra topla.' }],
    make(level, rng, gl) { return { sums: Array.from({ length: 10 }, (_, i) => sum(i, level || 0, rng, gl || 1)) }; },
    mount(el, pz, api) {
      const t = table(el);
      let i = 0;
      const eq = h('div', { class: 'eq' }), grid = h('div', { class: 'answers' });
      const show = () => {
        const s = pz.sums[i];
        t.label(`İşlem ${i + 1}/${pz.sums.length}`);
        eq.replaceChildren(h('span', { class: s.long ? 'long' : null }, s.text), h('i', null, '= ?'));
        eq.classList.remove('pop'); void eq.offsetWidth; eq.classList.add('pop');
        grid.replaceChildren(...s.opts.map((n, k) => {
          const b = h('button', { class: 'ans', type: 'button', style: { '--c': COLS[k] } }, String(n));
          b.addEventListener('click', () => {
            if (t.locked()) return;
            if (n !== s.v) {
              api.miss();
              b.classList.add('bad');
              t.penalty('Olmadı');
              api.ctx.later(() => b.classList.remove('bad'), PENALTY * 1000);
              return;
            }
            t.flash('good');
            i++;
            if (i >= pz.sums.length) return api.done();
            api.step(i);
            show();
          });
          return b;
        }));
      };
      api.keys((e) => { const k = +e.key; if (k >= 1 && k <= 4) { const b = grid.children[k - 1]; if (b) b.click(); } });
      t.board.append(eq, grid);
      t.say('Doğru cevaba dokun');
      show();
    },
    demo(el, ctx) {
      const right = h('div', { class: 'ans', style: { '--c': COLS[1] } }, '55');
      const opts = [h('div', { class: 'ans', style: { '--c': COLS[0] } }, '54'), right, h('div', { class: 'ans', style: { '--c': COLS[2] } }, '65'), h('div', { class: 'ans', style: { '--c': COLS[3] } }, '45')];
      let n = 0;
      ctx.every(() => { n = (n + 1) % 4; right.classList.toggle('next', n >= 2); }, 600);
      el.append(board(h('div', { class: 'eq' }, h('span', null, '47 + 8'), h('i', null, '= ?')), h('div', { class: 'answers' }, opts)));
    },
  });
})();
