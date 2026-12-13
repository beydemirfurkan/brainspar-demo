// Ayır: a card with a coloured shape, two bins below. Sometimes the bins are paint buckets (sort by colour), sometimes
// they flip into stencils with shaped holes (sort by shape). Drag the card into the bin it fits. Sixteen cards.
// The bins say the rule, so there is nothing to remember; the switch is the game. Level 6 adds a slot for cards that fit neither.
(function () {
  'use strict';
  const { h, table, board, finger, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 16;
  const COLS = { red: '#FF5A4E', blue: '#3D8BFF', gold: '#FFC23D', green: '#2FD07A' };
  const SHAPES = {
    daire: '<circle cx="30" cy="30" r="22"/>',
    kare: '<rect x="9" y="9" width="42" height="42" rx="5"/>',
    ucgen: '<path d="M30 7 54 51H6z"/>',
    yildiz: '<path d="M30 5l7 16 17 2-13 11 4 17-15-9-15 9 4-17L6 23l17-2z"/>',
  };
  // A shape as a glossy stone: its colour, a darker edge, light falling on its upper half. A stencil's hole has no gloss.
  const shapeSvg = (s, fill, cls) => `<svg viewBox="0 0 60 60" class="${cls || ''}" aria-hidden="true"><defs><linearGradient id="ayH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `<g fill="${fill}" stroke="${cls ? 'rgba(0,0,0,.25)' : 'rgba(0,0,0,.3)'}" stroke-width="1.6" stroke-linejoin="round">${SHAPES[s]}</g>${cls ? '' : `<g fill="url(#ayH)">${SHAPES[s]}</g>`}</svg>`;
  // The card's shape is a grey glazed render (img/ayir); the colour is laid over it in CSS, like the things in Oda.
  const token = (s, c) => `<i class="ay-tok" style="--c:${c};background-image:url(img/ayir/${s}.png);-webkit-mask-image:url(img/ayir/${s}.png);mask-image:url(img/ayir/${s}.png)"></i>`;
  const CK = Object.keys(COLS), SK = Object.keys(SHAPES);

  A.addGame({
    id: 'ayir', name: 'Ayır', kind: 'race', steps: N, baseStep: 1.35,
    stepAt: (level) => 1.35 + level * 0.06,
    rule: 'Kartı uyduğu sepete sürükle: kovalarda renk, kalıplarda şekil.',
    hint: 'Sepetler arada kovadan kalıba döner; kartı o anki sepete göre ayır. Yanlış sepet kısa bir an bekletir.',
    tip: 'Karta bakmadan önce sepetlere bak: kova mı, kalıp mı?',
    twists: [{ at: 3, name: 'Sık değişim', text: 'Sepetler daha sık kovadan kalıba döner.' }, { at: 6, name: 'Hiçbiri', text: 'Bazı kartlar iki sepete de uymaz: onları yukarı at.' }],
    make(level, rng, gl) {
      const often = gl >= 3, none = gl >= 6;
      let mode = rng.rnd(2) ? 'colour' : 'shape', left = 0, pair = null;
      const pick2 = (keys) => { const a = rng.rnd(keys.length); let b = rng.rnd(keys.length - 1); if (b >= a) b++; return [keys[a], keys[b]]; };
      const cards = Array.from({ length: N }, () => {
        if (left <= 0 || !pair) {
          if (pair) mode = mode === 'colour' ? 'shape' : 'colour';
          pair = { cols: pick2(CK), shapes: pick2(SK) };
          left = often ? 2 + rng.rnd(2) : 4 + rng.rnd(3);
        }
        left--;
        const odd = none && rng.float() < 0.22;
        const side = rng.rnd(2);
        // The card matches one bin under the rule in force and, half the time, the other bin under the other rule.
        let col = mode === 'colour' ? pair.cols[side] : pair.cols[rng.rnd(2)];
        let shape = mode === 'shape' ? pair.shapes[side] : pair.shapes[rng.rnd(2)];
        if (odd) { if (mode === 'colour') col = CK.filter((c) => !pair.cols.includes(c))[rng.rnd(2)]; else shape = SK.filter((s) => !pair.shapes.includes(s))[rng.rnd(2)]; }
        return { mode, pair, col, shape, side: odd ? -1 : side };
      });
      return { cards, none };
    },
    practicePuzzle() { return Object.assign(this.make(0, Lab.ui.seeded(4), 1), { need: 8 }); },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'sort' });
      const need = pz.need || pz.cards.length;
      const bins = [0, 1].map((k) => h('div', { class: 'ay-bin b' + k }));
      const up = pz.none ? h('div', { class: 'ay-none' }, h('span', null, 'Hiçbiri')) : null;
      const card = h('div', { class: 'ay-card' });
      const yard = h('div', { class: 'ay-yard' }, up, card, h('div', { class: 'ay-bins' }, bins));
      let i = 0, mode = null, drag = null, done = false;
      const dress = (c) => {
        const flip = mode !== null && mode !== c.mode;
        mode = c.mode;
        bins.forEach((b, k) => {
          const fill = () => {
            b.className = 'ay-bin b' + k + ' ' + (mode === 'colour' ? 'bucket' : 'stencil');
            b.innerHTML = mode === 'colour' ? `<span class="ay-paint" style="--c:${COLS[c.pair.cols[k]]}"></span>` : shapeSvg(c.pair.shapes[k], '#1A2148', 'ay-holes');
          };
          if (flip) { b.classList.add('flip'); api.ctx.later(fill, 130); api.ctx.later(() => b.classList.remove('flip'), 260); } else fill();
        });
        if (flip) t.note(mode === 'colour' ? 'Kovalar: renge göre' : 'Kalıplar: şekle göre', 'good');
        t.read(mode === 'colour' ? 'RENK' : 'ŞEKİL');
      };
      const show = () => {
        const c = pz.cards[i];
        dress(c);
        card.innerHTML = token(c.shape, COLS[c.col]);
        card.style.transform = '';
        card.className = 'ay-card in';
        t.label(`Kart ${i + 1}/${need}`);
      };
      const judge = (where) => {
        const c = pz.cards[i];
        if (where === null) { card.style.transform = ''; card.classList.add('back'); return; }
        if (where !== c.side) {
          api.miss();
          card.style.transform = ''; card.classList.add('back'); card.dataset.dx = card.dataset.dy = 0;
          t.penalty(c.side === -1 ? 'Bu ikisine de uymuyordu' : mode === 'colour' ? 'Renge bak' : 'Şekle bak');
          return;
        }
        const target = where === -1 ? up : bins[where];
        const r = target.getBoundingClientRect(), cr = card.getBoundingClientRect();
        card.style.transform = `translate(${r.left + r.width / 2 - (cr.left + cr.width / 2) + (parseFloat(card.dataset.dx) || 0)}px, ${r.top + r.height / 2 - (cr.top + cr.height / 2) + (parseFloat(card.dataset.dy) || 0)}px) scale(0.3)`;
        card.classList.add('drop', mode === 'colour' ? 'dip' : 'through');
        t.flash('good');
        i++;
        if (i >= need) { done = true; return api.done(); }
        api.step(i);
        api.ctx.later(show, 230);
      };
      // The card follows the finger one to one; where it is let go decides.
      const over = (x, y) => {
        const hitIn = (node) => { if (!node) return false; const r = node.getBoundingClientRect(); return x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; };
        if (hitIn(bins[0])) return 0;
        if (hitIn(bins[1])) return 1;
        if (up && hitIn(up)) return -1;
        return null;
      };
      card.addEventListener('pointerdown', (e) => {
        if (done || t.locked()) return;
        e.preventDefault();
        drag = { x: e.clientX, y: e.clientY };
        card.classList.remove('in', 'back');
        card.classList.add('held');
        try { card.setPointerCapture(e.pointerId); } catch (_) {}
      });
      card.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        card.dataset.dx = dx; card.dataset.dy = dy;
        card.style.transform = `translate(${dx}px, ${dy}px)`;
        const o = over(e.clientX, e.clientY);
        bins.forEach((b, k) => b.classList.toggle('near', o === k));
        if (up) up.classList.toggle('near', o === -1);
      });
      const release = (e) => {
        if (!drag) return;
        drag = null;
        card.classList.remove('held');
        bins.forEach((b) => b.classList.remove('near'));
        if (up) up.classList.remove('near');
        const o = over(e.clientX, e.clientY);
        if (o === null) card.dataset.dx = card.dataset.dy = 0;
        judge(o);
      };
      card.addEventListener('pointerup', release);
      card.addEventListener('pointercancel', () => { drag = null; card.classList.remove('held'); card.style.transform = ''; });
      api.keys((e) => { if (e.key === 'ArrowLeft') judge(0); if (e.key === 'ArrowRight') judge(1); if (e.key === 'ArrowUp' && up) judge(-1); });
      el.style.touchAction = 'none';
      t.board.append(yard);
      t.say('Kartı sürükle');
      show();
    },
    demo(el, ctx) {
      const bins = [0, 1].map((k) => h('div', { class: 'ay-bin b' + k }));
      const card = h('div', { class: 'ay-card' });
      const yard = h('div', { class: 'ay-yard' }, card, h('div', { class: 'ay-bins' }, bins));
      const set = (m) => bins.forEach((b, k) => { b.className = 'ay-bin b' + k + ' ' + (m ? 'bucket' : 'stencil'); b.innerHTML = m ? `<span class="ay-paint" style="--c:${[COLS.blue, COLS.red][k]}"></span>` : shapeSvg(['yildiz', 'daire'][k], '#1A2148', 'ay-holes'); });
      // The card flies to the bin's real place, so the example works at any card size.
      const toward = (b) => { card.style.transform = ''; const r = bins[b].getBoundingClientRect(), c = card.getBoundingClientRect(); card.style.transform = `translate(${r.left + r.width / 2 - c.left - c.width / 2}px, ${r.top + r.height / 2 - c.top - c.height / 2}px) scale(0.4)`; };
      let k = 0;
      ctx.every(() => {
        const p = k % 6;
        // The finger rides on the card: it holds it and carries it into the bin.
        if (p === 0) { set(true); card.innerHTML = token('daire', COLS.blue); card.style.transform = ''; card.className = 'ay-card in'; finger(card).pct(55, 60, true); }
        if (p === 1) toward(0);
        if (p === 3) { set(false); card.innerHTML = token('daire', COLS.blue); card.style.transform = ''; card.className = 'ay-card in'; finger(card).pct(55, 60, true); }
        if (p === 4) toward(1);
        k++;
      }, 700);
      el.append(board(yard));
      el.lastChild.classList.add('dark', 'st-sort');
    },
  });
})();
