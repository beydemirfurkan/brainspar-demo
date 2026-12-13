// Bardak: a ball goes under one of three cups and the cups start swapping, and they never stop. Touch the cup with the
// ball whenever you are sure: waiting is safer and costs time. The first three swaps take no touch, so nobody wins by
// grabbing at once. Eight balls; the swaps get quicker each time.
(function () {
  'use strict';
  const { h, table, board, finger, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 8;
  // An upturned cup in navy glaze: a gold band, a gold foot, a streak of light down its side.
  const CUP = '<svg viewBox="0 0 90 100" aria-hidden="true"><defs>' +
    '<linearGradient id="bdC" x1="0" x2="1"><stop offset="0" stop-color="#141B42"/><stop offset=".32" stop-color="#2E3D85"/><stop offset=".5" stop-color="#4B5DAE"/><stop offset=".78" stop-color="#25326E"/><stop offset="1" stop-color="#121839"/></linearGradient>' +
    '<linearGradient id="bdG" x1="0" x2="1"><stop offset="0" stop-color="#8A5E14"/><stop offset=".45" stop-color="#F8D888"/><stop offset=".7" stop-color="#D9A441"/><stop offset="1" stop-color="#7A5210"/></linearGradient></defs>' +
    '<path d="M17 87 24 22C25 11 34 5 45 5s20 6 21 17l7 65z" fill="url(#bdC)"/>' +
    '<path d="M20.6 56h48.8l.9 8H19.7z" fill="url(#bdG)"/>' +
    '<path d="M13 85h64a5 5 0 0 1 5 5v1a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5v-1a5 5 0 0 1 5-5z" fill="url(#bdG)"/>' +
    '<path d="M33 17c-2.5 13-4 32-5.5 58" stroke="#fff" stroke-opacity=".25" stroke-width="5" stroke-linecap="round" fill="none"/>' +
    '<ellipse cx="45" cy="8.5" rx="11" ry="2.6" fill="#fff" fill-opacity=".2"/></svg>';

  A.addGame({
    id: 'bardak', name: 'Bardak', kind: 'race', steps: N, baseStep: 3.0,
    stepAt: (level) => 3.0 + level * 0.15,
    rule: 'Top hangi bardağın altında? Bardaklar durmaz: emin olunca dokun.',
    hint: 'İlk üç değişim bitmeden dokunulmaz. Yanlış bardak kısa bir an bekletir ve yeni top gelir.',
    tip: 'Gözünü topun bardağından ayırma; öbürlerine bakma bile.',
    twists: [{ at: 3, name: 'Dört bardak', text: 'Masada dört bardak olur.' }, { at: 6, name: 'İki top', text: 'İki bardağın altında top var; ikisini de bul.' }],
    make(level, rng, gl) {
      const lv = level || 0, cups = gl >= 3 ? 4 : 3, balls = gl >= 6 ? 2 : 1;
      // Every swap of every ball in advance: pairs of places, so a recorded run can be replayed.
      const rounds = Array.from({ length: 30 }, () => {
        const start = [];
        while (start.length < balls) { const c = rng.rnd(cups); if (!start.includes(c)) start.push(c); }
        return { start, swaps: Array.from({ length: 60 }, () => { const a = rng.rnd(cups); let b = rng.rnd(cups - 1); if (b >= a) b++; return [a, b]; }) };
      });
      return { cups, balls, swap: Math.max(0.26, 0.46 - lv * 0.025), faster: 0.97, rounds };
    },
    practicePuzzle() { const r = Lab.ui.seeded(5); return { cups: 3, balls: 1, swap: 0.55, faster: 0.99, need: 5, rounds: Array.from({ length: 10 }, () => ({ start: [r.rnd(3)], swaps: Array.from({ length: 60 }, () => { const a = r.rnd(3); let b = r.rnd(2); if (b >= a) b++; return [a, b]; }) })) }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'felt' });
      const need = pz.need || N;
      const felt = h('div', { class: 'bd-felt', style: { '--n': pz.cups } });
      // cups[k] is a cup element; at[k] its place 0..n-1; ball[k] whether it hides a ball.
      const cups = Array.from({ length: pz.cups }, (_, k) => {
        const c = h('button', { class: 'bd-cup', type: 'button', 'aria-label': `Bardak ${k + 1}`, html: CUP });
        c.addEventListener('pointerdown', (e) => { e.preventDefault(); touch(k); });
        return c;
      });
      const balls = Array.from({ length: pz.balls }, () => h('i', { class: 'bd-ball' }));
      felt.append(...balls, ...cups);
      const at = cups.map((_, k) => k);
      let hide = [], r = 0, found = 0, got = [], swapsDone = 0, open = false, run = 0, speed = pz.swap, done = false;
      let move = null; // { a, b, t, d } the swap under way: cups at places a and b trade
      const xOf = (place) => ((place + 0.5) / pz.cups) * 100;
      const put = (k, x, y, lift) => { cups[k].style.left = x + '%'; cups[k].style.transform = `translate(-50%, ${y}px)` + (lift ? ' translateY(-62%)' : ''); };
      const place = () => cups.forEach((c, k) => put(k, xOf(at[k]), 0, c.classList.contains('up')));
      const showBalls = () => hide.forEach((k, j) => { balls[j].style.left = xOf(at[k]) + '%'; });
      const round = () => {
        const R = pz.rounds[r % pz.rounds.length], id = ++run;
        hide = R.start.slice(); got = []; swapsDone = 0; open = false; move = null;
        cups.forEach((c, k) => { at[k] = k; c.classList.remove('up', 'right', 'wrong'); });
        hide.forEach((k) => cups[k].classList.add('up'));
        balls.forEach((b, j) => { b.style.display = j < hide.length ? '' : 'none'; });
        place(); showBalls();
        t.say('Topa bak');
        api.ctx.later(() => { if (id !== run) return; cups.forEach((c) => c.classList.remove('up')); place(); }, 750);
        api.ctx.later(() => { if (id !== run) return; balls.forEach((b) => { b.style.display = 'none'; }); next(R, id); }, 1050);
      };
      const next = (R, id) => {
        if (id !== run || done) return;
        const [pa, pb] = R.swaps[swapsDone % R.swaps.length];
        move = { a: pa, b: pb, t: 0, d: speed, R, id };
      };
      api.ctx.frame((dt) => {
        if (!move || done) return;
        move.t += dt;
        const f = Math.min(1, move.t / move.d), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        const ka = at.indexOf(move.a), kb = at.indexOf(move.b), xa = xOf(move.a), xb = xOf(move.b), arc = Math.sin(Math.PI * e);
        put(ka, xa + (xb - xa) * e, -arc * 26, false);
        put(kb, xb + (xa - xb) * e, arc * 14, false);
        cups[ka].style.zIndex = 3; cups[kb].style.zIndex = 2;
        if (f >= 1) {
          at[ka] = move.b; at[kb] = move.a;
          const m = move;
          move = null;
          swapsDone++;
          if (swapsDone === 3) { open = true; t.say(pz.balls > 1 ? 'İki topu bul' : 'Dokunabilirsin', 'cue'); }
          next(m.R, m.id);
        }
      });
      const reveal = (k, cls) => { cups[k].classList.add('up', cls); put(k, parseFloat(cups[k].style.left), 0, true); };
      const touch = (k) => {
        if (!open || t.locked() || done || got.includes(k)) return;
        const id = run;
        if (hide.includes(k)) {
          got.push(k);
          // Show the ball under the lifted cup where it stands right now.
          const j = hide.indexOf(k), x = parseFloat(cups[k].style.left);
          balls[j].style.left = x + '%'; balls[j].style.display = '';
          reveal(k, 'right');
          // Two balls: the first find stops the table, and the other has to be remembered.
          if (got.length < hide.length) { move = null; return; }
          move = null; open = false;
          found++;
          t.flash('good');
          t.label(`Top ${Math.min(found + 1, need)}/${need}`);
          if (found >= need) { done = true; return api.done(); }
          api.step(found);
          speed *= pz.faster;
          r++;
          return api.ctx.later(() => { if (id === run) round(); }, 650);
        }
        move = null; open = false;
        api.miss();
        reveal(k, 'wrong');
        hide.forEach((m, j) => { if (!got.includes(m)) { balls[j].style.left = parseFloat(cups[m].style.left) + '%'; balls[j].style.display = ''; reveal(m, 'right'); } });
        t.penalty('Top öbüründeydi');
        r++;
        api.ctx.later(() => { if (id === run) round(); }, PENALTY * 1000 + 400);
      };
      if (A.TEST) window.__bardak = () => hide.filter((k) => !got.includes(k)); // play tests follow the ball through this
      t.label(`Top 1/${need}`);
      t.board.append(felt);
      round();
    },
    demo(el, ctx) {
      const felt = h('div', { class: 'bd-felt', style: { '--n': 3 } });
      const cups = [0, 1, 2].map(() => h('div', { class: 'bd-cup', html: CUP })), ball = h('i', { class: 'bd-ball' });
      felt.append(ball, ...cups);
      const f = finger(felt);
      const at = [0, 1, 2], X = (p) => ((p + 0.5) / 3) * 100;
      const put = () => cups.forEach((c, k) => { c.style.left = X(at[k]) + '%'; c.style.transform = 'translate(-50%, 0)' + (c.classList.contains('up') ? ' translateY(-62%)' : ''); });
      let k = 0;
      const step = () => {
        const p = k % 7;
        if (p === 0) { at.splice(0, 3, 0, 1, 2); cups.forEach((c) => c.classList.remove('up')); cups[1].classList.add('up'); ball.style.left = X(1) + '%'; ball.style.display = ''; }
        if (p === 1) { cups[1].classList.remove('up'); }
        if (p === 2) { ball.style.display = 'none'; [at[0], at[1]] = [at[1], at[0]]; }
        if (p === 3) { [at[1], at[2]] = [at[2], at[1]]; }
        if (p === 4) { [at[0], at[2]] = [at[2], at[0]]; }
        if (p === 0) f.off();
        if (p === 4) f.pct(X(at[1]), 45, true);
        if (p === 5) { f.press(); cups[1].classList.add('up'); ball.style.left = X(at[1]) + '%'; ball.style.display = ''; }
        put();
        k++;
      };
      step();
      ctx.every(step, 700);
      el.append(board(felt));
      el.lastChild.classList.add('dark', 'st-felt');
    },
  });
})();
