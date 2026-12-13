// Small shared toolkit: DOM helper, random helpers (plain and seeded), toasts, and the sliding-ball board.
(function () {
  'use strict';
  const Lab = (window.Lab = {});

  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) {
      for (const k in props) {
        const v = props[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'style') for (const s in v) e.style.setProperty(s, v[s]);
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return e;
  }

  const btn = (label, onclick, cls) => h('button', { class: 'btn ' + (cls || ''), type: 'button', onclick }, label);
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const shuffle = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // A deterministic generator (mulberry32): the same seed yields the same puzzle on every device.
  function seeded(seed) {
    let a = (seed >>> 0) || 1;
    const float = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const r = (n) => Math.floor(float() * n);
    return {
      float,
      rnd: r,
      pick: (arr) => arr[r(arr.length)],
      shuffle: (arr) => {
        arr = arr.slice();
        for (let i = arr.length - 1; i > 0; i--) {
          const j = r(i + 1);
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      },
    };
  }
  const plain = { float: Math.random, rnd, pick, shuffle };

  // A notice that drops in from the top: an ink capsule with a mark for its kind ('good', 'bad') or the picture it is given.
  // The same notice again replaces the one on screen; at most two stand at once.
  function toast(msg, kind, pic) {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = h('div', { class: 'toasts', 'aria-live': 'polite' });
      (document.getElementById('phone') || document.body).append(box);
    }
    const key = typeof msg === 'string' ? msg : kind;
    [...box.children].forEach((x) => { if (key && x.dataset.key === key) x.remove(); });
    while (box.children.length > 1) box.firstChild.remove();
    const t = h('div', { class: 'toast ' + (kind || ''), 'data-key': key },
      pic || (kind === 'good' || kind === 'bad' ? h('i', { class: 'sign' }) : null), h('span', null, msg));
    box.append(t);
    setTimeout(() => t.classList.add('out'), 2900);
    setTimeout(() => t.remove(), 3200);
  }

  // ---- Sliding ball: it moves until a wall or the border stops it ----
  const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
  const ARROW = { U: '↑', D: '↓', L: '←', R: '→' };
  const Ice = {
    slide(b, r, c, d) {
      const [dr, dc] = DIRS[d];
      for (;;) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= b.n || nc >= b.n || b.walls.has(nr + ',' + nc)) break;
        r = nr; c = nc;
      }
      return [r, c];
    },
    // Fewest slides from start to a stop exactly on goal, or null.
    solve(b, start, goal) {
      const gk = goal[0] + ',' + goal[1];
      const seen = new Map([[start[0] + ',' + start[1], 0]]);
      const queue = [start];
      while (queue.length) {
        const p = queue.shift();
        const d0 = seen.get(p[0] + ',' + p[1]);
        if (p[0] + ',' + p[1] === gk) return { dist: d0 };
        for (const d in DIRS) {
          const q = Ice.slide(b, p[0], p[1], d);
          const k = q[0] + ',' + q[1];
          if (!seen.has(k)) { seen.set(k, d0 + 1); queue.push(q); }
        }
      }
      return null;
    },
    // Where the ball would stop in each direction, with the cells it crosses. Directions that do not move are left out.
    lands(b, ball) {
      const out = [];
      for (const d in DIRS) {
        const [dr, dc] = DIRS[d];
        const path = [];
        let r = ball[0], c = ball[1];
        for (;;) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nc < 0 || nr >= b.n || nc >= b.n || b.walls.has(nr + ',' + nc)) break;
          r = nr; c = nc;
          path.push([r, c]);
        }
        if (path.length) out.push({ d, to: [r, c], path });
      }
      return out;
    },
    // rng is optional: pass seeded(seed) to get the same board on every device.
    random(n, wmin, wmax, dmin, dmax, rng) {
      const R = rng || plain;
      for (let t = 0; t < 600; t++) {
        const walls = new Set();
        const wc = wmin + R.rnd(wmax - wmin + 1);
        while (walls.size < wc) walls.add(R.rnd(n) + ',' + R.rnd(n));
        const free = [];
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!walls.has(r + ',' + c)) free.push([r, c]);
        const start = R.pick(free), goal = R.pick(free);
        if (start[0] === goal[0] && start[1] === goal[1]) continue;
        const res = Ice.solve({ n, walls }, start, goal);
        if (res && res.dist >= dmin && res.dist <= dmax) return { n, walls, start, goal, min: res.dist };
      }
      // Hand-made fallback so generation can never hang.
      return { n: 6, walls: new Set(['0,3', '2,5', '3,1', '5,4', '4,2']), start: [5, 0], goal: [1, 5], min: 3 };
    },
  };

  // The key under a board: what each mark means. extra: 'burned' and/or 'danger'.
  function iceLegend(extra) {
    const item = (cls, text) => h('span', null, h('i', { class: cls }), text);
    extra = extra || [];
    return h('div', { class: 'key' },
      item('k-ball', 'Top'), item('k-goal', 'Kasa'), item('k-land', 'Topun duracağı yer'),
      extra.includes('burned') ? item('k-burn', 'Yanmış kare') : null,
      extra.includes('danger') ? item('k-danger', 'Rakibe kasayı bırakır') : null);
  }

  function iceView(n, opts) {
    opts = opts || {};
    const el = h('div', { class: 'ice', style: { '--n': n } });
    const cells = [];
    for (let i = 0; i < n * n; i++) cells.push(h('div', { class: 'ice-cell' }));
    const ball = h('div', { class: 'ice-ball' });
    el.append(...cells, ball);
    if (opts.onLand) {
      el.addEventListener('click', (e) => {
        const cell = e.target.closest('.ice-cell');
        if (cell && cell.dataset.land) opts.onLand(cell.dataset.land);
      });
    }
    return {
      el,
      // s.lands (from Ice.lands, each with an optional kind: ok | win | danger | blocked) draws where the ball would stop.
      update(s) {
        const gk = s.goal ? s.goal[0] + ',' + s.goal[1] : '';
        const marks = {};
        (s.lands || []).forEach((l) => {
          l.path.forEach((p, i) => {
            const k = p[0] + ',' + p[1];
            if (i === l.path.length - 1) marks[k] = { cls: ' land ' + (l.kind || 'ok'), d: l.d };
            else if (!marks[k]) marks[k] = { cls: ' track' };
          });
        });
        cells.forEach((cell, i) => {
          const k = Math.floor(i / n) + ',' + (i % n);
          const m = marks[k];
          cell.className = 'ice-cell' + (s.walls.has(k) ? ' wall' : '') + (k === gk ? ' goal' : '') + (s.burned && s.burned.has(k) ? ' burned' : '') + (m ? m.cls : '');
          if (m && m.d) { cell.dataset.land = m.d; cell.dataset.arrow = ARROW[m.d]; }
          else { delete cell.dataset.land; delete cell.dataset.arrow; }
        });
        ball.hidden = !s.ball;
        if (s.ball) {
          ball.style.setProperty('--r', s.ball[0]);
          ball.style.setProperty('--c', s.ball[1]);
        }
      },
    };
  }

  // The table every game is played on: a label line, one framed board, one status line, always in the same places.
  // A game draws only inside t.board and speaks only through say/note/flash, so all the games read as one family.
  // opts.tall: a portrait board (the track). opts.stage: a full-bleed dark scene (see below).
  const PENALTY = 0.7; // seconds a wrong move costs, in every game
  function table(el, opts) {
    opts = opts || {};
    const label = h('b'), read = h('span');
    const clock = h('div', { class: 'clock' }, h('i'));
    const board = h('div', { class: 'board' });
    const line = h('p', { class: 'say', 'aria-live': 'polite' });
    let base = ['', ''], timer = 0, until = 0, held = 0;
    const put = (text, tone) => { line.textContent = text; line.className = 'say' + (tone ? ' ' + tone : ''); };
    el.classList.add('table');
    el.classList.toggle('tall', !!opts.tall);
    // opts.stage: a dark scene edge to edge under the race header, named for its palette (st-vault, st-felt...).
    // The board takes all the height the table has; the label floats on the scene and the status line sits below it.
    el.className = el.className.replace(/\bst-\S+/g, '').trim();
    el.classList.toggle('stage', !!opts.stage);
    if (opts.stage) el.classList.add('st-' + opts.stage);
    el.replaceChildren(h('div', { class: 'thead' }, label, read), clock, board, line);
    const note = (text, tone) => { clearTimeout(timer); put(text, tone); timer = setTimeout(() => put(base[0], base[1]), 1100); };
    const flash = (tone) => { board.classList.remove('good', 'bad'); void board.offsetWidth; board.classList.add(tone); };
    return {
      board,
      // Left of the board's top edge: where the player is ("Tahta 3/8"). Right: a running figure, if the game has one.
      label(text) { label.textContent = text; },
      read(text) { read.textContent = text; },
      // The standing line under the board: what to do now.
      say(text, tone) { clearTimeout(timer); base = [text, tone]; put(text, tone); },
      // A passing remark ("Iskaladın"); the standing line comes back by itself.
      note,
      // The same two answers in every game: 'good' or 'bad'.
      flash,
      // The one error rule, the same in every game: a wrong move holds the board for PENALTY seconds and shows nothing new.
      // The game asks locked() before it accepts a touch.
      penalty(text) {
        until = performance.now() + PENALTY * 1000;
        if (navigator.vibrate) navigator.vibrate(60); // a wrong move is felt on phones that can
        flash('bad');
        note(text, 'bad');
        board.classList.add('held');
        clearTimeout(held);
        held = setTimeout(() => board.classList.remove('held'), PENALTY * 1000);
      },
      locked: () => performance.now() < until,
      // A decision clock along the board's top edge: left is 0..1; null hides it.
      clock(left) { clock.classList.toggle('on', left != null); if (left != null) clock.style.setProperty('--p', clamp(left, 0, 1) * 100 + '%'); },
    };
  }
  // The same frame at card size, for the small moving example on a game's intro card.
  const board = (...kids) => h('div', { class: 'board' }, ...kids);
  // The finger in an intro example: a ring that goes to a place in root, presses, or slides there.
  // at(el, fx, fy, dx): a point on an element; pct(x, y): a point in root by percent; jump: no slide on the way.
  const finger = (root) => {
    const t = h('i', { class: 'touch' });
    root.append(t);
    const go = (x, y, jump) => { t.style.transition = jump ? 'opacity 0.2s' : ''; t.style.left = x; t.style.top = y; t.classList.add('on'); };
    return {
      at(el, fx = 0.5, fy = 0.5, dx = 0, jump) { const r = el.getBoundingClientRect(), o = root.getBoundingClientRect(); if (o.width) go(r.left - o.left + r.width * fx + dx + 'px', r.top - o.top + r.height * fy + 'px', jump); },
      pct(x, y, jump) { go(x + '%', y + '%', jump); },
      press() { t.classList.remove('press'); void t.offsetWidth; t.classList.add('press'); },
      off() { t.classList.remove('on'); },
    };
  };

  Lab.ui = { h, btn, rnd, pick, shuffle, clamp, seeded, toast, Ice, iceView, iceLegend, table, board, finger, PENALTY };
})();
