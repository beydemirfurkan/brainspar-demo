// Kule: a slab slides back and forth over the tower. Tap to drop it. What hangs over the edge is cut off and falls,
// so the tower narrows with every careless drop; a drop right on top keeps the full width. Twelve slabs.
// A slab that misses the tower altogether holds the board for a moment and comes again.
(function () {
  'use strict';
  const { h, table, PENALTY } = Lab.ui;
  const A = window.Arena;
  const GROW = 5, GROW_MAX = 56; // width won back by clean drops in a row, and the most a slab can be
  const N = 12, SLAB = 7.2, FLOOR = 22, TOPLINE = 70, PERFECT = 2.2; // slab height, the pedestal, where the camera starts to climb, the snap distance; all in % of the board

  const hue = (k) => `hsl(${(44 - k * 13 + 360) % 360} 82% 62%)`;
  const slabEl = (x, w, k, cls) => h('i', { class: 'slab' + (cls ? ' ' + cls : ''), style: { left: x + '%', width: w + '%', bottom: FLOOR + k * SLAB + '%', background: hue(k) } });
  const pedestal = () => h('i', { class: 'pedestal', style: { left: '22%', width: '56%', height: FLOOR + '%' } });

  A.addGame({
    id: 'kule', name: 'Kule', kind: 'race', steps: N, baseStep: 1.0,
    stepAt: (level) => 1.0 + level * 0.08,
    rule: 'Kayan bloğu kulenin tam üstüne bırak. Taşan kısım kesilir.',
    hint: 'Ekrana dokununca blok düşer. Hiç tutmazsa kısa bir an bekletir ve yeniden gelir.',
    tip: 'Bloğa değil kulenin kenarına bak: kenar hizaya geldiği an dokun.',
    twists: [{ at: 3, name: 'Hızlı blok', text: 'Bloklar daha hızlı kayar.' }, { at: 6, name: 'Rüzgâr', text: 'Blok bir hızlanır bir yavaşlar.' }],
    make(level, rng, gl) { return { speed: 58 + (level || 0) * 12 + (gl >= 3 ? 16 : 0), wind: gl >= 6 }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true });
      const tower = h('div', { class: 'tower' }), scene = h('div', { class: 'stackfield' }, tower);
      const stack = [{ x: 22, w: 56 }];
      let x = 0, dir = 1, mover = null, over = false, perfects = 0, clock = 0;
      const top = () => stack[stack.length - 1];
      const camera = () => tower.style.setProperty('--cam', Math.max(0, FLOOR + (stack.length + 1) * SLAB - TOPLINE) + '%');
      const next = () => {
        const w = top().w;
        x = dir > 0 ? -w * 0.3 : 100 - w * 0.7;
        mover = slabEl(x, w, stack.length, 'moving');
        tower.append(mover);
        camera();
      };
      tower.append(pedestal(), slabEl(stack[0].x, stack[0].w, 0, 'base'));
      t.label(`Blok 0/${N}`);
      next();
      api.ctx.frame((dt) => {
        if (over || !mover || t.locked()) return;
        clock += dt;
        const w = top().w, v = (pz.speed + (stack.length - 1) * 3.2) * (pz.wind ? 1 + 0.55 * Math.sin(clock * 2.6) : 1);
        x += dir * v * dt;
        if (x > 100 - w * 0.7) { x = 100 - w * 0.7; dir = -1; }
        if (x < -w * 0.3) { x = -w * 0.3; dir = 1; }
        mover.style.left = x + '%';
      });
      const drop = () => {
        if (over || !mover || t.locked()) return;
        const b = top(), w = b.w, k = stack.length;
        let l = Math.max(x, b.x), r = Math.min(x + w, b.x + b.w);
        if (r - l <= 0) {
          api.miss();
          mover.classList.add('fall');
          const m = mover; mover = null;
          api.ctx.later(() => m.remove(), 700);
          t.penalty('Tutmadı');
          api.ctx.later(() => { if (!over) next(); }, PENALTY * 1000);
          return;
        }
        const perfect = Math.abs(x - b.x) < PERFECT;
        perfects = perfect ? perfects + 1 : 0;
        if (perfect) {
          l = b.x; r = b.x + b.w;
          // Two clean drops in a row win some width back, up to the base's.
          if (perfects >= 2 && r - l < GROW_MAX) { const g = Math.min(GROW, GROW_MAX - (r - l)); l = Math.max(0, l - g / 2); r = Math.min(100, l + b.w + g); }
        } else {
          // The part that hangs over falls away.
          const cut = x < b.x ? slabEl(x, b.x - x, k, 'cut') : slabEl(b.x + b.w, x + w - b.x - b.w, k, 'cut');
          cut.style.setProperty('--side', x < b.x ? '-1' : '1');
          tower.append(cut);
          api.ctx.later(() => cut.remove(), 800);
        }
        mover.remove();
        tower.append(slabEl(l, r - l, k, perfect ? 'perfect' : ''));
        stack.push({ x: l, w: r - l });
        mover = null;
        t.flash('good');
        if (perfect) t.note(perfects >= 2 ? `Tam üstüne ×${perfects}: blok büyüdü` : 'Tam üstüne', 'good');
        const done = stack.length - 1;
        t.label(`Blok ${done}/${N}`);
        if (done >= N) { over = true; camera(); return api.done(); }
        api.step(done);
        dir = -dir;
        next();
      };
      scene.addEventListener('pointerdown', (e) => { e.preventDefault(); drop(); });
      api.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); drop(); } });
      t.board.append(scene);
      t.say('Dokun, bırak');
    },
    demo(el, ctx) {
      const tower = h('div', { class: 'tower' }, pedestal(), [[22, 56], [26, 52], [26, 52], [30, 46]].map(([x, w], k) => slabEl(x, w, k)), slabEl(0, 46, 4, 'swing'));
      el.append(Lab.ui.board(h('div', { class: 'stackfield' }, tower)));
    },
  });
})();
