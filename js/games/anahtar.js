// Anahtar: a door with a keyhole in some shape, and the key in the same shape turned another way. Drag sideways to
// turn the key a quarter at a time; let go and it is tried. Right: the key slides in, the door swings open, the next
// door is behind it. Wrong: the key jams and the board holds. Ten doors.
(function () {
  'use strict';
  const { h, table, board, finger, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 10;
  const STEP = 60; // pixels of sideways drag for a quarter turn
  // Shapes with no turn that looks the same, so every angle is a different key.
  const FIVE = {
    F: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], L: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]], N: [[1, 0], [1, 1], [0, 2], [1, 2], [0, 3]],
    P: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], Y: [[1, 0], [0, 1], [1, 1], [1, 2], [1, 3]], T: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
    U: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], V: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], W: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],
  };
  const SIX = {
    A: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2], [1, 3]], B: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2]], C: [[1, 0], [0, 1], [1, 1], [2, 1], [2, 2], [2, 3]],
    D: [[0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [0, 1]], E: [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 0]],
  };
  // A shape turned by q quarter turns clockwise, moved so its box starts at 0,0.
  const turn = (cells, q) => {
    let c = cells.map((p) => p.slice());
    for (let i = 0; i < ((q % 4) + 4) % 4; i++) c = c.map(([x, y]) => [-y, x]);
    const mx = Math.min(...c.map((p) => p[0])), my = Math.min(...c.map((p) => p[1]));
    return c.map(([x, y]) => [x - mx, y - my]);
  };
  // A round vault door: steel face, a rim, twelve bolts, the locking bars behind the plate, the door's number on top.
  const BOLTS = Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6 + Math.PI / 12; return `<circle cx="${(100 + 83 * Math.cos(a)).toFixed(1)}" cy="${(100 + 83 * Math.sin(a)).toFixed(1)}" r="4.4" fill="url(#anB)"/>`; }).join('');
  const vault = (n) => h('div', { class: 'an-vault', html: `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>` +
    `<radialGradient id="anS" cx="36%" cy="28%" r="85%"><stop offset="0" stop-color="#6E7BAA"/><stop offset=".5" stop-color="#2F3862"/><stop offset="1" stop-color="#161B36"/></radialGradient>` +
    `<radialGradient id="anB" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#EEF1FA"/><stop offset="1" stop-color="#5E6890"/></radialGradient>` +
    `<linearGradient id="anR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A3ADD3"/><stop offset=".5" stop-color="#4A5380"/><stop offset="1" stop-color="#1E2443"/></linearGradient></defs>` +
    `<circle cx="100" cy="100" r="99" fill="url(#anR)"/><circle cx="100" cy="100" r="93" fill="url(#anS)"/>` +
    `<path d="M100 26v148M26 100h148M48 48l104 104M152 48 48 152" stroke="#0C1026" stroke-opacity=".45" stroke-width="6" stroke-linecap="round"/>` +
    `<circle cx="100" cy="100" r="70" fill="none" stroke="#0C1026" stroke-opacity=".5" stroke-width="2.5"/><circle cx="100" cy="100" r="67.5" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1.5"/>` +
    BOLTS + `<text x="100" y="47" text-anchor="middle" font-size="11" font-weight="800" letter-spacing="2" fill="#B9C3E6" fill-opacity=".8" font-family="ui-monospace, Menlo, monospace">${String(n).padStart(2, '0')}</text></svg>` });
  // Cells drawn in a 4×4 box, centred, so turning the box with CSS turns the shape about its middle.
  const draw = (cls, cells) => {
    const w = Math.max(...cells.map((p) => p[0])) + 1, hh = Math.max(...cells.map((p) => p[1])) + 1;
    return h('div', { class: cls }, cells.map(([x, y]) => h('i', { style: { left: ((x + (4 - w) / 2) * 25) + '%', top: ((y + (4 - hh) / 2) * 25) + '%' } })));
  };

  A.addGame({
    id: 'anahtar', name: 'Anahtar', kind: 'race', steps: N, baseStep: 2.3,
    stepAt: (level) => 2.3 + level * 0.12,
    rule: 'Anahtarı yana sürükleyerek çevir, deliğe uyunca bırak.',
    hint: 'Bıraktığın an anahtar denenir. Uymazsa takılır ve kısa bir an beklersin.',
    tip: 'Çevirmeden önce kaç çeyrek gerektiğini kafanda bul, sonra tek hamlede çevir.',
    twists: [{ at: 3, name: 'Altılı anahtar', text: 'Anahtarlar altı parçalı olur, çoğu ters durur.' }, { at: 6, name: 'Kapanan delik', text: 'Delik kısa görünür, sonra kapanır.' }],
    make(level, rng, gl) {
      const set = gl >= 3 ? SIX : FIVE, names = Object.keys(set);
      return {
        hide: gl >= 6,
        locks: Array.from({ length: N }, () => {
          const shape = set[names[rng.rnd(names.length)]], hole = rng.rnd(4);
          // The key never starts right; on level 3 it is upside down more often.
          const off = gl >= 3 && rng.float() < 0.5 ? 2 : 1 + rng.rnd(3);
          return { shape, hole, key: (hole + off) % 4 };
        }),
      };
    },
    practicePuzzle() { return { hide: false, need: 5, locks: [['L', 1, 2], ['P', 0, 1], ['T', 2, 0], ['F', 3, 1], ['Y', 0, 2]].map(([n, hole, key]) => ({ shape: FIVE[n], hole, key })) }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'vault' });
      const need = pz.need || pz.locks.length;
      const door = h('div', { class: 'an-door' }), keyBox = h('div', { class: 'an-keyarea' });
      const stage = h('div', { class: 'an-stage' }, h('div', { class: 'an-doorway' }, door), keyBox);
      let i = 0, q = 0, live = 0, key = null, sx = 0, down = false, moved = false, done = false;
      const set = () => {
        const L = pz.locks[i];
        q = L.key; live = q * 90;
        const plate = h('div', { class: 'an-plate' }, draw('an-hole', turn(L.shape, L.hole)));
        door.replaceChildren(vault(i + 1), plate);
        door.classList.remove('open', 'shut');
        key = draw('an-key', L.shape);
        key.style.setProperty('--a', live + 'deg');
        keyBox.replaceChildren(key, h('i', { class: 'an-swipe' }, h('b'), h('b')));
        t.label(`Kapı ${i + 1}/${need}`);
        if (pz.hide) api.ctx.later(() => { if (pz.locks[i] === L) door.classList.add('shut'); }, 800);
      };
      const tryKey = () => {
        if (t.locked() || done) return;
        q = ((Math.round(live / 90) % 4) + 4) % 4;
        live = Math.round(live / 90) * 90;
        key.style.setProperty('--a', live + 'deg');
        const L = pz.locks[i];
        if (q !== L.hole) {
          api.miss();
          key.classList.remove('jam'); void key.offsetWidth; key.classList.add('jam');
          t.penalty('Uymadı');
          return;
        }
        key.classList.add('in');
        door.classList.remove('shut');
        api.ctx.later(() => door.classList.add('open'), 160);
        t.flash('good');
        i++;
        if (i >= need) { done = true; return api.done(); }
        api.step(i);
        api.ctx.later(set, 520);
      };
      // Sideways drag anywhere on the table turns the key; letting go tries it. A tap without a drag does nothing.
      el.addEventListener('pointerdown', (e) => { if (done || t.locked()) return; down = true; moved = false; sx = e.clientX; });
      el.addEventListener('pointermove', (e) => {
        if (!down || !key) return;
        const dx = e.clientX - sx;
        if (Math.abs(dx) > 8) moved = true;
        key.style.setProperty('--a', (live + (dx / STEP) * 90) + 'deg');
        key.classList.add('turning');
      });
      const up = (e) => {
        if (!down) return;
        down = false;
        if (!key) return;
        key.classList.remove('turning');
        if (!moved) { key.style.setProperty('--a', live + 'deg'); return; }
        live += ((e.clientX - sx) / STEP) * 90;
        tryKey();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', (e) => { down = false; if (key) { key.classList.remove('turning'); key.style.setProperty('--a', live + 'deg'); } });
      api.keys((e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); live += e.key === 'ArrowRight' ? 90 : -90; key.style.setProperty('--a', live + 'deg'); }
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tryKey(); }
      });
      el.style.touchAction = 'none';
      t.board.append(stage);
      t.say(pz.hide ? 'Deliği aklında tut, çevir, bırak' : 'Yana sürükle, çevir, bırak');
      set();
    },
    demo(el, ctx) {
      const door = h('div', { class: 'an-door' }), keyBox = h('div', { class: 'an-keyarea' });
      const shape = FIVE.L, stage = h('div', { class: 'an-stage' }, h('div', { class: 'an-doorway' }, door), keyBox), f = finger(stage);
      let k = 0, key;
      const step = () => {
        const p = k % 4;
        if (p === 0) {
          door.replaceChildren(vault(3), h('div', { class: 'an-plate' }, draw('an-hole', turn(shape, 1))));
          door.classList.remove('open');
          key = draw('an-key', shape); key.style.setProperty('--a', '0deg');
          keyBox.replaceChildren(key, h('i', { class: 'an-swipe' }, h('b'), h('b')));
        }
        // The finger lands left of the key and slides right: the key turns with it, then goes in.
        if (p === 0) requestAnimationFrame(() => f.at(keyBox, 0.3, 0.45, 0, true));
        if (p === 1) { key.style.setProperty('--a', '90deg'); f.at(keyBox, 0.7, 0.45); }
        if (p === 2) { key.classList.add('in'); door.classList.add('open'); f.off(); }
        k++;
      };
      step();
      ctx.every(step, 850);
      el.append(board(stage));
      el.lastChild.classList.add('dark', 'st-vault');
    },
  });
})();
