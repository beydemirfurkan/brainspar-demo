// The workshop: the village's own game. Wood and stone are not spent as numbers: each pile gives a piece for one of them, and
// two pieces of the same kind put together become the next one (wood: planks, beam, roof; stone: wall, column, arch).
// Buildings ask for pieces, so a village is built out of what the player made on this board, not chosen from a list.
// There is no clock, no opponent and no way to lose here: the quiet half of the game. Everything else feeds it: groves and the
// big log bring wood, matches and seals bring stone.
(function () {
  'use strict';
  const { h, btn } = Lab.ui;
  const A = window.Arena;
  const B = (A.bench = {});

  B.COLS = 5;
  B.SIZE = 25;
  B.TOP = 4; // the last piece of a chain; it does not merge further
  B.CHAINS = {
    w: { raw: 'wood', names: ['Odun', 'Kalas', 'Kiriş', 'Çatı'] },
    s: { raw: 'stone', names: ['Taş', 'Duvar', 'Sütun', 'Kemer'] },
  };
  // A piece is two characters: its chain and its step ('w3'). worth: how many of the raw thing went into it.
  B.part = (id) => { const c = B.CHAINS[id[0]], tier = +id[1]; return c && tier >= 1 && tier <= B.TOP ? { id, chain: id[0], tier, raw: c.raw, name: c.names[tier - 1], worth: 2 ** (tier - 1) } : null; };
  B.pic = (id, size) => A.pic(id === 'w1' ? 'village/odun' : id === 's1' ? 'ui/stone' : 'bench/' + id, size);

  // ---- State: twenty-five cells, each empty or holding one piece ----
  const cells = () => A.state.village.bench.cells;
  B.blank = () => ({ cells: Array(B.SIZE).fill(null) });
  B.count = (id) => cells().reduce((n, x) => n + (x === id ? 1 : 0), 0);
  // Pieces leave the board for a building; nothing is taken unless all of them are there.
  B.take = (id, n) => {
    const c = cells();
    if (B.count(id) < n) return false;
    for (let i = c.length - 1; i >= 0 && n > 0; i--) if (c[i] === id) { c[i] = null; n--; }
    return true;
  };
  // The empty cell nearest a pile: wood lands from the bottom left, stone from the bottom right, so like gathers with like.
  const free = (chain) => {
    const c = cells(), tx = chain === 'w' ? 0 : B.COLS - 1, ty = B.SIZE / B.COLS - 1;
    let best = -1, far = 1e9;
    c.forEach((x, i) => { if (x) return; const d = Math.abs((i % B.COLS) - tx) + Math.abs(Math.floor(i / B.COLS) - ty); if (d < far) { far = d; best = i; } });
    return best;
  };
  // One of the raw thing becomes a first piece. Returns the cell, 'full' or 'none'.
  B.draw = (chain) => {
    const S = A.state, raw = B.CHAINS[chain].raw, i = free(chain);
    if (i < 0) return 'full';
    if (S[raw] < 1) return 'none';
    S[raw] -= 1;
    cells()[i] = chain + '1';
    A.save();
    return i;
  };
  // A piece put on a cell: the same kind becomes the next piece, an empty cell takes it, anything else changes places with it.
  B.act = (from, to) => {
    const c = cells(), a = c[from], b = c[to];
    if (from === to || !a) return null;
    if (a === b && +a[1] < B.TOP) { c[to] = a[0] + (+a[1] + 1); c[from] = null; A.save(); return 'merge'; }
    c[to] = a; c[from] = b || null;
    A.save();
    return b ? 'swap' : 'move';
  };
  // A piece put back on its pile: all that went into it comes back, so a wrong merge costs nothing.
  B.back = (i) => {
    const c = cells(), p = c[i] && B.part(c[i]);
    if (!p) return 0;
    A.state[p.raw] += p.worth; c[i] = null;
    A.save();
    return p.worth;
  };
  // Two cells that would merge, or null.
  B.pair = () => {
    const c = cells(), seen = {};
    for (let i = 0; i < c.length; i++) { const x = c[i]; if (!x || +x[1] >= B.TOP) continue; if (seen[x] != null) return [seen[x], i]; seen[x] = i; }
    return null;
  };

  // What the village asks for next: the first empty plot, else a floor whose condition is met. { pic, name, price, go }.
  B.order = () => {
    const Y = A.yard, y = A.state.yard, S = A.state;
    const slot = y.slots.findIndex((s, i) => !s && Y.open(i));
    if (slot >= 0) return { plot: true, name: 'Yeni yapı', price: Y.firstCost(), go: () => A.go('yardpick', slot) };
    const up = y.slots.find((s) => s && s.f < 2 && !Y.kind(s.k).need(S));
    if (up) return { pic: 'yard/' + up.k, name: Y.kind(up.k).name + ': 2. kat', price: Y.SECOND, go: () => A.go('palace', { at: 'avlu' }) };
    // A league's monument, on land that has opened.
    const K = A.village, w = K.WARDS.find((x) => x.anit && K.reach() >= x.l && !S.village.anit[x.l]);
    if (w) return { pic: 'leagues/' + w.l, name: A.LEAGUES[w.l] + ' anıtı', price: w.anit, go: () => A.go('palace', { fresh: ['anit-' + w.l], at: 'avlu' }) };
    return null;
  };

  // ---- The workshop as it stands in the village: the one place where the village gets built, so it is the largest thing
  // after the palace. When there is work in it (two pieces to put together, or stone and wood in hand that the next building
  // needs) its plate turns play-green and it carries what is waiting. ----
  B.spot = () => {
    const S = A.state, n = cells().filter(Boolean).length, pr = B.pair(), id = pr && cells()[pr[0]], o = B.order();
    const raw = !pr && o && !A.yard.can(o.price) && cells().some((x) => !x) ? ['w1', 's1'].filter((x) => S[B.part(x).raw] > 0) : [];
    const todo = !!pr || raw.length > 0;
    return h('button', { class: 'ky-obj ky-bench' + (todo ? ' todo' : ''), type: 'button', 'aria-label': `Atölye: ${n} parça` + (pr ? ', birleşecek iki parça var' : raw.length ? ', parçaya çevrilecek malzemen var' : ''), onclick: () => A.go('bench') },
      A.pic('bench/atolye', 112),
      pr ? h('span', { class: 'ky-bub bn-mark' }, B.pic(id, 22), B.pic(id, 22)) : raw.length ? h('span', { class: 'ky-bub bn-mark' }, raw.map((x) => B.pic(x, 22))) : null,
      h('span', { class: 'ky-tag' }, 'Atölye'));
  };

  // ---- The board ----
  A.screens.bench = () => {
    const S = A.state, el = A.stage('palace');
    let sel = -1, drag = null, ate = false;
    const set = (box, ...kids) => box.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
    const board = h('div', { class: 'bn-board', role: 'group', 'aria-label': 'Atölye tahtası' });
    const orderBox = h('div', { class: 'bn-order' });
    const tallies = h('div', { class: 'row' });
    const piles = ['w', 's'].map((chain) => h('button', { class: 'bn-pile ' + chain, type: 'button', 'data-pile': chain },
      B.pic(chain + '1', 54), h('b'), h('span', null, chain === 'w' ? 'Odun' : 'Taş')));

    const paintPiles = () => {
      const room = cells().some((x) => !x);
      piles.forEach((p) => {
        const chain = p.dataset.pile, n = S[B.CHAINS[chain].raw];
        p.querySelector('b').textContent = n;
        p.classList.toggle('off', !n || !room);
        p.setAttribute('aria-label', `${chain === 'w' ? 'Odun' : 'Taş'} yığını: ${n}. Dokun, bir parça çıkar`);
      });
      set(tallies, A.yard.stoneChip(), A.village.tally());
    };
    const paintOrder = () => {
      const o = B.order();
      if (!o) return set(orderBox, h('span', { class: 'bn-done' }, A.icon('check', 18), 'Köyün istediği her şey kuruldu'));
      const ready = A.yard.can(o.price);
      set(orderBox,
        h('span', { class: 'bn-what' }, o.plot ? h('span', { class: 'ky-spot' }, h('i', null, '+')) : A.pic(o.pic, 46)),
        h('span', { class: 'bn-needs' }, Object.keys(o.price).map((k) => {
          const have = Math.min(A.yard.have(k), o.price[k]);
          return h('span', { class: 'bn-need' + (have >= o.price[k] ? ' ok' : '') }, B.pic(k, 38), h('b', null, `${have}/${o.price[k]}`));
        })),
        h('button', { class: 'btn small primary' + (ready ? '' : ' cant'), type: 'button', 'aria-label': o.name + (ready ? ': kur' : ': parçalar eksik'),
          onclick: (e) => (ready ? o.go() : A.short(o.price, e.currentTarget, true)) }, 'Kur'));
      orderBox.classList.toggle('ready', ready);
    };
    const paint = (popped) => {
      const c = cells();
      set(board, c.map((x, i) => {
        const p = x && B.part(x);
        return h('button', { class: 'bn-cell' + (p ? ' has' : '') + (i === sel ? ' sel' : '') + (i === popped ? ' pop' : ''), type: 'button', 'data-cell': i,
          'aria-label': p ? p.name + (i === sel ? ', seçili' : '') : 'Boş' }, p ? B.pic(x, 52) : null);
      }));
      paintPiles();
      paintOrder();
    };
    // Whatever happened, said with a sound and shown where it happened.
    const done = (what, to) => {
      sel = -1;
      if (what === 'merge') { A.fx.play('place'); A.fx.buzz('ok'); }
      paint(what === 'merge' ? to : -1);
    };
    const toPile = (i, chain) => {
      const x = cells()[i];
      if (!x || x[0] !== chain) return false;
      B.back(i);
      done('back');
      return true;
    };
    // A touch: the first one picks a piece up, the second one puts it down.
    board.addEventListener('click', (e) => {
      if (ate) { ate = false; return; }
      const cell = e.target.closest('[data-cell]');
      if (!cell) return;
      const i = +cell.dataset.cell;
      if (sel < 0) { if (cells()[i]) { sel = i; paint(); } return; }
      if (sel === i) { sel = -1; return paint(); }
      done(B.act(sel, i), i);
    });
    piles.forEach((p) => p.addEventListener('click', () => {
      const chain = p.dataset.pile;
      if (sel >= 0 && toPile(sel, chain)) return;
      const r = B.draw(chain);
      if (r === 'none') return A.short({ [B.CHAINS[chain].raw]: 1 }, p);
      if (r === 'full') { p.classList.remove('nope'); void p.offsetWidth; p.classList.add('nope'); A.fx.play('bad'); return Lab.ui.toast(B.pair() ? 'Tahta dolu: iki aynı parçayı birleştir.' : 'Tahta dolu: bir parçayı yığınına geri sürükle.'); }
      sel = -1;
      paint(r);
    }));
    // A drag: the piece follows the finger and lands on the cell, or the pile, under it.
    const phone = document.getElementById('phone');
    board.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('[data-cell]');
      if (!cell || !cells()[+cell.dataset.cell]) return;
      drag = { from: +cell.dataset.cell, x: e.clientX, y: e.clientY, ghost: null, id: e.pointerId };
    });
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
        drag.ghost = h('span', { class: 'bn-ghost', 'aria-hidden': 'true' }, B.pic(cells()[drag.from], 62));
        phone.append(drag.ghost);
        const src = board.querySelector(`[data-cell="${drag.from}"]`);
        if (src) src.classList.add('lifted');
      }
      const r = phone.getBoundingClientRect();
      drag.ghost.style.left = e.clientX - r.left + 'px';
      drag.ghost.style.top = e.clientY - r.top + 'px';
    };
    const drop = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.ghost) return; // it never moved: the click that follows handles it
      d.ghost.remove();
      ate = true;
      setTimeout(() => { ate = false; }, 0);
      const under = e.type === 'pointerup' ? document.elementFromPoint(e.clientX, e.clientY) : null;
      const cell = under && under.closest('[data-cell]'), pile = under && under.closest('[data-pile]');
      if (cell) return done(B.act(d.from, +cell.dataset.cell), +cell.dataset.cell);
      if (pile && toPile(d.from, pile.dataset.pile)) return;
      paint();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    A.ctx.undo(() => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', drop); window.removeEventListener('pointercancel', drop); if (drag && drag.ghost) drag.ghost.remove(); });
    // Left alone for a while, two pieces that belong together lean toward each other.
    A.ctx.every(() => {
      if (sel >= 0 || drag) return;
      const pr = B.pair();
      board.querySelectorAll('.hint').forEach((x) => x.classList.remove('hint'));
      if (pr) pr.forEach((i) => { const x = board.querySelector(`[data-cell="${i}"]`); if (x) { void x.offsetWidth; x.classList.add('hint'); } });
    }, 3200);

    paint();
    A.put(el,
      h('header', { class: 'ky-top bn-top' }, btn('Saray', () => A.go('palace', { at: 'avlu' }), 'small back'), h('h1', null, 'Atölye'), tallies),
      orderBox,
      board,
      h('div', { class: 'bn-piles' }, piles[0], h('span', { class: 'bn-rule', 'aria-hidden': 'true' }, B.pic('w1', 30), B.pic('w1', 30), h('i', null, '→'), B.pic('w2', 34)), piles[1]));
  };
})();
