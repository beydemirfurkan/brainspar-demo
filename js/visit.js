// Visits: a palace is a place somebody else can walk into. Every race room holds its owner's record, and the record is the room's seal.
// A visitor races that record, either for nothing (friendly) or for the seal (a challenge; a few a day). The owner never loses anything
// built, only the seal, and wins it back by beating the time that took it.
// Until real players exist, the other palaces and the visits paid to the player are made from the group members' own ratings.
(function () {
  'use strict';
  const { h, btn, seeded, pick, toast } = Lab.ui;
  const A = window.Arena;
  const C = A.career, L = A.league, P = A.palace;
  const V = (A.visit = {});

  A.RAIDS = 3; // challenges for a seal, per day
  V.PROTO = 'Prototip: gruptakiler, sarayları ve ziyaretleri reytingden üretilir; gerçek oyuncu yok.';

  const day = () => A.state.week + '.' + A.state.day;
  // Ulak kapısı adds one.
  V.rights = () => A.RAIDS + (A.yard.floor('ulak') >= 1 ? 1 : 0);
  // Today's rights as seals: full ones left, spent ones hollow; the words go to the screen reader.
  V.rightsChip = (extra) => {
    const left = V.left(), all = V.rights();
    return h('span', { class: 'chip rights' + (left ? ' on' : ''), role: 'img', 'aria-label': `Bugün ${left}/${all} mühür hakkın var` },
      Array.from({ length: all }, (_, i) => h('i', { class: i < left ? '' : 'spent' }, A.icon('seal', 18))), extra ? h('span', null, extra) : null);
  };
  V.left = () => { const r = A.state.raids; return V.rights() - (r && r.day === day() ? r.used : 0); };
  const spend = () => { const S = A.state; if (!S.raids || S.raids.day !== day()) S.raids = { day: day(), used: 0 }; S.raids.used++; };
  const hash = (s) => [...s].reduce((x, c) => (x * 31 + c.codePointAt(0)) >>> 0, 7);
  const even = (secs, steps) => Array.from({ length: steps }, (_, i) => (secs * (i + 1)) / steps);

  // The player's own record in a game, in seconds on this league's board (records are kept as a share of par).
  V.mine = (g) => {
    const st = A.state.stats[g.id];
    if (!st || st.best == null) return null;
    return (st.share != null ? st.share : st.best / A.par(g, 0)) * A.par(g, A.state.league);
  };
  // One run as a bar: its length is the time on a shared scale, the marks are the moments each step was finished.
  const lane = (who, secs, stamps, scale, me) => h('div', { class: 'split' + (me ? ' me' : '') },
    h('span', null, who),
    h('div', { class: 'track' }, h('div', { style: { width: (100 * secs) / scale + '%' } }, (stamps || []).slice(0, -1).map((t) => h('i', { style: { left: (100 * t) / secs + '%' } })))),
    h('b', null, A.sec(secs)));
  const taken = (name, id) => A.state.seals.taken.some((x) => x.from === name && x.g === id && x.w === A.state.week);

  // What a group member's palace holds this week. The same member gives the same palace every time it is opened.
  V.home = (row) => {
    const S = A.state, lg = S.league, r = seeded(hash(row.name + '|' + S.week));
    const base = row.mmr < L.centre(lg) - 110 ? 1 : row.mmr < L.centre(lg) + 110 ? 2 : 3;
    const rooms = A.games.map((g) => {
      const fav = g.id === row.best, drop = r.float() < 0.25 ? 1 : 0;
      const tier = A.opensAt(g) <= lg ? Math.max(1, Math.min(4, base + (fav ? 1 : 0) - drop)) : 0;
      const room = { g, tier, secs: null, stamps: null };
      if (tier && g.kind === 'race') {
        // A record is a good day: a little under what the member usually plays.
        room.secs = A.par(g, lg) * A.pace(g, row.mmr) * (fav ? 0.88 : 1) * (0.84 + r.float() * 0.08);
        const w = Array.from({ length: g.steps }, () => 0.7 + r.float() * 0.6), sum = w.reduce((a, b) => a + b, 0);
        let t = 0;
        room.stamps = w.map((x) => (t += (x / sum) * room.secs));
      } else r.float();
      return room;
    });
    const holds = Object.keys(S.seals.lost).filter((id) => S.seals.lost[id].by === row.name), yard = A.yard.botYard(row);
    const parts = [
      { id: 'temel', done: 1, total: 1 },
      ...rooms.map((x) => ({ id: 'oda-' + x.g.id, game: x.g.id, done: x.tier, total: 4 })),
      { id: 'kule', done: Math.min(5, lg + 1 + (r.float() < 0.2 ? 1 : 0)), total: 5 },
      { id: 'kapi', done: Math.min(C.GATE, Math.round(row.power * 36 + lg * 9 + r.rnd(8))), total: C.GATE },
      { id: 'kupa', done: Math.min(C.CUPS, r.rnd(lg + 2)), total: C.CUPS },
      { id: 'levha', done: Math.min(C.PLAQUES, 1 + lg + r.rnd(4)), total: C.PLAQUES, names: [] },
      { id: 'muhur', done: Math.min(C.SEALS, r.rnd(3) + holds.length), total: C.SEALS, names: [] },
      { id: 'avlu', done: A.yard.floors(yard), total: A.yard.PLOTS * 2, yard },
    ];
    return { rooms, parts, holds, yard, pct: C.percentOf(parts) };
  };

  // ---- Somebody's palace ----
  // The visit goes back to the tab it was opened from.
  const BACK = { home: 'Ana', league: 'Lig', palace: 'Saray' };
  let from = 'league';
  V.open = (name, tab) => { from = BACK[tab] ? tab : 'league'; A.go('visit', name); };
  A.screens.visit = (name) => {
    const S = A.state, row = L.row(name);
    if (!row) return A.go('league');
    const el = A.stage(), home = V.home(row), rec = C.versus(name);
    const place = L.table().indexOf(row) + 1, left = V.left();
    A.put(el,
      A.block('hub tall guest',
        h('div', { class: 'row spread' }, btn(BACK[from], () => A.go(from), 'small back'), h('div', { class: 'row' }, V.rightsChip('mühür hakkın'), h('button', { class: 'round help', type: 'button', 'aria-label': 'Mühür nasıl alınır', onclick: V.explain }, '?'))),
        h('div', { class: 'plate' }, A.crest(name, 42), h('div', null, h('strong', null, name), h('span', null, `${row.country}, reyting ${row.mmr}`))),
        V.pins(P.scene(home.parts, true), row),
        A.seam('castle', `%${home.pct} kuruldu`)),
      h('div', { class: 'row' }, h('span', { class: 'chip' }, `Grupta ${place}.`), rec.w + rec.l ? h('span', { class: 'chip', role: 'img', 'aria-label': `Aranızda ${rec.w}-${rec.l}` }, A.icon('swords', 14), `${rec.w}-${rec.l}`) : null,
        // What stands uncollected in their groves: a seal taken here brings a share of it.
        h('button', { class: 'chip ky-loose', type: 'button', 'aria-label': `Korusunda ${A.village.botLoose(row)} odun toplanmamış`, onclick: () => toast(`Korusunda ${A.village.botLoose(row)} odun toplanmamış. Burada mühür alırsan ${A.village.loot(row)} tanesi senin.`) },
          A.icon('wood', 16), `${A.village.botLoose(row)} koruda`)),
      home.holds.length ? [
        h('h2', null, 'Senden aldığı mühürler'),
        h('ul', { class: 'plain seals' }, home.holds.map((id) => {
          const g = A.game(id), x = S.seals.lost[id];
          return h('li', null, A.glyph(id, 44), h('div', null, h('strong', null, g.name + ' mührün'), h('span', null, `${A.sec(x.t)} saniyeyle rekorunu geçti.`)),
            btn('Geri al', () => V.run(row, { g, secs: x.t, stamps: even(x.t, g.steps) }, 'back'), 'small red'));
        })),
      ] : null,
      h('h2', null, 'Odalar'),
      h('div', { class: 'ggrid rooms' }, home.rooms.map((x) => {
        const race = x.tier > 0 && x.g.kind === 'race', mine = race && taken(name, x.g.id);
        return h('button', { class: 'gtile' + (race ? '' : ' locked') + (mine ? ' fresh' : ''), type: 'button', disabled: race ? null : '', onclick: () => A.go('room', { name, id: x.g.id }) },
          A.glyph(x.g.id, 52),
          h('strong', null, x.g.name),
          A.pips(x.tier, 4),
          h('small', null, !x.tier ? 'Henüz kurmadı' : !race ? 'Düello odası' : mine ? 'Mührü sende' : `Rekor ${A.sec(x.secs)} sn`));
      })),
      h('h2', null, 'Avlusu'),
      A.yard.guestList(home.yard, row.best));
  };

  // ---- One room: the record, and the two ways to try it ----
  A.screens.room = (arg) => {
    const S = A.state, row = L.row(arg.name);
    if (!row) return A.go('league');
    const room = V.home(row).rooms.find((x) => x.g.id === arg.id), g = room.g;
    const el = A.stage(), left = V.left(), mine = V.mine(g), has = taken(row.name, g.id), known = A.isOpen(g);
    const ahead = mine != null && mine < room.secs, prize = A.yard.floor('konuk') >= 2 ? 4 : 2, loot = A.village.loot(row);
    const tile = (pic, v, label) => h('div', null, pic, h('b', null, v), h('span', null, label));
    A.put(el,
      A.block('guest',
        h('div', { class: 'row spread' }, btn(row.name, () => A.go('visit', row.name), 'small back'), V.rightsChip()),
        h('div', { class: 'ihead' }, A.glyph(g.id, 64), h('div', null, h('span', { class: 'chip on' }, 'Rekor odası'), h('h1', null, g.name))),
        // How far the player's own record is from the one to beat.
        A.seam(ahead ? 'up' : 'clock', mine == null ? 'İlk denemen rekorun olur' : ahead ? `Rekorun ${A.sec(room.secs - mine)} sn önde` : `${A.sec(mine - room.secs)} sn hızlanman gerek`)),
      h('div', { class: 'fill center' },
        A.duo({ crest: A.crest('Sen', 68, true), name: 'Sen', value: mine == null ? '–' : A.sec(mine), unit: 'rekorun, sn', win: ahead || null },
          { crest: A.crest(row.name, 68), name: row.name, value: A.sec(room.secs), unit: 'buradaki rekor, sn', win: ahead ? null : true }),
        h('div', { class: 'stats take' },
          tile(A.icon('seal', 34), has ? 'Sende' : 'Mühür', has ? 'hafta sonuna kadar' : 'geçersen senin'),
          has ? null : tile(A.icon('stone', 34), '+' + prize, 'taş'),
          has ? null : tile(A.icon('wood', 34), '+' + loot, 'korusundan'),
          tile(A.pips(room.tier, 4), C.TIERS[room.tier - 1], 'oda kademesi')),
        known && !has ? h('p', { class: 'muted center-text' }, 'Geçemezsen hak yanar; dostça denemede yanmaz.') : null),
      !known ? [h('p', { class: 'muted center-text' }, 'Bu oyunu henüz açmadın.'), btn('Oyuna git', () => A.go('practice', { id: g.id }), 'primary xl')]
        : [
          has ? null : h('button', { class: 'btn primary xl', type: 'button', disabled: left ? null : '', onclick: () => V.run(row, room, 'seal') }, left ? 'Mührü al (1 hak)' : 'Bugünkü hakların bitti'),
          btn('Dostça dene', () => V.run(row, room, 'friendly'), has ? 'primary xl' : ''),
        ]);
  };

  // A run finished outside the league still goes in the record book: the time is measured, and a best time is kept with its steps.
  V.keep = (g, info) => {
    const S = A.state, was = C.tier(g.id), st = S.stats[g.id] || (S.stats[g.id] = { played: 0, won: 0, best: null }), old = st.best;
    if (info.time == null) return;
    C.timed(g, info.time, S.league);
    if (st.best == null || info.time < st.best) { st.best = info.time; st.run = info.stamps.map((x) => Math.round(x * 10)); C.afterRound(g, was, old); }
  };

  // mode: 'friendly' (nothing at stake) | 'seal' (a challenge) | 'back' (the player's own seal, against the time that took it)
  V.run = (row, room, mode) => {
    const S = A.state, g = room.g;
    const label = mode === 'seal' ? 'Mühür denemesi' : mode === 'back' ? 'Mührünü geri al' : 'Dostça';
    const head = () => h('div', { class: 'vs' }, h('span', null, 'Sen'), h('span', { class: 'muted' }, `${g.name}: ${label.toLocaleLowerCase('tr')}`), h('span', null, row.name));
    A.introCard({
      g, header: head(), label: `${label}: ${A.sec(room.secs)} sn içinde bitir`, wait: !S.learned[g.id],
      start: () => {
        // The right is spent when the race starts, so walking away from a race that is going badly costs it too.
        if (mode === 'seal') { spend(); A.save(); }
        A.runRace({
          g, puzzle: g.make(S.league, seeded((Math.random() * 4294967296) >>> 0)), header: head(), oppName: row.name, oppStamps: room.stamps,
          onEnd(res, info) {
            const beat = res === 'win' && info.time != null, snap = C.snap();
            V.keep(g, info);
            // Stone: a seal pays 2 (4 with the guest hall's second floor); the guest hall pays 1 for a friendly record, a few times a day.
            // Wood: a seal also brings a share of what stood uncollected in that palace's groves.
            let stone = 0, wood = 0, spared = false;
            if (beat && mode === 'seal') { stone = A.yard.earn(A.yard.floor('konuk') >= 2 ? 4 : 2); S.wood += wood = A.village.loot(row); }
            if (beat && mode === 'friendly' && A.yard.floor('konuk') >= 1 && A.yard.used('guest') < A.yard.GUEST) { A.yard.use('guest'); stone = A.yard.earn(1); }
            // Ulak kapısı, second floor: the day's first failed challenge gives its right back.
            if (!beat && mode === 'seal' && A.yard.floor('ulak') >= 2 && !S.raids.spared) { S.raids.used--; S.raids.spared = spared = true; }
            if (beat && mode === 'seal') {
              S.seals.taken.push({ from: row.name, g: g.id, w: S.week, t: Math.round(info.time * 10) / 10 });
              C.note(`${g.name} mührü alındı: ${row.name} sarayında ${A.sec(info.time)} sn (rekor ${A.sec(room.secs)}).`);
            }
            if (beat && mode === 'back') { delete S.seals.lost[g.id]; C.note(`${g.name} mührün geri geldi. Alan: ${row.name}.`); }
            A.save();
            A.fx.cue(beat ? 'fanfare' : 'lose');
            const el = A.stage(), left = V.left(), gained = C.gained(snap);
            const title = !beat ? 'Rekor dayandı' : mode === 'seal' ? 'Mühür senin' : mode === 'back' ? 'Mühür evinde' : 'Rekoru geçtin';
            A.put(el,
              h('div', { class: 'verdict ' + (beat ? 'win' : 'loss') },
                head(),
                beat && mode !== 'friendly' ? V.flight(row, mode === 'back') : beat ? A.glyph(g.id, 96) : A.crest(row.name, 84),
                h('h1', { class: 'huge banner ' + (beat ? 'win' : 'loss') }, title),
                h('span', { class: 'chip ' + (beat ? 'ink' : 'hot') }, beat ? (A.sec(info.time) === A.sec(room.secs) ? 'Kıl payı' : `${A.sec(room.secs - info.time)} sn farkla`)
                  : info.time != null ? `${A.sec(info.time - room.secs)} sn geride` : `${g.steps - info.mine} adım kalmıştı`)),
              h('div', { class: 'fill start center' },
                A.duo({ crest: A.crest('Sen', 68, true), name: 'Sen', value: info.time != null ? A.sec(info.time) : `${info.mine}/${g.steps}`, unit: info.time != null ? 'sn' : 'adım', win: beat },
                  { crest: A.crest(row.name, 68), name: row.name, value: A.sec(room.secs), unit: 'rekor, sn', win: !beat }),
                mode === 'friendly' ? null : V.rightsChip('kalan hak'),
                stone ? h('p', { class: 'earned' }, A.icon('stone', 22), h('b', null, `+${stone} taş`), wood ? [A.icon('wood', 22), h('b', null, `+${wood} odun`)] : null, mode === 'friendly' ? ' Konuk salonundan.' : wood ? ' Mühür ve korusundan pay.' : ' Mühür için.') : null,
                spared ? h('p', { class: 'muted' }, 'Ulak kapısı: günün ilk başarısız mühür denemesi hak yakmadı.') : null,
                mode === 'friendly' ? h('p', { class: 'muted' }, beat ? 'Dostça denemede mühür el değiştirmez. Mührü almak için mühür hakkını kullan.' : 'Dostça denemede hiçbir şey yanmaz.')
                  : !beat && g.tip ? h('p', { class: 'tip' }, h('b', null, 'Bir dahakine: '), g.tip) : null,
                P.gainBox(gained)),
              btn('Saraya dön', () => A.go('visit', row.name), 'primary xl'),
              // A lost challenge or a lost win-back can be practised for nothing; a win with nothing new built still leads home.
              mode === 'friendly' ? btn('Bir daha dene', () => V.run(row, room, 'friendly'))
                : !beat ? btn(mode === 'back' ? 'Bir daha dene' : 'Dostça dene', () => V.run(row, room, mode === 'back' ? 'back' : 'friendly'))
                  : gained.length ? null : btn('Kendi sarayına git', () => A.go('palace')));
            if (beat) A.fx.confetti();
          },
        });
      },
    });
  };

  // ---- Visits paid to the player while a day passes ----
  // One to three group members rated close to the player try a room each. Their time is that day's play, not their record:
  // from 15% under their usual pace to 15% over it.
  V.overnight = () => {
    const S = A.state, lg = S.league;
    const near = S.group.filter((r) => !r.me).sort((a, b) => Math.abs(a.mmr - S.mmr) - Math.abs(b.mmr - S.mmr)).slice(0, 6);
    for (let k = 1 + Math.floor(Math.random() * 3); k > 0; k--) {
      const open = A.games.filter((g) => g.kind === 'race' && V.mine(g) != null && !S.seals.lost[g.id]);
      if (!open.length) return;
      const g = pick(open), by = pick(near), mine = V.mine(g);
      const raw = A.par(g, lg) * A.pace(g, by.mmr) * (0.85 + Math.random() * 0.3) * (g.id === by.best ? 0.88 : 1);
      // A taken seal has to be winnable back within the week, so a made-up visitor passes the record by 8% at most.
      const lost = raw < mine, t = lost ? Math.max(raw, mine * 0.92) : raw;
      // Whoever takes a seal also leaves with a share of the wood still standing in the groves; collected wood is out of reach.
      let wood = 0;
      if (lost) {
        wood = A.village.raided();
        S.seals.lost[g.id] = { by: by.name, t: Math.round(t * 10) / 10, w: S.week };
        C.note(`${g.name} mührün gitti: ${by.name} ${A.sec(t)} saniyeyle rekorunu geçti` + (wood ? `, korundan ${wood} odun götürdü.` : '.'));
      } else A.yard.earn(1); // a visit defended is a stone
      S.news.push({ w: S.week, d: S.day, by: by.name, g: g.id, lost, wood, t: Math.round(t * 10) / 10, mine: Math.round(mine * 10) / 10, seen: false });
    }
    if (S.news.length > 12) S.news.splice(0, S.news.length - 12);
  };
  // The group breaks up at the week's end, so a seal somebody else still holds comes home.
  V.weekEnd = () => {
    const S = A.state, n = Object.keys(S.seals.lost).length;
    if (n) C.note(n > 1 ? `Hafta bitti: başkasında kalan ${n} mührün sarayına döndü.` : 'Hafta bitti: başkasında kalan mührün sarayına döndü.');
    S.seals.lost = {};
  };

  V.unseen = () => A.state.news.filter((x) => !x.seen);
  // "3 ziyaret: 2 savunma, 1 mühür gitti"
  V.summary = (list) => {
    const lost = list.filter((x) => x.lost).length, held = list.length - lost;
    return `${list.length} ziyaret: ` + [held ? `${held} savunma` : null, lost ? `${lost} mühür gitti` : null].filter(Boolean).join(', ');
  };

  // The seals part of the player's own palace page, as pictures: each race room with its seal in place or in somebody's hand,
  // the seals collected from other palaces, and who came by last night. One sentence says what a seal is.
  V.panel = (fresh) => {
    const S = A.state, left = V.left();
    const races = A.games.filter((g) => g.kind === 'race' && A.isOpen(g));
    // A room: its game, a seal on it (gold when in place, the holder's face when taken), and the record that guards it.
    const room = (g) => {
      const rec = V.mine(g), away = S.seals.lost[g.id], back = away && L.row(away.by);
      const tier = A.career.tier(g.id);
      return h('button', { class: 'sealroom' + (away ? ' away' : rec == null ? ' none' : '') + (fresh && fresh.has && fresh.has('oda-' + g.id) ? ' new' : ''), type: 'button', style: { '--g': A.tint(g.id) },
        'aria-label': `${g.name}: ` + (away ? `mührün ${away.by}'da` : rec == null ? 'henüz rekor yok' : `mührün yerinde, rekorun ${A.sec(rec)} saniye`),
        onclick: () => (back ? V.open(away.by, 'palace') : toast(away ? `${g.name} mührün ${away.by}'da; hafta bitince döner.` : rec == null ? `${g.name}: bir lig raundunu bitirince rekorun olur, mührün de gelir.` : `${g.name} rekorun ${A.sec(rec)} sn. Bunu geçen mührü alır.`)) },
        h('span', { class: 'pic' }, A.glyph(g.id, 50), away ? h('span', { class: 'who' }, A.crest(away.by, 26)) : rec != null ? h('span', { class: 'mark' }, A.icon('seal', 18)) : null),
        A.pips(tier, 4),
        h('small', null, away ? (back ? 'Geri al' : away.by) : rec == null ? 'Rekor yok' : A.sec(rec) + ' sn'));
    };
    const kept = races.filter((g) => V.mine(g) != null && !S.seals.lost[g.id]).length, mine = races.filter((g) => V.mine(g) != null).length;
    const news = S.news.filter((x) => !(x.lost && S.seals.lost[x.g] && S.seals.lost[x.g].by === x.by)).reverse().slice(0, 3);
    S.news.forEach((x) => { x.seen = true; });
    A.save();
    const taken = S.seals.taken.slice().reverse();
    return [
      h('div', { class: 'row spread', id: 'muhurler' }, h('h2', null, 'Odalar'), h('span', { class: 'chip' }, A.icon('seal', 14), `${kept}/${mine} mühür yerinde`)),
      h('p', { class: 'muted howto' }, 'Her oda bir oyun. Yıldızlar ustalığın, mühür rekorun: rekorunu geçen mührü alır.'),
      h('div', { class: 'sealrooms' }, races.map(room)),
      taken.length ? [h('h3', null, 'Topladıkların'), h('div', { class: 'stamps' }, taken.slice(0, 8).map((x) => h('span', { class: 'stamp', title: `${A.game(x.g) ? A.game(x.g).name : x.g}, ${x.from}` },
        A.glyph(x.g, 40), h('span', { class: 'who' }, A.crest(x.from, 22)), h('small', null, x.from))))] : null,
      // Who tried the player's rooms last night, and how it ended.
      news.length ? [h('h3', null, 'Gelen ziyaretler'), h('ol', { class: 'plain feed' }, news.map((x) => h('li', null, A.crest(x.by, 34), A.glyph(x.g, 32),
        h('div', null, h('strong', null, x.by), h('small', null, x.lost ? `${A.game(x.g).name} rekorunu geçti` : `${A.game(x.g).name}: ${A.sec(x.t)} sn, geçemedi`)),
        x.lost ? h('em', { class: 'bad', role: 'img', 'aria-label': 'Mühür gitti' + (x.wood ? `, ${x.wood} odun götürdü` : '') }, 'Mühür gitti', x.wood ? [A.icon('wood', 16), '−' + x.wood] : null)
          : h('em', { role: 'img', 'aria-label': 'Savundun, 1 taş' }, A.icon('stone', 16), '+1'))))] : null,
      h('div', { class: 'row spread gorow' }, V.rightsChip(), btn(left ? 'Mühür toplamaya git' : 'Dostça ziyaret et', () => A.go('league'), 'primary')),
    ];
  };

  // ---- Seals shown in the world, not described ----
  // A neighbour's palace as a picture: their building, their face, and what is between you right now.
  const palacePic = (pct, cls) => h('img', { class: cls || 'pal', src: P.stagePic(P.stageOf(pct)), alt: '', draggable: 'false' });
  // open: one of their records is slower than yours, so their seal is there for the taking.
  const state = (row) => {
    const home = V.home(row);
    const open = home.rooms.some((x) => x.secs && x.g.kind === 'race' && !taken(row.name, x.g.id) && V.mine(x.g) != null && V.mine(x.g) < x.secs);
    const mark = A.state.seals.taken.some((x) => x.from === row.name && x.w === A.state.week);
    return { home, open, holds: home.holds.length > 0, mark };
  };
  // The neighbours row on the home screen: whoever holds one of your seals first, then the rival, then the closest ratings.
  V.strip = () => {
    const S = A.state, others = S.group.filter((r) => !r.me);
    const holders = new Set(Object.values(S.seals.lost).map((x) => x.by));
    const list = others.slice().sort((a, b) => (holders.has(b.name) - holders.has(a.name)) || ((b.name === S.rival) - (a.name === S.rival)) || (Math.abs(a.mmr - S.mmr) - Math.abs(b.mmr - S.mmr))).slice(0, 6);
    let lit = false; // only the first open seal beckons
    return h('section', { class: 'hood', 'aria-label': 'Komşular' },
      h('div', { class: 'nbs' }, list.map((row) => {
        const st = state(row), beckon = st.open && !st.holds && !lit;
        if (beckon) lit = true;
        const say = st.holds ? 'senin mührün onda' : st.open ? 'mührü alınabilir' : st.mark ? 'mührünü aldın' : 'sarayına gir';
        return h('button', { class: 'nb' + (st.holds ? ' holds' : st.open ? ' open' : ''), type: 'button', 'aria-label': `${row.name}: ${say}`, onclick: () => V.open(row.name, 'home') },
          h('span', { class: 'frame' }, palacePic(st.home.pct),
            st.holds ? h('span', { class: 'badge bad' }, A.icon('seal', 22)) : st.open ? h('span', { class: 'badge' + (beckon ? ' lit' : '') }, A.icon('seal', 22)) : null,
            st.mark ? h('span', { class: 'stampmark' }, A.crest('Sen', 22, true)) : null,
            h('span', { class: 'pface' }, A.crest(row.name, 30))),
          h('small', null, row.name));
      }),
      // The last tile replays the three pictures.
      h('button', { class: 'nb ask', type: 'button', 'aria-label': 'Mühür nasıl alınır', onclick: V.explain }, h('span', { class: 'frame' }, '?'), h('small', null, 'Nasıl?'))));
  };
  // Faces pinned on a palace picture. On the player's own palace: whoever holds one of its seals (a touch goes to take it back).
  // On somebody else's: the player's own stamp, once for each seal taken from there this week.
  V.pins = (scene, row) => {
    const S = A.state;
    const list = row ? S.seals.taken.filter((x) => x.from === row.name && x.w === S.week).map((x) => ({ g: x.g, who: 'Sen', me: true }))
      : Object.keys(S.seals.lost).map((id) => ({ g: id, who: S.seals.lost[id].by }));
    list.slice(0, 4).forEach((x, i) => {
      const pin = h(row ? 'span' : 'button', { class: 'pin p' + i + (x.me ? ' mine' : ''), type: row ? null : 'button', 'aria-label': row ? null : `${x.who} senin ${A.game(x.g).name} mührünü aldı: geri al` },
        A.crest(x.who, 34, x.me), h('span', { class: 'sl' }, A.icon('seal', 18)));
      if (!row) pin.addEventListener('click', (e) => { e.stopPropagation(); V.open(x.who, 'home'); });
      scene.append(pin);
    });
    return scene;
  };
  // The seal leaves their palace and lands on yours; your stamp stays on theirs. back: your own seal coming home, no stamp.
  V.flight = (row, back) => h('div', { class: 'flight' + (back ? ' back' : ''), role: 'img', 'aria-label': back ? 'Mührün sarayına döndü' : `Mühür ${row.name} sarayından seninkine geçti` },
    h('div', { class: 'pside them' }, palacePic(V.home(row).pct), h('span', { class: 'pface' }, A.crest(row.name, 30)), back ? null : h('span', { class: 'stampmark' }, A.crest('Sen', 26, true))),
    h('span', { class: 'fly' }, A.icon('seal', 44)),
    h('div', { class: 'pside us' }, palacePic(A.career.percent()), h('span', { class: 'pface' }, A.crest('Sen', 30, true))));

  // Three moving pictures, a few words each: walk in, beat the record, take the seal. Shown once after the first match,
  // and again from any "?" beside the neighbours.
  V.explain = () => {
    const S = A.state, rv = S.rival || (S.group.find((r) => !r.me) || {}).name || 'Komşu';
    if (!S.seenSeals) { S.seenSeals = true; A.save(); }
    const beats = [
      ['walk', 'Komşunun sarayına gir'],
      ['race', 'Odadaki rekoru geç'],
      ['take', 'Mührü al, izini bırak'],
    ];
    let i = 0;
    const words = h('strong', { class: 'beatword' }), dots = h('div', { class: 'beatdots' }, beats.map(() => h('i')));
    const stage = h('div', { class: 'tale' },
      h('div', { class: 'pside us' }, palacePic(A.career.percent())),
      h('div', { class: 'pside them' }, palacePic(Math.max(36, A.career.percent() + 20)), h('span', { class: 'pface' }, A.crest(rv, 34)), h('span', { class: 'stampmark' }, A.crest('Sen', 26, true))),
      h('span', { class: 'walker' }, A.crest('Sen', 44, true)),
      h('div', { class: 'duel' },
        h('div', { class: 'ln me' }, A.crest('Sen', 26, true), h('i')),
        h('div', { class: 'ln rec' }, A.crest(rv, 26), h('i'))),
      h('span', { class: 'fly' }, A.icon('seal', 46)));
    const show = () => {
      stage.dataset.beat = beats[i][0];
      words.textContent = beats[i][1];
      [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    };
    const layer = A.sheet(h('div', { class: 'talebox' }, stage, words, dots,
      h('div', { class: 'col' }, btn('Komşulara bak', () => { layer.remove(); A.go('home'); A.ctx.later(() => { const s = document.querySelector('.hood'); if (s) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); }, 'primary xl'))));
    layer.classList.add('tales');
    show();
    const t = setInterval(() => { if (!layer.isConnected) return clearInterval(t); i = (i + 1) % beats.length; show(); }, 2600);
  };
})();
