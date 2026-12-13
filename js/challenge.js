// Playing a real person without a server: a run is recorded, packed into a link, and replayed as the opponent.
// Also the daily puzzle, which is the same seeded run for everyone on a given date.
(function () {
  'use strict';
  const { h, btn, shuffle, clamp, seeded, toast } = Lab.ui;
  const A = window.Arena;
  const C = (A.challenge = {});
  const raceIds = () => A.games.filter((g) => g.kind === 'race').map((g) => g.id);

  // ---- Link format: { v, n: name, s: seed, l: level, r: [[gameId, roundIndex, [deciseconds per step]], ...], d?: date } ----
  C.encode = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  C.decode = (str) => {
    try {
      const ch = JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/')))));
      const ok = ch && ch.v === 1 && typeof ch.s === 'number' && Array.isArray(ch.r) && ch.r.length > 0 && ch.r.length <= 5 &&
        ch.r.every((r) => Array.isArray(r) && A.game(r[0]) && A.game(r[0]).kind === 'race' && Number.isInteger(r[1]) &&
          Array.isArray(r[2]) && r[2].length <= A.game(r[0]).steps && r[2].every((x) => typeof x === 'number' && x >= 0));
      if (!ok) return null;
      ch.n = String(ch.n || 'Bir arkadaşın').slice(0, 16);
      ch.l = clamp(Number(ch.l) || 0, 0, 4);
      return ch;
    } catch (e) { return null; }
  };
  C.link = (ch) => location.href.split('#')[0] + '#c=' + C.encode(ch);
  C.fromHash = () => {
    const m = location.hash.match(/^#c=([\w-]+)$/);
    return m ? C.decode(m[1]) : null;
  };
  const clearHash = () => {
    try { history.replaceState(null, '', location.href.split('#')[0]); } catch (e) { location.hash = ''; }
  };
  C.copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
    try {
      const t = h('textarea', { style: { position: 'fixed', opacity: '0' } });
      t.value = text;
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch (e) { return false; }
  };

  // Asks once what to call the player in links.
  function withName(next) {
    const S = A.state;
    if (S.name) return next();
    const el = A.stage();
    const input = h('input', { type: 'text', maxlength: 16, placeholder: 'Adın', 'aria-label': 'Adın' });
    const go = () => { S.name = input.value.trim().slice(0, 16) || 'Oyuncu'; A.save(); next(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    A.put(el,
      h('div', { class: 'ihead' }, A.crest('Sen', 64, true), h('div', null, h('h1', null, 'Seni nasıl tanısınlar?'))),
      h('p', { class: 'rule' }, 'Bağlantını açan kişi bu adı görür.'),
      input,
      btn('Devam', go, 'primary xl'),
      h('div', { class: 'fill' }),
      btn('Vazgeç', () => A.go('home')));
    input.focus();
  }

  // Plays the given race games alone against the clock. onDone(runs, total seconds).
  C.solo = ({ seed, level, ids, label, onDone }) => {
    const runs = [];
    let total = 0, i = 0;
    const head = () => h('div', { class: 'vs' }, h('span', null, label), h('span', { class: 'muted' }, `${i + 1}/${ids.length}`));
    const next = () => {
      if (i >= ids.length) return onDone(runs, total);
      const g = A.game(ids[i]);
      A.introCard({
        g, header: head(), label: `${i + 1}. oyun`, wait: !A.state.learned[g.id],
        start: () => A.runRace({
          g, puzzle: g.make(level, A.roundRng(seed, i), 1), header: head(), oppName: null, oppStamps: null,
          onEnd(res, info) {
            const t = info.time != null ? info.time : info.cap;
            runs.push([g.id, i, info.stamps.map((x) => Math.round(x * 10))]);
            total += t;
            A.fx.cue(info.time != null ? 'win' : 'lose');
            toast(info.time != null ? `${g.name}: ${A.sec(t)} sn` : `${g.name}: süre doldu`, info.time != null ? 'good' : 'bad');
            i++;
            next();
          },
        }),
      });
    };
    next();
  };

  // A recorded run as text: its time when it reached the end, otherwise that it ran out of time.
  const runTime = (r) => (r[2].length >= A.game(r[0]).steps ? A.sec(r[2][A.game(r[0]).steps - 1] / 10) + ' sn' : 'süre doldu');
  // 2026-12-12 as people say it: 12 Aralık
  C.nice = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }); };

  // ---- Sending ----
  C.shareScreen = (ch, title, sub, text) => {
    const el = A.stage();
    const link = C.link(ch);
    const box = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Meydan okuma bağlantısı' });
    box.addEventListener('focus', () => box.select());
    const message = (text ? text + '\n' : '') + link;
    // The time a friend has to beat: the finished runs added up (a run that ran out of time leaves it out).
    const done = ch.r.every((r) => r[2].length >= A.game(r[0]).steps) ? ch.r.reduce((t, r) => t + r[2][A.game(r[0]).steps - 1] / 10, 0) : 0;
    A.put(el,
      A.block('mid', A.icon('letter', 72), h('h1', null, title), A.seam('clock', done ? `${ch.r.length} yarış, toplam ${A.sec(done)} sn` : `${ch.r.length} yarış, senin hızınla`)),
      A.gameTrio(ch.r.map((r) => r[0]), (id, i) => runTime(ch.r[i])),
      h('div', { class: 'fill' }),
      box,
      // Honest about the prototype: the link works only where this copy of the game is served.
      h('p', { class: 'muted center-text' }, 'Şimdilik yalnızca bu bilgisayarda açılır.'),
      btn('Bağlantıyı kopyala', async () => {
        const ok = await C.copy(message);
        toast(ok ? 'Bağlantı kopyalandı.' : 'Kopyalanamadı: kutudaki bağlantıyı elle seç.', ok ? 'good' : 'bad');
      }, 'primary xl'),
      h('div', { class: 'trio' },
        navigator.share ? btn('Paylaş', () => { navigator.share({ text: message }).catch(() => {}); }) : null,
        btn('Kendin dene', () => C.open(ch)), btn('Ana ekran', () => A.go('home'))));
  };
  C.create = () => withName(() => {
    const S = A.state;
    const seed = (Math.random() * 4294967296) >>> 0;
    C.solo({
      seed, level: S.league, ids: shuffle(A.pool().filter((g) => g.kind === 'race').map((g) => g.id)).slice(0, 3), label: 'Meydan okuma',
      onDone: (runs, total) => C.shareScreen({ v: 1, n: S.name, s: seed, l: S.league, r: runs },
        'Meydan okuman hazır', `Üç oyunu toplam ${A.sec(total)} saniyede bitirdin. Bakalım arkadaşın geçebilecek mi.`),
    });
  });
  C.fromMatch = (m) => withName(() => C.shareScreen({ v: 1, n: A.state.name, s: m.seed, l: m.level, r: m.runs },
    'Maçın gönderilmeye hazır', `Bu maçta bitirdiğin ${m.runs.length} yarış raundu: arkadaşın aynı bulmacalarda seni geçebilir mi?`));

  // ---- Receiving: race the sender's recording ----
  C.open = (ch) => {
    const el = A.stage();
    const leave = () => { clearHash(); A.go('home'); };
    let me = 0, them = 0, myTotal = 0, opTotal = 0;
    const rows = [];
    const head = (label) => h('div', { class: 'vs' }, h('span', null, `Sen ${me}`), h('span', { class: 'muted' }, label), h('span', null, `${them} ${ch.n}`));

    A.put(el,
      A.block('mid', A.crest(ch.n, 108), h('h1', null, ch.n), A.seam('duel', ch.d ? `Günün bulmacası, ${ch.d}` : 'Sana meydan okudu')),
      // The times to beat stand on the cards: they are what the opponent's runner will do.
      A.gameTrio(ch.r.map((r) => r[0]), (id, i) => runTime(ch.r[i])),
      h('p', { class: 'muted center-text' }, `Aynı bulmacalar. Karşındaki, ${ch.n} oynarken kaydedilen hızla koşar.`),
      h('div', { class: 'fill' }),
      btn('Kabul et', () => play(0), 'primary xl'),
      btn('Şimdi değil', leave));

    function play(i) {
      if (i >= ch.r.length) return result();
      const [id, idx, ds] = ch.r[i];
      const g = A.game(id);
      const stamps = ds.map((x) => x / 10);
      const label = `${i + 1}/${ch.r.length}`;
      A.introCard({
        g, header: head(label), label: `${i + 1}. oyun`, wait: !A.state.learned[g.id],
        start: () => A.runRace({
          g, puzzle: g.make(ch.l, A.roundRng(ch.s, idx), 1), header: head(`${label}: ${g.name}`), oppName: ch.n, oppStamps: stamps,
          onEnd(res, info) {
            const finished = stamps.length >= g.steps;
            const myT = info.time != null ? info.time : info.cap;
            const opT = finished ? stamps[g.steps - 1] : info.cap;
            if (res === 'win') me++; else if (res === 'loss') them++;
            myTotal += myT; opTotal += opT;
            rows.push({ id: g.id, name: g.name, res, myT: info.time, opT: finished ? opT : null });
            A.fx.cue(res === 'win' ? 'win' : 'lose');
            toast(res === 'win' ? `${g.name} senin.` : res === 'loss' ? `${g.name}: ${ch.n} aldı.` : `${g.name} berabere.`, res === 'win' ? 'good' : 'bad');
            play(i + 1);
          },
        }),
      });
    }
    function result() {
      const won = me !== them ? me > them : myTotal < opTotal;
      clearHash();
      const s = A.stage();
      A.put(s,
        h('div', { class: 'verdict ' + (won ? 'win' : 'loss') },
          h('p', { class: 'muted' }, `${ch.n} ile meydan okuma`),
          h('h1', { class: 'huge banner ' + (won ? 'win' : 'loss') }, won ? 'Onu geçtin' : 'Geçemedin')),
        h('div', { class: 'fill center' },
          // Rounds won decide; only on a level score does the total time, and then that is what faces off.
          me === them
            ? A.duo({ crest: A.crest('Sen', 68, true), name: 'Sen', value: A.sec(myTotal), unit: 'toplam, sn', win: won },
              { crest: A.crest(ch.n, 68), name: ch.n, value: A.sec(opTotal), unit: 'toplam, sn', win: !won })
            : A.duo({ crest: A.crest('Sen', 68, true), name: 'Sen', value: me, unit: 'raunt', win: won },
              { crest: A.crest(ch.n, 68), name: ch.n, value: them, unit: 'raunt', win: !won }),
          me === them ? h('span', { class: 'chip ink' }, 'Raunt eşit: toplam süre karar verdi') : null,
          A.gameTrio(rows.map((r) => r.id), (id, i) => (rows[i].myT != null ? A.sec(rows[i].myT) + ' sn' : 'bitmedi'), (id, i) => (rows[i].res === 'win' ? 'win' : 'loss'))),
        btn('Sen de meydan oku', C.create, 'primary xl'),
        btn(A.state.onboarded ? 'Ana ekran' : 'Brainspar’a başla', () => A.go('home')));
      if (won) { A.fx.cue('fanfare'); A.fx.confetti(); }
    }
  };

  // ---- Daily puzzle ----
  const fmt = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  C.today = () => fmt(A.fakeNow ? new Date(A.fakeNow) : new Date());
  const dayBefore = (s) => { const [y, m, d] = s.split('-').map(Number); return fmt(new Date(y, m - 1, d - 1)); };
  C.dailyInfo = () => {
    const date = C.today(), seed = Number(date.replace(/-/g, ''));
    return { date, seed, ids: seeded(seed).shuffle(raceIds()).slice(0, 3) };
  };
  C.dailyDone = () => !!(A.state.daily && A.state.daily.date === C.today());
  // Time to the next puzzle (local midnight), as 05:12:33 or, short, 05:12.
  C.untilNew = () => { const now = A.fakeNow ? new Date(A.fakeNow) : new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); return next - now; };
  C.clock = (ms, short) => {
    const s = Math.max(0, Math.floor(ms / 1000)), two = (n) => String(n).padStart(2, '0');
    return two(Math.floor(s / 3600)) + ':' + two(Math.floor((s % 3600) / 60)) + (short ? '' : ':' + two(s % 60));
  };
  // A clock that keeps counting while the screen is open; at midnight the screen opens on the new puzzle.
  const ticking = (el, prefix) => {
    const set = () => { const ms = C.untilNew(); el.textContent = prefix + C.clock(ms); if (ms < 1000) A.ctx.later(() => A.go('daily'), 1200); };
    set();
    A.ctx.every(set, 1000);
    return el;
  };
  // The group on today's puzzle: each member's time from their rating, the same all day (seeded by date and name).
  // The prototype has no real players, so these are estimates, as the screen says.
  const groupDay = (d) => {
    const games = d.runs.map((r) => A.game(r[0]));
    const rows = A.state.group.map((row) => {
      if (row.me) return { name: A.state.name || 'Sen', me: true, t: d.total };
      const r = seeded(d.seed * 31 + [...row.name].reduce((s, c) => s + c.charCodeAt(0), 0));
      return { name: row.name, t: games.reduce((s, g) => s + A.par(g, 1) * A.pace(g, row.mmr) * (0.85 + r.float() * 0.3) * (g.id === row.best ? 0.88 : 1), 0) };
    }).sort((a, b) => a.t - b.t);
    rows.forEach((x, i) => { x.pos = i + 1; });
    return rows;
  };

  // The day's puzzle: the calendar on the block, the three games as cards, one button.
  const dayHead = (date, streak, size, ...kids) => A.block('mid day',
    h('div', { class: 'row spread' }, btn('Ana', () => A.go('home'), 'small back'), A.count('flame', streak, 'Günlük seri')),
    A.icon('cal', size),
    h('p', { class: 'when' }, C.nice(date)),
    kids);
  A.screens.daily = () => {
    const S = A.state, info = C.dailyInfo();
    if (C.dailyDone()) return dailyResult();
    const el = A.stage(), streak = S.daily && S.daily.date === dayBefore(info.date) ? S.daily.streak : 0;
    A.put(el,
      dayHead(info.date, streak, 128, h('h1', null, 'Günün bulmacası'), A.seam('bolt', 'Tek deneme')),
      h('div', { class: 'fill' }, A.gameTrio(info.ids), aheadBoard(info)),
      btn('Başla', () => C.solo({
        seed: info.seed, level: 1, ids: info.ids, label: 'Günün bulmacası',
        onDone(runs, total) {
          const prev = S.daily;
          const par = info.ids.reduce((s, id) => s + A.par(A.game(id), 1), 0);
          S.daily = {
            date: info.date, seed: info.seed, total, runs,
            streak: prev && prev.date === dayBefore(info.date) ? prev.streak + 1 : 1,
            // No real players yet: the rank is an estimate from a par time for these three games.
            pct: clamp(Math.round(100 / (1 + Math.exp(-(total / par - 1) * 3))), 1, 99),
          };
          if ([7, 14, 30].includes(S.daily.streak)) A.career.note(`Günün bulmacasında ${S.daily.streak} günlük seri.`);
          A.save();
          dailyResult();
        },
      }), 'primary xl'));
  };

  // Today in the group: the first three and, if lower, the player; then the clock to the next puzzle.
  const dayBoard = (d) => {
    const rows = groupDay(d), me = rows.find((x) => x.me);
    const show = rows.slice(0, 3).concat(me.pos > 3 ? [me] : []);
    return h('div', { class: 'dayboard' },
      h('div', { class: 'row spread' }, h('h3', null, 'Grupta bugün ', h('small', { class: 'muted' }, 'tahmini')), h('span', { class: 'chip' }, ticking(h('span'), 'Yenisi '))),
      h('ol', { class: 'plain' }, show.map((x) => h('li', { class: x.me ? 'me' : '' },
        h('b', null, x.pos + '.'), A.crest(x.me ? 'Sen' : x.name, 34, x.me), h('span', null, x.name), h('strong', null, A.sec(x.t) + ' sn')))));
  };

  // Before playing: the group's three best times today, the ones to beat (the same estimate the result screen shows).
  const aheadBoard = (info) => {
    const rows = groupDay({ runs: info.ids.map((id) => [id]), seed: info.seed, total: Infinity }).filter((x) => !x.me).slice(0, 3);
    return h('div', { class: 'dayboard' },
      h('div', { class: 'row spread' }, h('h3', null, 'Geçilecek süreler ', h('small', { class: 'muted' }, 'tahmini')), h('span', { class: 'chip' }, ticking(h('span'), 'Bitmesine '))),
      h('ol', { class: 'plain' }, rows.map((x, i) => h('li', null,
        h('b', null, i + 1 + '.'), A.crest(x.name, 34), h('span', null, x.name), h('strong', null, A.sec(x.t) + ' sn')))));
  };

  function dailyResult() {
    const S = A.state, d = S.daily, el = A.stage();
    const text = `Brainspar günün bulmacası, ${C.nice(d.date)}: ${A.sec(d.total)} sn, dünyada ilk %${d.pct}. Seri: ${d.streak} gün.`;
    A.put(el,
      dayHead(d.date, d.streak, 64, h('h1', { class: 'time' }, `${A.sec(d.total)} sn`), A.seam('up', `Dünyada ilk %${d.pct}`)),
      h('div', { class: 'fill' }, A.gameTrio(d.runs.map((r) => r[0]), (id, i) => runTime(d.runs[i])),
        dayBoard(d),
        h('p', { class: 'muted center-text' }, 'Grubun süreleri ve dünya sırası tahmindir: henüz gerçek oyuncu yok.')),
      btn('Arkadaşına gönder: beni geç', () => withName(() => C.shareScreen({ v: 1, n: S.name, s: d.seed, l: 1, r: d.runs, d: d.date },
        'Günün bulmacasını gönder', 'Arkadaşın bugünün bulmacasında senin kaydına karşı oynar.', text)), 'primary xl'),
      btn('Sonucu kopyala', async () => {
        const ok = await C.copy(text);
        toast(ok ? 'Sonuç kopyalandı.' : 'Kopyalanamadı.', ok ? 'good' : 'bad');
      }));
  }
})();
