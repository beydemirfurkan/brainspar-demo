// Yön: a big arrow. Swipe the way it points (or press the arrow keys). A red arrow means the other way.
// Sixteen arrows; red ones start early and come more often in higher leagues. A wrong swipe holds the board for a moment.
(function () {
  'use strict';
  const { h, table, board, PENALTY } = Lab.ui;
  const A = window.Arena;
  const N = 16, DIRS = ['U', 'R', 'D', 'L'], TURN = { U: 0, R: 90, D: 180, L: 270 }, BACK = { U: 'D', D: 'U', L: 'R', R: 'L' };
  const NAME = { U: 'yukarı', D: 'aşağı', L: 'sola', R: 'sağa' };
  const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // A red card says what it means; while the rule is new, its label also shows the way to swipe.
  // flank: two small arrows beside the card that point elsewhere, to be ignored; at: where the card sits, off centre.
  const arrow = (d, red, help, flank, at) => h('div', { class: 'arrowcard' + (red ? ' red' : '') + (flank ? ' flanked' : ''), style: { '--r': TURN[d] + 'deg', left: at ? at[0] + '%' : null, top: at ? at[1] + '%' : null } },
    h('span', { class: 'main', html: SVG }),
    flank ? flank.map((f, k) => h('i', { class: 'flank ' + (k ? 'fr' : 'fl'), style: { '--r': TURN[f] + 'deg' }, html: SVG })) : null,
    red ? h('em', null, 'TERSİNE', help ? h('i', { style: { '--r': TURN[BACK[d]] + 'deg' }, html: SVG }) : null) : null);

  A.addGame({
    id: 'yon', name: 'Yön', kind: 'race', steps: N, baseStep: 0.6,
    stepAt: (level) => 0.6 + level * 0.05,
    rule: 'Okun yönüne kaydır, kırmızı okta tersine.',
    hint: 'Ekranın her yerinden kaydırabilirsin. Yanlış yön kısa bir an bekletir.',
    tip: 'Kırmızıyı gördüğün an elini durdur: önce rengi, sonra yönü oku.',
    // Red arrows are the game from the first round; level 3 adds small decoy arrows beside the card; level 6 shows each arrow for half a second.
    twists: [{ at: 3, name: 'Yan oklar', text: 'Büyük okun yanında başka yöne bakan küçük oklar çıkar; sadece büyük ok sayılır.' }, { at: 6, name: 'Kaybolan ok', text: 'Ok yarım saniye görünür, sonra kaybolur.' }],
    make(level, rng, gl) {
      const lv = level || 0, decoys = gl >= 3;
      // Every card after the second sits a little off centre, so the eye has to find it before it can read it; from level 3,
      // from the fourth arrow, most cards come with two small arrows beside them pointing other ways.
      return { first: gl <= 1, fade: gl >= 6, arrows: Array.from({ length: N }, (_, i) => {
        const d = DIRS[rng.rnd(4)], red = i >= 2 && rng.float() < 0.3 + lv * 0.08, send = red ? BACK[d] : d;
        const others = DIRS.filter((x) => x !== send);
        const flank = decoys && i >= 3 && rng.float() < 0.65 ? [others[rng.rnd(3)], others[rng.rnd(3)]] : null;
        const at = i >= 2 ? [Math.round((rng.float() - 0.5) * 24), Math.round((rng.float() - 0.5) * 30)] : null;
        return { d, red, flank, at };
      }) };
    },
    mount(el, pz, api) {
      const t = table(el);
      let i = 0;
      const stage = h('div', { class: 'arrowstage' });
      const go = (d) => {
        if (t.locked()) return;
        const a = pz.arrows[i], want = a.red ? BACK[a.d] : a.d;
        const card = stage.querySelector('.arrowcard:not(.out)');
        if (d !== want) {
          api.miss();
          if (card) { card.style.removeProperty('--drag'); card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope'); }
          t.penalty(a.red ? 'Kırmızı: tersine' : 'Öbür yöne');
          return;
        }
        // The card flies off the way it was sent while the next one pops in under it.
        if (card) {
          card.style.removeProperty('--drag');
          card.style.setProperty('--fx', { U: '0,-160%', D: '0,160%', L: '-160%,0', R: '160%,0' }[d]);
          card.classList.add('out');
          api.ctx.later(() => card.remove(), 220);
        }
        i++;
        if (i >= N) return api.done();
        api.step(i);
        show();
      };
      // The first two red arrows of a round get the faint helper until the game has been played a few times.
      const learning = !!pz.first;
      let reds = 0;
      const show = () => {
        const a = pz.arrows[i];
        t.label(`Ok ${i + 1}/${N}`);
        const help = a.red && learning && reds < 2;
        if (a.red) reds++;
        stage.querySelectorAll('.arrowcard:not(.out)').forEach((c) => c.remove());
        stage.append(arrow(a.d, a.red, help, a.flank, a.at));
        if (pz.fade) { const card = stage.lastChild, at = i; api.ctx.later(() => { if (i === at && card.isConnected) card.classList.add('gone'); }, 500); }
        if (help) t.note('Kırmızı ok: tersine kaydır', 'bad');
      };
      // A swipe anywhere on the table, finger or mouse: the card follows the drag a little, and once the move is long enough
      // its longer axis decides, without waiting for the finger to lift.
      let sx = 0, sy = 0, down = false;
      const live = () => stage.querySelector('.arrowcard:not(.out)');
      el.addEventListener('pointerdown', (e) => { down = true; sx = e.clientX; sy = e.clientY; });
      el.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - sx, dy = e.clientY - sy, c = live();
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 34) {
          down = false;
          go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
          return;
        }
        if (c) c.style.setProperty('--drag', `${dx * 0.5}px, ${dy * 0.5}px`);
      });
      const lift = () => { down = false; const c = live(); if (c) c.style.removeProperty('--drag'); };
      el.addEventListener('pointerup', lift);
      el.addEventListener('pointercancel', lift);
      el.style.touchAction = 'none';
      A.dirKeys(go);
      t.board.append(stage);
      t.say('Okun yönüne kaydır, kırmızıda tersine');
      show();
    },
    demo(el, ctx) {
      const stage = h('div', { class: 'arrowstage' });
      // A finger slides the way the arrow points and the card flies off; on the red card it slides the other way.
      const seq = [['R'], ['U'], ['L', 1], ['D']], FX = { U: '0,-160%', D: '0,160%', L: '-160%,0', R: '160%,0' };
      let n = 0;
      const show = () => {
        const [d, red] = seq[n % seq.length], to = red ? BACK[d] : d, card = arrow(d, !!red), hand = h('i', { class: 'swipehand', style: { '--to': { U: '0,-46px', D: '0,46px', L: '-46px,0', R: '46px,0' }[to] } });
        stage.replaceChildren(card, hand);
        ctx.later(() => { card.style.setProperty('--fx', FX[to]); card.classList.add('out'); }, red ? 900 : 620);
        n++;
      };
      show();
      ctx.every(show, 1300);
      el.append(board(stage));
    },
  });
})();
