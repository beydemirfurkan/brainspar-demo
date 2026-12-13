// Oda: a palace room with things on its shelves. The room blinks between two states that differ in one thing,
// back and forth until you touch where the difference is. A search race, not a memory quiz.
// Level 1: something gone or new. Level 3: a colour change (far round the colour wheel) or two things swapped.
// Four cycles untouched, or a wrong touch, shows the answer and counts as a miss; only found changes count.
(function () {
  'use strict';
  const { h, table, board, finger, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 8;
  // Ten things, each one grey glazed render in img/oda; the colour is laid over it in CSS, so a colour change repaints it.
  // The order is part of the seeded puzzles: add at the end only.
  const KINDS = ['vazo', 'lamba', 'saat', 'kitap', 'bitki', 'mum', 'fincan', 'top', 'can', 'kutu'];
  // Round the colour wheel, so a colour change can jump far: red, orange, gold, green, turquoise, blue, purple, pink.
  const COLS = ['#E5554F', '#F08A4B', '#F2B84B', '#5CCB7A', '#2CC4C0', '#4C9BF5', '#C9A2FF', '#F27BA8'];
  const far = (a, b) => { const d = Math.abs(a - b), w = Math.min(d, 8 - d); return w >= 3 && !((a === 0 && b === 3) || (a === 3 && b === 0)); };
  const thing = (k, c) => `<i class="oda-thing" style="--c:${c};background-image:url(img/oda/${k}.png);-webkit-mask-image:url(img/oda/${k}.png);mask-image:url(img/oda/${k}.png)"></i>`;

  // One room: where things stand before the blink, and what changes. Slots are shelf places, row by row.
  function room(rng, slots, count, hard) {
    const free = Array.from({ length: slots }, (_, i) => i);
    const pick = () => free.splice(rng.rnd(free.length), 1)[0];
    const kinds = KINDS.slice();
    const before = Array.from({ length: count }, () => ({ at: pick(), k: kinds.splice(rng.rnd(kinds.length), 1)[0], c: COLS[rng.rnd(COLS.length)] }));
    const types = hard ? ['gone', 'new', 'colour', 'colour', 'swap', 'swap'] : ['gone', 'new'];
    const type = types[rng.rnd(types.length)];
    const after = before.map((x) => Object.assign({}, x));
    let where = [];
    if (type === 'gone') { const i = rng.rnd(after.length); where = [after[i].at]; after.splice(i, 1); }
    else if (type === 'new') { const at = pick(); where = [at]; after.push({ at, k: kinds[rng.rnd(kinds.length)], c: COLS[rng.rnd(COLS.length)] }); }
    else if (type === 'colour') { const i = rng.rnd(after.length), now = COLS.indexOf(after[i].c), opts = COLS.filter((c, j) => far(now, j)); where = [after[i].at]; after[i].c = opts[rng.rnd(opts.length)]; }
    else { const i = rng.rnd(after.length); let j = rng.rnd(after.length - 1); if (j >= i) j++; [after[i].at, after[j].at] = [after[j].at, after[i].at]; where = [after[i].at, after[j].at]; }
    return { before, after, where, type };
  }

  // One plank per row, and the places on it. Everything is placed by hand, so the planks do not push the places around.
  const shelves = (cols, rows) => h('div', { class: 'oda-shelves', style: { '--cols': cols, '--rows': rows } },
    Array.from({ length: rows }, (_, r) => h('i', { class: 'oda-plank', style: { 'grid-row': r + 1 } })),
    Array.from({ length: cols * rows }, (_, i) => h('button', { class: 'oda-slot', type: 'button', 'aria-label': `Raf yeri ${i + 1}`, 'data-i': i, style: { 'grid-column': (i % cols) + 1, 'grid-row': Math.floor(i / cols) + 1 } })));
  const fill = (wrap, items) => {
    wrap.querySelectorAll('.oda-slot').forEach((s) => { s.innerHTML = ''; s.classList.remove('hit', 'show', 'bad'); });
    items.forEach((x) => { const s = wrap.querySelector(`.oda-slot[data-i="${x.at}"]`); if (s) s.innerHTML = thing(x.k, x.c); });
  };

  A.addGame({
    id: 'oda', name: 'Oda', kind: 'race', steps: N, baseStep: 3.3,
    stepAt: (level) => 3.3 + level * 0.15,
    rule: 'Oda göz kırptıkça bir şey değişip duruyor: neyse ona dokun.',
    hint: 'Bir eşya gidip geliyor. Dört kırpışta bulamazsan cevap gösterilir. Yanlış yer kısa bir an bekletir.',
    tip: 'Eşyalara tek tek değil, rafların bütününe bak: boşlukların yerini aklında tut.',
    twists: [{ at: 3, name: 'Renk ve yer', text: 'Raflar dolar; bir eşyanın rengi değişebilir ya da iki eşya yer değiştirebilir.' }, { at: 6, name: 'Hızlı kırpış', text: 'Oda daha hızlı göz kırpar.' }],
    make(level, rng, gl) {
      const lv = level || 0, big = gl >= 3, cols = big ? 4 : 3, rows = 3;
      return {
        cols, rows, look: Math.max(0.6, (gl >= 6 ? 0.7 : 1.0) - lv * 0.03),
        rooms: Array.from({ length: 40 }, () => room(rng, cols * rows, big ? 8 : 6, big)),
      };
    },
    practicePuzzle() { const r = Lab.ui.seeded(11); return { cols: 3, rows: 3, look: 1.1, need: 5, rooms: Array.from({ length: 20 }, () => room(r, 9, 5, false)) }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'room' });
      const need = pz.need || N;
      const wrap = shelves(pz.cols, pz.rows);
      const lid = h('div', { class: 'oda-blink' });
      const scene = h('div', { class: 'oda-room' }, wrap, lid);
      let found = 0, r = 0, open = false, loop = 0;
      // The blink loop: state A, lids close, state B, lids close, A again... A touch or four cycles end it.
      const next = () => {
        const rm = pz.rooms[r % pz.rooms.length], id = ++loop;
        let k = 0;
        open = true;
        fill(wrap, rm.before);
        scene.classList.remove('dark');
        t.say('Ne değişip duruyor? Dokun');
        const flip = () => {
          if (id !== loop) return;
          if (k >= 8) return give(rm);
          scene.classList.add('dark');
          api.ctx.later(() => { if (id !== loop) return; k++; fill(wrap, k % 2 ? rm.after : rm.before); scene.classList.remove('dark'); api.ctx.later(flip, pz.look * 1000); }, 150);
        };
        api.ctx.later(flip, pz.look * 1000);
      };
      // Not found: show where the change is, then the next room.
      const give = (rm, s) => {
        open = false; loop++; r++;
        api.miss();
        fill(wrap, rm.after);
        scene.classList.remove('dark');
        if (s) s.classList.add('bad');
        rm.where.forEach((w) => wrap.querySelector(`.oda-slot[data-i="${w}"]`).classList.add('show'));
        t.penalty(s ? { gone: 'Oradan bir eşya gidip geliyordu', new: 'Oraya bir eşya gelip gidiyordu', colour: 'Rengi değişen oydu', swap: 'Yer değiştirenler onlardı' }[rm.type] : 'Buradaydı');
        api.ctx.later(next, PENALTY * 1000 + 300);
      };
      const touch = (i, s) => {
        if (!open || t.locked()) return;
        const rm = pz.rooms[r % pz.rooms.length];
        if (!rm.where.includes(i)) return give(rm, s);
        open = false; loop++; r++;
        fill(wrap, rm.after.some((x) => x.at === i) ? rm.after : rm.before);
        scene.classList.remove('dark');
        wrap.querySelector(`.oda-slot[data-i="${i}"]`).classList.add('hit');
        found++;
        t.flash('good');
        t.label(`Oda ${Math.min(found + 1, need)}/${need}`);
        if (found >= need) return api.done();
        api.step(found);
        api.ctx.later(next, 480);
      };
      wrap.addEventListener('pointerdown', (e) => { const s = e.target.closest('.oda-slot'); if (!s) return; e.preventDefault(); touch(+s.dataset.i, s); });
      t.label(`Oda 1/${need}`);
      t.board.append(scene);
      next();
    },
    demo(el, ctx) {
      const wrap = shelves(3, 2), scene = h('div', { class: 'oda-room' }, wrap, h('div', { class: 'oda-blink' }));
      const before = [{ at: 0, k: 'vazo', c: COLS[0] }, { at: 2, k: 'saat', c: COLS[1] }, { at: 3, k: 'bitki', c: COLS[2] }, { at: 4, k: 'mum', c: COLS[5] }, { at: 5, k: 'kitap', c: COLS[4] }];
      const after = before.filter((x) => x.k !== 'saat'), f = finger(scene);
      let k = 0;
      const step = () => {
        const p = k % 4;
        if (p === 0) { fill(wrap, before); scene.classList.remove('dark'); f.off(); }
        // The blink is as quick as in play: lids shut, the room changes behind them, lids open.
        if (p === 1) { scene.classList.add('dark'); ctx.later(() => { fill(wrap, after); scene.classList.remove('dark'); }, 150); }
        if (p === 3) { const s = wrap.querySelector('.oda-slot[data-i="2"]'); f.at(s, 0.5, 0.55, 0, true); f.press(); s.classList.add('hit'); }
        k++;
      };
      step();
      ctx.every(step, 800);
      el.append(board(scene));
      el.lastChild.classList.add('dark', 'st-room');
    },
  });
})();
