// Sürü: a crowd of navy and gold dots drifts over the board. Which colour is there more of? Eight crowds.
// The crowds grow and the difference shrinks, so counting stops working and the eye has to judge.
(function () {
  'use strict';
  const { h, table, board, PENALTY } = Lab.ui;
  const A = window.Arena;
  const COLS = { navy: { name: 'Lacivert', fill: '#1A2148' }, gold: { name: 'Altın', fill: '#F2B84B' } };

  // Totals and differences per crowd: 13 with 5 more of one colour, up to 23 with 1 more.
  const TOTAL = [13, 14, 16, 17, 19, 20, 22, 23], DIFF = [5, 4, 4, 3, 3, 2, 2, 1];
  function round(i, level, rng, gl) {
    const total = TOTAL[i] + (level >= 2 ? 4 : 0) + (gl >= 3 ? 5 : 0), diff = Math.max(1, DIFF[i] - (level >= 3 ? 1 : 0)), fast = gl >= 6 ? 2.2 : 1;
    const more = Math.ceil((total + diff) / 2), less = total - more;
    const big = rng.rnd(2) ? 'navy' : 'gold';
    // Dots on a jittered 7x7 grid, so they spread out and rarely touch.
    const cells = rng.shuffle(Array.from({ length: 49 }, (_, c) => c)).slice(0, more + less);
    const dots = cells.map((c, j) => ({
      col: j < more ? big : big === 'navy' ? 'gold' : 'navy',
      x: ((c % 7) + 0.2 + rng.float() * 0.6) / 7, y: (Math.floor(c / 7) + 0.2 + rng.float() * 0.6) / 7,
      dx: (rng.float() - 0.5) * 22 * fast, dy: (rng.float() - 0.5) * 22 * fast, s: 1.6 + rng.float() * 1.4,
    }));
    return { big, dots };
  }
  const crowd = (dots) => h('div', { class: 'crowd' }, dots.map((d) => h('i', { style: { left: d.x * 100 + '%', top: d.y * 100 + '%', background: COLS[d.col].fill, '--dx': d.dx + 'px', '--dy': d.dy + 'px', animationDuration: d.s + 's' } })));

  A.addGame({
    id: 'suru', name: 'Sürü', kind: 'race', steps: 8, baseStep: 1.8,
    stepAt: (level) => 1.8 + (level >= 2 ? 0.4 : 0),
    rule: 'Noktalar kıpırdıyor. Hangi renk daha çok? Onun düğmesine dokun.',
    hint: 'Sayman gerekmez, göz kararı yeter. Fark gittikçe azalır; yanlış seçim kısa bir an bekletir.',
    tip: 'Tek tek sayma: tahtanın bütününe bak, hangi renk daha çok yer kaplıyor. Sayarsan süre gider.',
    twists: [{ at: 3, name: 'Kalabalık', text: 'Sürüler beş nokta büyür.' }, { at: 6, name: 'Hızlı sürü', text: 'Noktalar iki kat hızlı kıpırdar.' }],
    make(level, rng, gl) { return { rounds: TOTAL.map((_, i) => round(i, level || 0, rng, gl || 1)) }; },
    mount(el, pz, api) {
      const t = table(el);
      let i = 0;
      const field = h('div', { class: 'field' });
      const pick = (col) => {
        if (t.locked()) return;
        const r = pz.rounds[i];
        if (col !== r.big) {
          api.miss();
          t.penalty('Öteki daha çok');
          return;
        }
        t.flash('good');
        i++;
        if (i >= pz.rounds.length) return api.done();
        api.step(i);
        show();
      };
      const show = () => {
        t.label(`Sürü ${i + 1}/${pz.rounds.length}`);
        field.replaceChildren(crowd(pz.rounds[i].dots));
      };
      t.board.append(field, h('div', { class: 'cpicks' }, Object.keys(COLS).map((col) =>
        h('button', { class: 'btn cpick ' + col, type: 'button', onclick: () => pick(col) }, h('i', { style: { background: COLS[col].fill } }), COLS[col].name))));
      t.say('Hangi renk daha çok?');
      show();
    },
    demo(el, ctx) {
      const rng = Lab.ui.seeded(7), r = round(0, 0, rng);
      const gold = h('div', { class: 'btn cpick gold' }, h('i', { style: { background: COLS.gold.fill } }), 'Altın');
      const navy = h('div', { class: 'btn cpick navy' }, h('i', { style: { background: COLS.navy.fill } }), 'Lacivert');
      const right = r.big === 'gold' ? gold : navy;
      let n = 0;
      ctx.every(() => { n = (n + 1) % 4; right.classList.toggle('next', n >= 2); }, 600);
      // The card's board is small and is zoomed to fit: the field gets a height of its own, the rest is set in the stylesheet.
      el.append(board(h('div', { class: 'field', style: { height: '92px', flex: 'none' } }, crowd(r.dots)), h('div', { class: 'cpicks' }, navy, gold)));
    },
  });
})();
