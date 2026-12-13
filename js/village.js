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
  // Land beyond the village's own: one piece for each league above the first, opened by reaching that league and never lost.
  // Each carries a grove and one place to build: a plot for a building, or, in the two highest, that league's monument.
  K.WARDS = [{ l: 1, plot: 2 }, { l: 2, plot: 3 }, { l: 3, anit: { w4: 3, s4: 4 } }, { l: 4, anit: { w4: 4, s4: 6 } }];
  K.ALL = 8 + 6 + 2;     // everything there is to stand in a village: eight floors, six groves, two monuments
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

  // ---- How much of the village has opened ----
  // Each thing turns up when what the player just did gives a reason to touch it, and never goes away again:
  // 1 a grove (the first match) · 2 the workshop and a first plot (the first stone) ·
  // 3 the big log, a second plot and a second grove (the first building). After that the village grows with the league.
  K.step = () => {
    const S = A.state, v = vil(), built = S.yard.slots.filter(Boolean).length, pieces = v.bench.cells.some(Boolean);
    const at = !S.onboarded ? 0 : built >= 1 ? 3 : S.stone > 0 || pieces ? 2 : 1;
    if (at > (v.step || 0)) v.step = at;
    return Math.min(3, v.step || 0);
  };
  const OPENED = [null, null, 'Atölye açıldı: taşını ve odununu parçaya çevir.', 'Köy büyüdü: ikinci bir yer, ikinci bir koru ve büyük kütük.'];
  // The highest league whose land is open.
  K.reach = () => Math.min(4, Math.max(A.state.peak || 0, A.state.league || 0, vil().reach || 0));
  // Which grove stands where: the village's own two, then one on each piece of open land. A grove that has opened is never taken back.
  const seats = () => {
    const step = K.step(), reach = K.reach();
    let n = 0;
    const own = [n++, step >= 3 ? n++ : -1], ward = K.WARDS.map((w) => (reach >= w.l ? n++ : -1));
    const v = vil();
    while (v.groves.length < n) v.groves.push({ at: now() });
    return { own, ward, n };
  };
  // How much of everything stands, and the one thing to do next (k: what to point at in the scene).
  K.count = () => (K.step() < 1 ? 0 : seats().n) + A.yard.floors(A.state.yard) + K.WARDS.filter((w) => w.anit && vil().anit[w.l]).length;
  K.next = () => {
    const S = A.state, Y = A.yard, y = S.yard, reach = K.reach();
    if (K.step() < 2) return { k: null, say: 'Maç kazan: gelen taşla köyün kurulur.' };
    const empty = y.slots.findIndex((x, i) => !x && Y.open(i));
    if (empty >= 0) return { k: 'avlu-' + empty, say: 'Sıradaki iş: boş yere bir yapı kur.' };
    const up = y.slots.findIndex((x) => x && x.f < 2 && !Y.kind(x.k).need(S));
    if (up >= 0) return { k: 'avlu-' + up, say: `Sıradaki iş: ${Y.kind(y.slots[up].k).name}, ikinci kat.` };
    const an = K.WARDS.find((w) => w.anit && reach >= w.l && !vil().anit[w.l]);
    if (an) return { k: 'anit-' + an.l, say: `Sıradaki iş: ${A.LEAGUES[an.l]} anıtı.` };
    const wait = y.slots.findIndex((x) => x && x.f < 2);
    if (wait >= 0) { const kd = Y.kind(y.slots[wait].k); return { k: 'avlu-' + wait, say: `${kd.name}, ikinci kat. Önce: ${kd.need(S)}.` }; }
    const shut = K.WARDS.find((w) => reach < w.l);
    if (shut) return { k: 'ward-' + shut.l, say: `Sıradaki iş: ${A.LEAGUES[shut.l]} Ligi'ne çık, yeni arazi açılır.` };
    return { k: null, say: 'Köyün tamam: kurulacak bir şey kalmadı.' };
  };

  // ---- The big log ----
  const logs = () => { const v = vil(); if (!v.logs || v.logs.day !== day()) v.logs = { day: day(), n: 0, at: 0 }; return v.logs; };
  // One turns up when the player comes by: a few a day, never two at once, and not on the heels of the last.
  K.spawn = () => {
    const S = A.state, v = vil(), lg = logs();
    // A second try that was walked away from was a try: that log is gone.
    if (v.big && v.big.tries >= 2) { v.big = null; lg.at = now(); }
    if (K.step() < 3 || v.big || lg.n >= K.LOGS || now() - lg.at < K.GAP) return v.big;
    const races = A.pool().filter((g) => g.kind === 'race'), other = races.filter((g) => g.id !== v.lastBig);
    lg.n++;
    v.big = { g: pick(other.length ? other : races).id, opp: L.nearOpp().name, n: K.bigSize(), tries: 0 };
    A.save();
    return v.big;
  };
  // Something here asks for the player: a grove that has stopped growing, or a log lying in the way.
  K.calls = () => { const S = A.state, v = vil(); return !!S.onboarded && (!!v.big || v.groves.some((g) => K.ripe(g) >= K.cap()) || (v.reachSeen != null && K.reach() > v.reachSeen)); };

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
  // A grove: a bubble with what stands in it, and a bar that fills toward the cap. One that has not opened keeps its place, unseen.
  const grove = (i, fresh) => {
    const v = vil(), g = v.groves[i];
    if (!g) return h('span', { class: 'ky-obj ky-grove ky-gone', 'aria-hidden': 'true' }, A.pic('village/koru', 82));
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
  // A league's monument: the league's crest on a plinth. It does nothing but stand there, which is the point of it.
  const anit = (w, fresh) => {
    const v = vil(), name = A.LEAGUES[w.l];
    if (v.anit[w.l]) {
      return h('button', { class: 'ky-obj ky-anit' + (fresh && fresh.has('anit-' + w.l) ? ' new' : ''), type: 'button', 'aria-label': `${name} anıtı`,
        onclick: () => toast(`${name} anıtı: köyünün ${name} Ligi'ne çıktığının nişanı.`) }, h('span', { class: 'ky-plinth' }, A.badge(w.l, 62)));
    }
    const build = (e) => {
      if (!A.yard.pay(w.anit)) return A.short(w.anit, e.currentTarget);
      v.anit[w.l] = true;
      C.note(`Köye ${name} anıtı dikildi.`);
      A.save();
      A.fx.cue('fanfare');
      A.go('palace', { fresh: ['anit-' + w.l], at: 'avlu' });
    };
    return h('button', { class: 'ky-obj ky-anit empty' + (A.yard.can(w.anit) ? ' ready' : ''), type: 'button', 'aria-label': `${name} anıtı: ${A.yard.say(w.anit)}`,
      onclick: () => A.dialog(A.badge(w.l, 50), `${name} anıtı`,
        h('p', null, `Köyünün ${name} Ligi'ne çıktığının nişanı. Başka bir işi yok: dursun diye dikilir.`),
        h('button', { class: 'btn primary xl' + (A.yard.can(w.anit) ? '' : ' cant'), type: 'button', onclick: build }, 'Dik', A.yard.price(w.anit))) },
      h('span', { class: 'ky-spot' }, A.badge(w.l, 40)), h('span', { class: 'ky-tag' }, A.yard.price(w.anit)));
  };
  // palace: the palace as the caller draws it. plots: the courtyard's plots (js/yard.js). fresh: ids to bring in with a flourish.
  // Returns the village's own ground and, under it, the land of each league: open, or fenced with that league's crest on the gate.
  K.land = (palace, plots, fresh) => {
    const v = vil(), step = K.step(), was = v.seen == null ? step : v.seen, reach = K.reach(), reached = v.reachSeen == null ? reach : v.reachSeen;
    K.spawn();
    const at = seats(), groves = [], bench = A.bench.spot();
    const tree = (i) => { const x = grove(i, fresh); groves.push(x); return x; };
    const own = at.own.map(tree);
    let log = logSpot();
    plots.forEach((x, i) => { x.dataset.k = 'avlu-' + i; });
    // What has not opened yet keeps its place and is not there; what opened just now comes in with a flourish.
    const gate = (x, need) => {
      if (step < need) { x.classList.add('ky-gone'); x.disabled = true; x.setAttribute('aria-hidden', 'true'); } else if (need > was) x.classList.add('new');
      return x;
    };
    gate(own[0], 1); gate(own[1], 3);
    gate(plots[0], 2); gate(plots[1], 3);
    gate(bench, 2); gate(log, 3);
    if (step > was && OPENED[step]) A.ctx.later(() => toast(OPENED[step], 'good'), 600);
    // The count of everything that stands, on the edge of the ground; a touch says what is next and goes to it.
    const next = K.next(), done = K.count();
    const count = step < 1 ? null : h('button', { class: 'ky-count', type: 'button', 'aria-label': `Köy: ${K.ALL} işten ${done} tanesi tamam. ${next.say}`,
      onclick: () => {
        toast(next.say);
        const t = next.k && document.querySelector(`#screen [data-k="${next.k}"]`);
        if (!t) return;
        t.scrollIntoView({ block: 'center', behavior: 'smooth' });
        t.classList.remove('ky-hey'); void t.offsetWidth; t.classList.add('ky-hey');
      } },
      A.icon('home', 20), h('span', null, 'Köy'), h('b', null, `${done}/${K.ALL}`), h('i', null, h('u', { style: { width: Math.round((100 * done) / K.ALL) + '%' } })));
    const land = h('section', { class: 'ky-land', id: 'avlu', 'aria-label': 'Köy' },
      count,
      h('div', { class: 'ky-row top' }, own[0], palace, own[1]),
      h('div', { class: 'ky-row mid' }, plots[0], plots[1]),
      h('div', { class: 'ky-row low' }, bench, log));
    // League land: nothing of it shows before the village itself has all opened.
    const wards = step < 3 ? [] : K.WARDS.map((w, i) => {
      const name = A.LEAGUES[w.l], holds = w.anit ? `bir koru ve ${name} anıtı` : 'bir yapı yeri ve bir koru';
      if (reach < w.l) {
        const x = h('button', { class: 'ky-ward shut', type: 'button', 'aria-label': `${name} arazisi: ${name} Ligi'ne çıkınca açılır`,
          onclick: () => toast(`${name} Ligi'ne çıkınca açılır: ${holds}.`) },
          h('span', { class: 'ky-ghost' }, A.pic('village/koru', 54)),
          h('span', { class: 'ky-gatepost' }, A.badge(w.l, 48), h('span', { class: 'ky-tag' }, A.icon('lock', 16), `${name} Ligi`)),
          h('span', { class: 'ky-ghost' }, w.anit ? A.badge(w.l, 46) : h('span', { class: 'ky-spot' }, h('i', null, '+'))));
        x.dataset.k = 'ward-' + w.l;
        return x;
      }
      const site = w.anit ? anit(w, fresh) : plots[w.plot];
      if (w.anit) site.dataset.k = 'anit-' + w.l;
      const x = h('section', { class: 'ky-ward' + (w.l > reached ? ' new' : ''), 'aria-label': `${name} arazisi` },
        h('span', { class: 'ky-wardname' }, A.badge(w.l, 24), `${name} arazisi`),
        h('div', { class: 'ky-row' }, tree(at.ward[i]), site));
      x.dataset.k = 'ward-' + w.l;
      return x;
    });
    // Land that opened since the last look: said once, and shown.
    if (reach > reached) {
      const w = K.WARDS.find((x) => x.l === reach), fresh1 = wards.find((x) => x.dataset.k === 'ward-' + reach);
      if (w && fresh1) A.ctx.later(() => { toast(`${A.LEAGUES[reach]} arazisi açıldı: ${w.anit ? 'bir koru ve bir anıt yeri' : 'bir yapı yeri ve bir koru'}.`, 'good'); fresh1.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 700);
    }
    if (v.seen !== step || v.reachSeen !== reach) { v.seen = step; v.reachSeen = reach; A.save(); }
    // The one thing to do next carries a pointer.
    const mark = next.k && [land, ...wards].map((x) => (x.dataset.k === next.k ? x : x.querySelector(`[data-k="${next.k}"]`))).find(Boolean);
    if (mark && !mark.classList.contains('ky-gone')) mark.append(h('span', { class: 'ky-point', 'aria-hidden': 'true' }));
    // The groves grow while they are looked at, and a log can turn up.
    A.ctx.every(() => {
      groves.forEach((x) => x.paint && x.paint());
      if (step >= 3 && !vil().big && K.spawn()) { const fresh = logSpot(); fresh.classList.add('new'); log.replaceWith(fresh); log = fresh; }
    }, 1000);
    return [land, ...wards];
  };
})();
