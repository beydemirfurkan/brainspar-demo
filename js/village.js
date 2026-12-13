// The village: the half of the game nobody has to play. Groves grow wood while the player is away, up to a cap, and a touch
// collects it. Stone is won and wood is waited for, and a building asks for both, so neither half builds alone.
// A big log that turns up is more than one pair of hands can carry: it is won in a single round against somebody from the group.
// Wood left standing in a grove can be carried off by a visitor who beats a record; what was collected, or built, never leaves.
(function () {
  'use strict';
  const { h, btn, seeded, pick, toast } = Lab.ui;
  const A = window.Arena;
  const C = A.career, L = A.league;
  const K = (A.village = {});

  // Prototype pace: a grove fills in a few minutes, so it can be watched filling in a demo. A released game would count hours here.
  K.TICK = 40000;        // ms for one piece of wood in the first league
  K.CAP = 6;             // what one grove holds in the first league
  K.GROVES = 3;
  K.OPEN = [0, 10, 25];  // stone that opens each grove
  K.LOGS = 3;            // big logs a day
  K.GAP = 60000;         // ms after one is settled before the next turns up
  K.SHARE = 0.3;         // the most a visitor carries off, of what stands uncollected
  K.CRUMB = 2;           // wood for a lost round: splinters
  // A higher league is richer land: groves grow faster and hold more, and the logs that turn up are bigger.
  K.bounty = (lg) => 1 + 0.25 * (lg == null ? A.state.league : lg);
  K.cap = (lg) => Math.round(K.CAP * K.bounty(lg));
  K.bigSize = (lg) => 8 + 4 * (lg == null ? A.state.league : lg);

  // ---- State ----
  const now = () => (A.fakeNow ? +new Date(A.fakeNow) : Date.now());
  const day = () => A.state.week + '.' + A.state.day;
  const vil = () => A.state.village;
  const hash = (s) => [...s].reduce((x, c) => (x * 31 + c.codePointAt(0)) >>> 0, 11);
  // A grove is stored as the moment it was last emptied; what stands in it is counted from that.
  const grown = (g) => Math.max(0, Math.min(K.cap(), ((now() - g.at) * K.bounty()) / K.TICK));
  K.ripe = (g) => Math.floor(grown(g) + 1e-6);
  K.loose = () => vil().groves.reduce((n, g) => n + K.ripe(g), 0);
  K.collect = (i) => {
    const g = vil().groves[i], n = g ? K.ripe(g) : 0;
    if (!n) return 0;
    A.state.wood += n;
    g.at = now();
    A.save();
    return n;
  };
  // A day went by: every grove stands full.
  K.dayTurn = () => { vil().groves.forEach((g) => { g.at = 0; }); };
  // A visitor who beat a record leaves with a share of what was standing, taken from the fullest grove first. Returns the wood taken.
  K.raided = () => {
    const take = Math.floor(K.loose() * K.SHARE), per = K.TICK / K.bounty();
    let left = take;
    vil().groves.slice().sort((a, b) => K.ripe(b) - K.ripe(a)).forEach((g) => {
      const r = K.ripe(g), t = Math.min(r, left);
      if (!t) return;
      g.at = now() - (r - t) * per;
      left -= t;
    });
    return take;
  };
  // What stands uncollected in a group member's groves today, and the share a seal taken there brings. The same all day.
  K.botLoose = (row) => 2 + seeded(hash(row.name + '~' + day())).rnd(K.cap() * 2 - 1);
  K.loot = (row) => Math.max(1, Math.floor(K.botLoose(row) * K.SHARE));

  // ---- The big log ----
  const logs = () => { const v = vil(); if (!v.logs || v.logs.day !== day()) v.logs = { day: day(), n: 0, at: 0 }; return v.logs; };
  // One turns up when the player comes by: a few a day, never two at once, and not on the heels of the last.
  K.spawn = () => {
    const S = A.state, v = vil(), lg = logs();
    // A second try that was walked away from was a try: that log is gone.
    if (v.big && v.big.tries >= 2) { v.big = null; lg.at = now(); }
    if (!S.onboarded || v.big || lg.n >= K.LOGS || now() - lg.at < K.GAP) return v.big;
    const races = A.pool().filter((g) => g.kind === 'race'), other = races.filter((g) => g.id !== v.lastBig);
    lg.n++;
    v.big = { g: pick(other.length ? other : races).id, opp: L.nearOpp().name, n: K.bigSize(), tries: 0 };
    A.save();
    return v.big;
  };
  // Something here asks for the player: a grove that has stopped growing, or a log lying in the way.
  K.calls = () => { const S = A.state; return !!S.onboarded && (!!vil().big || vil().groves.some((g) => K.ripe(g) >= K.cap())); };

  const prize = (icon, value, label, tone) => h('div', { class: tone || null }, icon, h('b', null, value), h('span', null, label));
  // One round for the whole log. A lost round leaves splinters and one more try; the try is spent when the race starts.
  K.bigRun = () => {
    const S = A.state, v = vil(), b = v.big;
    if (!b) return;
    const g = A.game(b.g) || pick(A.pool()), opp = L.asOpp(L.row(b.opp) || L.row(L.nearOpp().name));
    const head = () => h('div', { class: 'vs' }, h('span', null, 'Sen'), h('span', { class: 'muted' }, 'Büyük kütük'), h('span', null, opp.name));
    A.introCard({
      g, header: head(), label: `Kazanan ${b.n} odunu alır`, hot: true, wait: !S.learned[g.id],
      start: () => {
        b.tries++;
        A.save();
        // The opponent plays as in a league round: its own rating, a good or a bad day, its favourite game.
        const steps = g.steps, pace = (A.par(g, S.league) / steps) * A.pace(g, opp.mmr) * (0.94 + Math.random() * 0.12) * (g.id === opp.best ? 0.88 : 1);
        const sim = [];
        let t = 0;
        for (let i = 0; i < steps; i++) { t += pace * (0.7 + Math.random() * 0.6); sim.push(t); }
        A.runRace({
          g, puzzle: g.make(S.league, seeded((Math.random() * 4294967296) >>> 0)), header: head(), oppName: opp.name, oppStamps: sim,
          onEnd(res, info) {
            const win = res === 'win', snap = C.snap(), gone = win || b.tries >= 2, got = win ? b.n : K.CRUMB;
            A.visit.keep(g, info);
            S.learned[g.id] = true;
            S.wood += got;
            if (gone) { v.big = null; v.lastBig = g.id; logs().at = now(); }
            if (win) C.note(`Büyük kütük senin: ${g.name} raundunda ${opp.name} geride kaldı, ${got} odun.`);
            A.save();
            A.fx.cue(win ? 'fanfare' : 'lose');
            const el = A.stage(), done = info.theirs >= steps;
            const margin = win ? (info.time != null && isFinite(info.oppT) ? `${A.sec(info.oppT - info.time)} sn farkla` : 'Önde bitirdin')
              : done ? `${Math.max(1, steps - info.mine)} adım kalmıştı` : 'Süre doldu';
            A.put(el,
              h('div', { class: 'verdict ' + (win ? 'win' : 'loss') },
                head(),
                h('div', { class: 'ky-won' + (win ? '' : ' lost') }, A.pic('village/kutuk', 124)),
                h('h1', { class: 'huge banner ' + (win ? 'win' : 'loss') }, win ? 'Kütük senin' : gone ? 'Kütük gitti' : 'Kütük yerinde'),
                h('span', { class: 'chip ' + (win ? 'ink' : 'hot') }, margin)),
              h('div', { class: 'fill start center' },
                A.duo({ crest: A.crest('Sen', 68, true), name: 'Sen', value: info.time != null ? A.sec(info.time) : `${info.mine}/${steps}`, unit: info.time != null ? 'sn' : 'adım', win },
                  { crest: A.crest(opp.name, 68), name: opp.name, value: done ? A.sec(info.oppT) : `${info.theirs}/${steps}`, unit: done ? 'sn' : 'adım', win: !win }),
                h('div', { class: 'prizes' },
                  prize(A.icon('wood', 34), '+' + got, win ? 'odun' : 'kıymık', 'up'),
                  win || gone ? null : prize(A.pic('village/kutuk', 34), b.n, 'bir deneme daha')),
                A.palace.gainBox(C.gained(snap))),
              win || gone ? btn('Köye dön', () => A.go('palace'), 'primary xl') : btn('Bir daha dene', () => K.bigRun(), 'primary xl'),
              win || gone ? btn('Ana ekran', () => A.go('home')) : btn('Köye dön', () => A.go('palace')));
            if (win) A.fx.confetti();
          },
        });
      },
    });
  };

  // ---- Wood in hand ----
  // Where wood comes from and what can happen to it: said once, behind the count.
  K.about = () => {
    const S = A.state, n = vil().groves.length;
    A.sheet(
      h('div', { class: 'bhead' }, A.pic('village/koru', 92), h('div', null, h('h2', null, 'Koru'), h('span', { class: 'chip on' }, A.icon('wood', 16), `${K.loose()}/${K.cap() * n}`))),
      h('div', { class: 'stats earn' },
        prize(A.pic('village/koru', 40), 'Bekle', 'koruda birikir, dokun topla'),
        prize(A.pic('village/kutuk', 40), '+' + K.bigSize(), 'büyük kütük: tek raunt'),
        prize(A.icon('seal', 36), 'Pay', 'mühür aldığın saraydan')),
      h('p', { class: 'ky-rich' }, A.badge(S.league, 40), h('span', null, `${A.LEAGUES[S.league]} Ligi toprağı: koru ${K.cap()} odun tutar. Lig yükseldikçe daha hızlı büyür.`)),
      h('p', { class: 'muted' }, 'Koruda bıraktığın odundan, rekorunu geçen ziyaretçi pay alır. Topladığın ve kurduğun hep senindir.'));
  };
  // The count itself; every copy of it on the screen is kept in step.
  K.tally = () => h('button', { class: 'tally wood', type: 'button', 'aria-label': `${A.state.wood} odun: nereden gelir?`, onclick: K.about }, A.icon('wood', 22), h('b', null, A.state.wood));
  const recount = () => document.querySelectorAll('#screen .tally.wood').forEach((x) => {
    x.querySelector('b').textContent = A.state.wood;
    x.setAttribute('aria-label', `${A.state.wood} odun: nereden gelir?`);
    x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump');
  });
  // The wood leaves the grove and lands on the count.
  const fly = (from, n) => {
    const phone = document.getElementById('phone'), to = document.querySelector('#screen .tally.wood');
    const a = from.getBoundingClientRect(), p = phone.getBoundingClientRect(), b = to ? to.getBoundingClientRect() : null;
    const chip = h('span', { class: 'ky-fly', 'aria-hidden': 'true', style: { left: a.left + a.width / 2 - p.left + 'px', top: a.top - p.top + 'px' } }, A.icon('wood', 24), h('b', null, '+' + n));
    phone.append(chip);
    A.fx.play('place');
    A.fx.buzz('ok');
    const dx = b ? b.left + b.width / 2 - (a.left + a.width / 2) : 0, dy = b ? b.top + b.height / 2 - a.top : -90;
    const run = chip.animate([
      { transform: 'translate(-50%, 0) scale(0.7)', opacity: 0 },
      { transform: 'translate(-50%, -30px) scale(1.12)', opacity: 1, offset: 0.3 },
      { transform: `translate(calc(-50% + ${dx}px), ${dy}px) scale(0.6)`, opacity: 0.85 },
    ], { duration: 640, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' });
    run.onfinish = () => { chip.remove(); recount(); };
  };
  const bubble = (n, cls) => h('span', { class: 'ky-bub' + (cls ? ' ' + cls : '') }, A.icon('wood', 18), h('b', null, n));

  // ---- The village as a place: one ground, the palace in the middle of it, and everything on it answers a touch ----
  // A grove: a bubble with what stands in it, and a bar that fills toward the cap. A closed one shows its price.
  const grove = (i, fresh) => {
    const v = vil(), g = v.groves[i];
    if (!g) {
      const next = i === v.groves.length, cost = { stone: K.OPEN[i] };
      return h('button', { class: 'ky-obj ky-grove shut', type: 'button', disabled: next ? null : '', 'aria-label': `Kapalı koru: ${K.OPEN[i]} taş`,
        onclick: (e) => {
          if (!A.yard.pay(cost)) return A.short(cost, e.currentTarget);
          v.groves.push({ at: now() });
          C.note('Köye yeni bir koru açıldı.');
          A.save();
          A.go('palace', { fresh: ['koru-' + i], at: 'avlu' });
        } },
        A.pic('village/koru', 70), h('span', { class: 'ky-tag' }, next ? A.yard.price(cost) : A.icon('lock', 16)));
    }
    const bar = h('u'), el = h('button', { class: 'ky-obj ky-grove' + (fresh && fresh.has('koru-' + i) ? ' new' : ''), type: 'button' }, A.pic('village/koru', 82), h('i', { class: 'ky-fill' }, bar));
    el.paint = () => {
      const n = K.ripe(g), cap = K.cap(), old = el.querySelector('.ky-bub');
      el.setAttribute('aria-label', n ? `Koru: ${n} odun, topla` : 'Koru: büyüyor');
      el.classList.toggle('full', n >= cap);
      bar.style.width = Math.round((100 * grown(g)) / cap) + '%';
      if (!n) { if (old) old.remove(); return; }
      if (old) old.querySelector('b').textContent = n; else el.append(bubble(n));
    };
    el.addEventListener('click', () => {
      const n = K.collect(i);
      if (!n) return K.about();
      fly(el, n);
      el.paint();
    });
    el.paint();
    return el;
  };
  // Where a big log lies; when there is none, its outline and when the next one comes.
  const logSpot = () => {
    const b = vil().big, more = logs().n < K.LOGS;
    if (b) {
      return h('button', { class: 'ky-obj ky-log', type: 'button', 'aria-label': `Büyük kütük: ${b.n} odun. ${b.opp} ile tek raunt`, onclick: K.bigRun },
        A.pic('village/kutuk', 108), bubble(b.n, 'big'), h('span', { class: 'ky-vs' }, A.icon('duel', 24), A.crest(L.row(b.opp) ? b.opp : '?', 30)));
    }
    return h('button', { class: 'ky-obj ky-log none', type: 'button', 'aria-label': more ? 'Büyük kütük: birazdan' : 'Büyük kütük: yarın',
      onclick: () => toast(more ? 'Yeni bir büyük kütük birazdan çıkar. Kazanan hepsini alır.' : 'Bugünün kütükleri bitti. Yarın yenileri çıkar.') },
      A.pic('village/kutuk', 84), h('span', { class: 'ky-tag' }, A.icon('clock', 16), more ? 'Birazdan' : 'Yarın'));
  };
  // palace: the palace as the caller draws it. plots: the courtyard's three plots (js/yard.js). fresh: ids to bring in with a flourish.
  K.land = (palace, plots, fresh) => {
    K.spawn();
    const groves = [0, 1, 2].map((i) => grove(i, fresh));
    let log = logSpot();
    const land = h('section', { class: 'ky-land', id: 'avlu', 'aria-label': 'Köy' },
      h('div', { class: 'ky-row top' }, groves[0], palace, groves[1]),
      h('div', { class: 'ky-row mid' }, plots),
      h('div', { class: 'ky-row low' }, groves[2], log));
    // The groves grow while they are looked at, and a log can turn up.
    A.ctx.every(() => {
      groves.forEach((x) => x.paint && x.paint());
      if (!vil().big && K.spawn()) { const fresh = logSpot(); fresh.classList.add('new'); log.replaceWith(fresh); log = fresh; }
    }, 1000);
    return land;
  };

  // On the home screen the village is two things at the palace's feet: the wood waiting in the groves (a touch takes it all),
  // and the big log if one lies there. Nothing before the first match.
  K.homeBits = () => {
    const S = A.state, v = vil();
    if (!S.onboarded) return [];
    K.spawn();
    const g = h('button', { class: 'ky-home l', type: 'button' }, A.pic('village/koru', 54));
    const paint = () => {
      const n = K.loose(), old = g.querySelector('.ky-bub');
      g.setAttribute('aria-label', n ? `Koru: ${n} odun, topla` : 'Koru: köye git');
      if (!n) { if (old) old.remove(); return; }
      if (old) old.querySelector('b').textContent = n; else g.append(bubble(n));
    };
    g.addEventListener('click', () => {
      const n = v.groves.reduce((sum, _, i) => sum + K.collect(i), 0);
      if (!n) return A.go('palace');
      fly(g, n);
      paint();
    });
    paint();
    A.ctx.every(paint, 1000);
    const b = v.big;
    return [g, b ? h('button', { class: 'ky-home r', type: 'button', 'aria-label': `Büyük kütük: ${b.n} odun. ${b.opp} ile tek raunt`, onclick: K.bigRun },
      A.pic('village/kutuk', 58), bubble(b.n), h('span', { class: 'ky-vs' }, A.icon('duel', 20))) : null];
  };
})();
