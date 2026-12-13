// Career: what stays when a week ends. Head-to-head records, the logbook, mastery per game,
// and the palace parts, which are derived from what the player did (there is nothing to spend).
(function () {
  'use strict';
  const { h, btn, seeded } = Lab.ui;
  const A = window.Arena;
  const C = (A.career = {});

  C.TIERS = ['Çırak', 'Kalfa', 'Usta', 'Üstat'];
  const NEED = [0, 3, 10, 25];       // round wins each tier asks for
  const SHARE = [null, null, 1, 0.7]; // and, in race games, a best time at or under this share of par
  C.GATE = 50;
  C.CUPS = 6;
  C.PLAQUES = 8;
  C.SEALS = 8;

  // The best time is kept as a share of par for the league it was set in: boards grow and tracks speed up with the league,
  // so raw seconds from different leagues cannot be compared. Saves from before this had only seconds.
  const share = (g, st) => (st.share != null ? st.share : st.best != null ? st.best / A.par(g, 0) : null);
  const asks = (g, i) => (g.kind === 'race' ? SHARE[i] : null);
  C.timed = (g, time, level) => {
    const st = A.state.stats[g.id], now = time / A.par(g, level);
    if (st && (st.share == null || now < st.share)) st.share = now;
  };

  // 0: not learned yet; 1 to 4: Çırak to Üstat.
  C.tier = (id) => {
    const S = A.state, g = A.game(id), st = S.stats[id] || {};
    if (!S.learned[id]) return 0;
    let t = 1;
    for (let i = 1; i < 4; i++) {
      const lim = asks(g, i), got = share(g, st);
      if ((st.won || 0) < NEED[i] || (lim != null && !(got != null && got <= lim))) break;
      t = i + 1;
    }
    return t;
  };
  // What the next tier asks for, as a sentence.
  C.next = (id) => {
    const g = A.game(id), st = A.state.stats[id] || {}, t = C.tier(id);
    if (t === 0) return 'İlk kez oynayınca Çırak olursun.';
    if (t === 4) return 'En üst kademedesin.';
    const want = [], lim = asks(g, t), got = share(g, st);
    if ((st.won || 0) < NEED[t]) want.push(`${NEED[t] - (st.won || 0)} ${g.kind === 'versus' ? 'düello' : 'raunt'} galibiyeti daha`);
    if (lim != null && !(got != null && got <= lim)) want.push(`bu ligde ${A.sec(A.par(g, A.state.league) * lim)} saniye ya da altında bir derece`);
    return `${C.TIERS[t]} için: ${want.join(' ve ')}.`;
  };

  // ---- Logbook ----
  C.note = (text) => {
    const S = A.state;
    S.log.push({ w: S.week, d: S.day, t: text });
    if (S.log.length > 120) S.log.splice(0, S.log.length - 120);
  };
  C.versus = (name) => A.state.h2h[name] || { w: 0, l: 0 };

  // Called from the round result, with the tier and best time from before the round was counted.
  C.afterRound = (g, was, oldBest) => {
    const st = A.state.stats[g.id];
    if (oldBest != null && st.best < oldBest) C.note(`${g.name} rekoru: ${A.sec(st.best)} sn (eskisi ${A.sec(oldBest)}).`);
    const now = C.tier(g.id);
    if (now > was) C.note(`${g.name}: ${C.TIERS[now - 1]} oldun.`);
  };

  // Called once the match result is in the totals (w, l, streak).
  C.afterMatch = (m, won) => {
    const S = A.state, name = m.opp.name, score = `${m.me}-${m.them}`;
    const rec = S.h2h[name] || (S.h2h[name] = { w: 0, l: 0, last: null });
    const rival = name === S.rival;
    if (S.w + S.l === 1) C.note(`İlk maçını ${won ? 'kazandın' : 'oynadın'}. Rakip: ${name}, skor ${score}.`);
    else if (won && S.w === 1) C.note(`İlk galibiyet. Rakip: ${name}, skor ${score}.`);
    else if (won && rec.last === 'l') C.note(`Rövanş alındı: ${name} (${score}).`);
    else if (won && rec.w === 0) C.note(`İlk kez yendiğin rakip: ${name} (${score}).`);
    else if (rival) C.note(`Haftalık rakibin ${name} karşısında ${won ? 'galibiyet' : 'yenilgi'} (${score}).`);
    if (won && [3, 5, 10, 15, 20].includes(S.streak)) C.note(`${S.streak} maçlık galibiyet serisi.`);
    if (won) { rec.w++; if (rec.first == null) rec.first = S.w; } else rec.l++;
    rec.last = won ? 'w' : 'l';
  };

  // Called while the finished week is still the current one.
  C.afterWeek = (res) => {
    const S = A.state, before = S.peak;
    S.peak = Math.max(S.peak, S.league);
    // Reaching a league for the first time opens its games.
    res.opened = A.opened(before, S.peak).map((g) => g.id);
    if (!res.played) return;
    if (res.cup) S.cups.push({ w: S.week, l: res.old, p: res.pos });
    const where = A.LEAGUES[res.now] + (res.move > 0 ? ' ligine yükseldin' : res.move < 0 ? ' ligine düştün' : ' liginde kaldın');
    C.note(`${S.week}. haftayı ${res.pos}. sırada bitirdin: ${where}.`);
    if (res.rival) C.note(`Haftalık rakibin ${res.rival.name} ${res.rival.ahead ? 'geride kaldı' : 'haftayı önünde bitirdi'}.`);
    if (res.opened.length) C.note(`${A.LEAGUES[S.peak]} Ligi'yle açılan oyunlar: ${res.opened.map((id) => A.game(id).name).join(', ')}.`);
    if (S.peak > before) C.note(`Köyde ${A.LEAGUES[S.peak]} arazisi açıldı.`);
  };

  // ---- Palace parts ----
  C.parts = () => {
    const S = A.state, played = S.w + S.l > 0;
    const beaten = Object.keys(S.h2h).filter((n) => S.h2h[n].w > 0).sort((a, b) => S.h2h[a].first - S.h2h[b].first);
    return [
      { id: 'temel', name: 'Temel', done: played ? 1 : 0, total: 1 },
      ...A.games.map((g) => ({ id: 'oda-' + g.id, game: g.id, name: g.name + ' odası', done: C.tier(g.id), total: 4 })),
      { id: 'kule', name: 'Kule', done: played ? S.peak + 1 : 0, total: 5 },
      { id: 'kapi', name: 'Kapı', done: Math.min(S.w, C.GATE), total: C.GATE },
      { id: 'kupa', name: 'Kupa nişleri', done: Math.min(S.cups.length, C.CUPS), total: C.CUPS },
      { id: 'levha', name: 'Rakip levhaları', done: Math.min(beaten.length, C.PLAQUES), total: C.PLAQUES, names: beaten.slice(0, C.PLAQUES) },
      // Seals taken in other palaces; they stay after the week that group lasted.
      { id: 'muhur', name: 'Mühür eşiği', done: Math.min(S.seals.taken.length, C.SEALS), total: C.SEALS, names: S.seals.taken.map((x) => `${A.game(x.g) ? A.game(x.g).name : x.g}, ${x.from}`) },
      // The courtyard is the one part that is built and chosen: four plots, two floors each.
      { id: 'avlu', name: 'Avlu', done: A.yard.floors(S.yard), total: A.yard.PLOTS * 2, yard: S.yard },
    ];
  };
  // Every part weighs the same, so nine of the sixteen shares come from mastery.
  C.percentOf = (p) => Math.round((100 * p.reduce((s, x) => s + x.done / x.total, 0)) / p.length);
  C.percent = () => C.percentOf(C.parts());
  C.snap = () => C.parts().map((p) => p.done);
  const gainText = (p) => (
    p.id === 'temel' ? 'Temel atıldı'
      : p.game ? `${p.name}: ${C.TIERS[p.done - 1]} aşaması`
        : p.id === 'kule' ? `Kule: ${A.LEAGUES[p.done - 1]} katı`
          : p.id === 'kapi' ? `Kapı: ${p.done}/${p.total} tuğla`
            : p.id === 'kupa' ? `Kupa nişi: ${p.done}. kupa`
              : p.id === 'muhur' ? `Mühür: ${p.names[p.done - 1]}`
                : p.id === 'avlu' ? 'Avlu: yeni kat'
                  : `Rakip levhası: ${p.names[p.done - 1]}`);
  // What was added since a snapshot: [{ id, text }].
  C.gained = (before) => C.parts()
    .map((p, i) => (p.done > (before[i] || 0) ? { id: p.id, text: gainText(p) } : null)).filter(Boolean);

  // ---- Racing your own record ----
  // A fresh puzzle each time, so it cannot be memorised; the other bar moves at the pace of the record run.
  C.ghost = (id) => {
    const S = A.state, g = A.game(id), st = S.stats[id];
    if (!st || st.best == null) return;
    const stamps = st.run ? st.run.map((x) => x / 10) : Array.from({ length: g.steps }, (_, i) => (st.best * (i + 1)) / g.steps);
    const head = () => h('div', { class: 'vs' }, h('span', null, 'Sen'), h('span', { class: 'muted' }, g.name), h('span', null, `Rekor ${A.sec(st.best)} sn`));
    A.introCard({
      g, header: head(), label: 'Rekoruna karşı',
      start: () => A.runRace({
        g, puzzle: g.make(S.league, seeded((Math.random() * 4294967296) >>> 0)), header: head(), oppName: 'Rekorun', oppStamps: stamps,
        onEnd(res, info) {
          const beat = res === 'win' && info.time != null && info.time < st.best;
          const old = st.best, was = C.tier(id);
          if (info.time != null) C.timed(g, info.time, S.league);
          if (beat) {
            st.best = info.time;
            st.run = info.stamps.map((x) => Math.round(x * 10));
            C.afterRound(g, was, old);
            A.save();
          }
          A.fx.cue(beat ? 'fanfare' : 'lose');
          const el = A.stage();
          A.put(el,
            h('div', { class: 'verdict ' + (beat ? 'win' : 'draw') },
              h('p', { class: 'muted' }, `${g.name}: rekoruna karşı`),
              A.glyph(id, 72),
              h('h1', { class: 'huge banner ' + (beat ? 'win' : 'draw') }, beat ? 'Rekor kırıldı' : 'Rekorun duruyor'),
              h('span', { class: 'chip ink' }, beat ? `${A.sec(old - st.best)} sn daha hızlı` : info.time != null ? `${A.sec(info.time - old)} sn geride` : `${g.steps - info.mine} adım kalmıştı`)),
            h('div', { class: 'fill center' },
              A.duo({ crest: A.crest('Sen', 68, true), name: 'Bu deneme', value: info.time != null ? A.sec(info.time) : `${info.mine}/${g.steps}`, unit: info.time != null ? 'sn' : 'adım', win: beat },
                { crest: A.glyph(id, 68), name: beat ? 'Eski rekor' : 'Rekorun', value: A.sec(old), unit: 'sn', win: !beat }),
              // Where this game stands in the palace, and what the next stage asks for.
              h('div', { class: 'nextup' }, A.pips(C.tier(id), 4), h('b', null, C.TIERS[Math.max(1, C.tier(id)) - 1]), h('span', null, C.next(id)))),
            btn('Bir daha', () => C.ghost(id), 'primary xl'),
            btn('Oyunlara dön', () => A.go('games')));
          if (beat) A.fx.confetti();
        },
      }),
    });
  };

  // ---- Duel: one head-to-head game against somebody from the group ----
  // It stands outside the league: no points and no rating. Wins count for the game's mastery, so its palace room grows here.
  C.duel = (id) => {
    const S = A.state, g = A.game(id), opp = A.league.nearOpp();
    const head = () => h('div', { class: 'vs' }, h('span', null, 'Sen'), h('span', { class: 'muted' }, g.name + ' düellosu'), h('span', null, opp.name));
    A.introCard({
      g, header: head(), label: 'Düello', wait: !S.learned[id], // a first duel is taught on its card, like a first race
      start: () => A.runDuel({
        g, level: S.league, opp, header: head(),
        onEnd(win, line) {
          const snap = C.snap(), was = C.tier(id);
          S.learned[id] = true; // one duel played is how a duel game is learned
          const st = S.stats[id] || (S.stats[id] = { played: 0, won: 0, best: null });
          st.played++;
          if (win) st.won++;
          C.afterRound(g, was, null);
          A.save();
          A.fx.cue(win ? 'fanfare' : 'lose');
          const el = A.stage();
          A.put(el,
            h('div', { class: 'verdict ' + (win ? 'win' : 'loss') },
              head(),
              // The two faces: the loser's goes grey.
              h('div', { class: 'faces' }, h('span', { class: win ? '' : 'lost' }, A.crest('Sen', 84, true)), h('i', null, 'VS'), h('span', { class: win ? 'lost' : '' }, A.crest(opp.name, 84))),
              h('h1', { class: 'huge banner ' + (win ? 'win' : 'loss') }, win ? 'Düello senin' : 'Düello gitti'),
              h('p', { class: 'rule' }, line)),
            h('div', { class: 'fill center' },
              h('div', { class: 'stats take' },
                h('div', null, A.glyph(id, 40), h('b', null, `${st.won}-${st.played - st.won}`), h('span', null, g.name + ' düelloların')),
                h('div', null, A.pips(C.tier(id), 4), h('b', null, C.TIERS[Math.max(1, C.tier(id)) - 1]), h('span', null, 'oda kademesi'))),
              h('p', { class: 'muted center-text' }, C.next(id)),
              A.palace.gainBox(C.gained(snap))),
            btn('Bir düello daha', () => C.duel(id), 'primary xl'),
            btn('Oyunlara dön', () => A.go('games')));
          if (win) A.fx.confetti();
        },
      }),
    });
  };

  // ---- A three-week-old career, for showing the prototype without playing fifty matches first ----
  C.sample = () => {
    const S = (A.state = A.fresh()), L = A.league;
    Object.assign(S, { onboarded: true, mmr: 1250, league: 2, peak: 2, week: 4, day: 3, today: 2, w: 34, l: 21, streak: 2 });
    // [rounds played, rounds won, best time as a share of par]
    const rows = { oda: [30, 26, 0.66], sira: [24, 13, 0.92], hesap: [22, 11, 0.95], suru: [18, 7, 0.9], yon: [14, 4, 0.85], anahtar: [12, 7, 0.9], kule: [10, 5, 0.96] };
    A.games.forEach((g) => {
      const r = rows[g.id];
      if (!r) return;
      S.learned[g.id] = true;
      const best = g.kind === 'race' ? Math.round(A.par(g, S.league) * r[2] * 10) / 10 : null;
      S.stats[g.id] = { played: r[0], won: r[1], best };
      if (best != null) {
        S.stats[g.id].share = r[2];
        // The record run's step times, uneven the way a played run is.
        const rnd = seeded(g.steps * 97 + r[0]), w = Array.from({ length: g.steps }, () => 0.7 + rnd.float() * 0.6), sum = w.reduce((a, b) => a + b, 0);
        let t = 0;
        S.stats[g.id].run = w.map((x) => Math.round((t += (x / sum) * best) * 10));
      }
    });
    S.group = L.makeGroup();
    S.rival = L.pickRival();
    Object.assign(L.me(), { o: 12, g: 7, m: 5, p: 23 });
    L.catchUp();
    const names = S.group.filter((r) => !r.me && r.name !== S.rival).map((r) => r.name);
    S.h2h[names[0]] = { w: 3, l: 1, last: 'w', first: 1 };
    S.h2h[names[1]] = { w: 2, l: 2, last: 'w', first: 6 };
    S.h2h[names[2]] = { w: 1, l: 0, last: 'w', first: 11 };
    S.h2h[names[3]] = { w: 2, l: 3, last: 'l', first: 15 };
    S.h2h[S.rival] = { w: 1, l: 2, last: 'l', first: 22 };
    S.h2h[names[4]] = { w: 1, l: 1, last: 'w', first: 29 };
    S.h2h[names[5]] = { w: 0, l: 2, last: 'l' };
    S.cups = [{ w: 1, l: 0, p: 4 }, { w: 2, l: 1, p: 2 }];
    // The courtyard: a full home hall, a watchtower, and stone for one decision: the watchtower's second floor, or the third plot.
    S.stone = 46;
    S.yard = { plots: 2, slots: [{ k: 'ulak', f: 1, p: 4, q: 4 }, { k: 'gozcu', f: 1, p: 8, q: 8 }, null, null], used: null };
    // The village: four groves (two of its own, two on the Silver and Gold land), two of them full; wood for the same decision; and a big log lying there, to be won from a neighbour.
    S.wood = 17;
    S.village = { reach: 2, reachSeen: 2, anit: {}, groves: [{ at: 0 }, { at: Date.now() - 2.2 * A.village.TICK / A.village.bounty(2) }, { at: 0 }, { at: Date.now() - 4.4 * A.village.TICK / A.village.bounty(2) }], big: { g: 'hesap', opp: names[1], n: A.village.bigSize(2), tries: 0 }, logs: { day: '4.3', n: 1, at: 0 }, lastBig: null, bench: A.bench.blank() };
    // The workshop mid-way to a second floor: a roof and an arch made, and pairs waiting to be put together.
    Object.entries({ 20: 'w4', 21: 'w3', 15: 'w2', 16: 'w2', 24: 's4', 23: 's3', 19: 's2', 18: 's1', 14: 's1' }).forEach(([i, id]) => { S.village.bench.cells[i] = id; });
    // Seals: three taken in earlier weeks, one of the player's own held by this week's rival, and last night's visits.
    S.seals.taken = [{ from: names[0], g: 'oda', w: 2, t: 14.8 }, { from: names[2], g: 'yon', w: 3, t: 15.9 }, { from: names[3], g: 'oda', w: 3, t: 14.1 }];
    const iz = A.game('hesap'), izT = Math.round(A.par(iz, S.league) * 0.91 * 10) / 10;
    S.seals.lost = { hesap: { by: S.rival, t: izT, w: S.week } };
    S.news = [
      { w: 4, d: 2, by: names[1], g: 'suru', lost: false, t: Math.round(A.par(A.game('suru'), S.league) * 0.81 * 10) / 10, seen: true },
      { w: 4, d: 3, by: S.rival, g: 'hesap', lost: true, wood: 3, t: izT, seen: false },
      { w: 4, d: 3, by: names[4], g: 'oda', lost: false, t: Math.round(A.par(A.game('oda'), S.league) * 0.78 * 10) / 10, seen: false },
    ];
    S.log = [
      [1, 1, `İlk maçını kazandın. Rakip: ${names[0]}, skor 2-1.`],
      [1, 2, '3 maçlık galibiyet serisi.'],
      [1, 4, 'Oda: Kalfa oldun.'],
      [1, 7, '1. haftayı 4. sırada bitirdin: Gümüş ligine yükseldin.'],
      [2, 2, 'Sürü rekoru: 18,4 sn (eskisi 20,9).'],
      [2, 3, `İlk kez yendiğin rakip: ${names[2]} (2-0).`],
      [2, 5, '5 maçlık galibiyet serisi.'],
      [2, 7, '2. haftayı 2. sırada bitirdin: Altın ligine yükseldin.'],
      [3, 2, 'Oda: Usta oldun.'],
      [3, 4, `Rövanş alındı: ${names[1]} (2-1).`],
      [3, 7, '3. haftayı 8. sırada bitirdin: Altın liginde kaldın.'],
      [4, 1, 'Oda: Üstat oldun.'],
      [4, 2, `Haftalık rakibin ${S.rival} karşısında yenilgi (1-2).`],
      [4, 2, `Büyük kütük senin: Oda raundunda ${names[0]} geride kaldı, 16 odun.`],
    ].map(([w, d, t]) => ({ w, d, t }));
    S.seenPct = C.percent(); // a loaded career has nothing waiting to be shown being built
    A.save();
    A.go('home'); // the notice about last night's visits is the way into the palace
  };
})();
