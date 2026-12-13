// Weekly league group: a football-style table of 20, simulated opponents, promotion and relegation.
(function () {
  'use strict';
  const { h, btn, pick, shuffle } = Lab.ui;
  const A = window.Arena;
  // The races played in the current league: a rival's favourite game is one of these.
  const raceIds = () => A.games.filter((g) => g.kind === 'race' && A.opensAt(g) <= A.state.league).map((g) => g.id);

  const WORLD = [['Kenji', 'Japonya'], ['Lucía', 'Arjantin'], ['Amara', 'Nijerya'], ['Jonas', 'Almanya'], ['Priya', 'Hindistan'], ['Mateus', 'Brezilya'],
    ['Linh', 'Vietnam'], ['Sofia', 'İtalya'], ['Noah', 'Kanada'], ['Yasmin', 'Mısır'], ['Elif', 'Türkiye'], ['Oskar', 'İsveç'], ['Mei', 'Çin'],
    ['Diego', 'Meksika'], ['Fatima', 'Fas'], ['Liam', 'İrlanda'], ['Anya', 'Polonya'], ['Tariq', 'Ürdün'], ['Hana', 'Güney Kore'], ['Pablo', 'İspanya'],
    ['Zara', 'Pakistan'], ['Emeka', 'Gana'], ['Ines', 'Portekiz'], ['Arjun', 'Nepal'], ['Chloé', 'Fransa'], ['Mert', 'Türkiye'], ['Dewi', 'Endonezya'],
    ['Luka', 'Hırvatistan'], ['Nia', 'Kenya'], ['Tomás', 'Şili']];
  const L = (A.league = { WORLD });

  // One rating scale for everybody. A league's group sits around its own centre: power 0.32..0.68 spreads it about 300 points
  // either way, which is a factor of two in speed from its slowest member to its fastest (Bronze: twice par up to par).
  // A group that wide has an even match for a slow newcomer and for a quick one; a narrow one crushed the first and bored the second.
  L.centre = (league) => 1000 + 120 * league;
  const ratingOf = (power) => L.centre(A.state.league) + Math.round((power - 0.5) * 1650);
  const dailyRate = () => 2 + Math.random() * 3; // league matches a day: some play little, some play all five
  // Everyone the player can meet, in a fixed order: a person's bust is chosen by their place in it.
  L.names = WORLD.map(([name]) => name);
  L.makeGroup = () => shuffle(WORLD).slice(0, 19)
    .map(([name, country]) => {
      const power = 0.32 + Math.random() * 0.36;
      return { name, country, o: 0, g: 0, m: 0, p: 0, power, mmr: ratingOf(power), rate: dailyRate(), best: pick(raceIds()) };
    })
    .concat([{ name: 'Sen', me: true, o: 0, g: 0, m: 0, p: 0 }]);
  const gap = (r) => Math.abs(r.mmr - A.state.mmr);
  // Nobody stays in a group whose fastest member is slower than they are. Placement can find such a player on the first day:
  // their seat moves up until the group can answer them, to Gold at most, so the last two leagues are still climbed.
  const fastest = (league) => L.centre(league) + Math.round(0.18 * 1650);
  L.fit = (mmr) => { let lg = A.state.league; while (lg < 2 && mmr > fastest(lg)) lg++; return lg; };
  // Takes the seat that placement gave. The player's own results of the week come along; the new group has played the same days.
  L.reseat = () => {
    const S = A.state, seat = S.seat;
    S.seat = null;
    if (seat == null || seat <= S.league) return false;
    const me = L.me();
    S.league = seat;
    S.peak = Math.max(S.peak, seat);
    S.group = L.makeGroup();
    Object.assign(L.me(), { o: me.o, g: me.g, m: me.m, p: me.p });
    L.catchUp(S.day - 1);
    S.rival = L.pickRival();
    A.career.note(`Yerleştirme: ${A.LEAGUES[seat]} Ligi'ne alındın.`);
    return true;
  };
  // The weekly rival: the group member whose rating is closest to the player's.
  L.pickRival = () => A.state.group.filter((r) => !r.me).sort((a, b) => gap(a) - gap(b))[0].name;
  L.ensure = () => {
    const S = A.state;
    if (!S.group) S.group = L.makeGroup();
    // Saves made before ratings were absolute and before bots kept a calendar
    S.group.forEach((r) => { if (!r.me) { if (r.mmr == null) r.mmr = ratingOf(r.power); if (r.rate == null) r.rate = dailyRate(); } });
    if (!L.row(S.rival)) S.rival = L.pickRival(); // also fills saves made before rivals existed
    S.peak = Math.max(S.peak, S.league);
    A.save();
  };
  L.me = () => A.state.group.find((r) => r.me);
  L.row = (name) => A.state.group.find((r) => !r.me && r.name === name);
  // A table row as a match opponent. Its rating is its own: it does not move with the player's.
  L.asOpp = (r) => ({ name: r.name, country: r.country, mmr: r.mmr, best: r.best || (r.best = pick(raceIds())) });
  // Who a new match is against: one of the five group members rated closest to the player, and not the same one twice in a row.
  // The very first match is against the weakest of the group.
  L.findOpp = (first) => {
    const S = A.state, others = S.group.filter((r) => !r.me);
    if (first) return L.asOpp(others.slice().sort((a, b) => a.mmr - b.mmr)[0]);
    const r = pick(nearest().filter((x) => x.name !== S.lastOpp));
    S.lastOpp = r.name;
    return L.asOpp(r);
  };
  const nearest = () => A.state.group.filter((r) => !r.me).sort((a, b) => gap(a) - gap(b)).slice(0, 5);
  // Somebody to duel: rated close to the player, and it does not change who the next league match is against.
  L.nearOpp = () => L.asOpp(pick(nearest()));
  // What the next league up opens, as a sentence; nothing once every game is open.
  L.nextOpens = () => {
    const S = A.state;
    for (let lg = S.peak + 1; lg < A.LEAGUES.length; lg++) {
      const list = A.games.filter((g) => A.opensAt(g) === lg && !S.learned[g.id]);
      if (list.length) return { lg, list };
    }
    return null;
  };
  const order = (a, b) => b.p - a.p || b.g - a.g || (a.me ? -1 : b.me ? 1 : a.name.localeCompare(b.name, 'tr'));
  L.table = () => A.state.group.slice().sort(order);
  // The place a win right now would give, as the table stands: what a match is played for.
  L.ifWin = () => A.state.group.map((r) => (r.me ? Object.assign({}, r, { p: r.p + 3, g: r.g + 1 }) : r)).sort(order).findIndex((r) => r.me) + 1;
  L.pos = () => L.table().findIndex((r) => r.me) + 1;

  function botMatch(b) {
    b.o++;
    if (Math.random() < b.power) { b.g++; b.p += 3; }
    else { b.m++; if (Math.random() < 0.45) b.p += 1; }
  }
  // Bots keep their own calendar: each plays its own number of matches a day whether the player plays or not,
  // so a week of not playing costs places. days: how much of the calendar has passed, counted from the week's start.
  // Left out, it is the days already over plus the share of today that the player's own matches have used up.
  L.catchUp = (days) => {
    const S = A.state;
    if (days == null) days = S.day - 1 + Math.min(1, S.today / A.DAILY);
    S.group.forEach((b) => { if (!b.me) while (b.o < Math.round(b.rate * days)) botMatch(b); });
  };

  // A league match result. mine and theirs are rounds won; the opponent's row gets the other side of the same result.
  L.record = (won, mine, theirs, oppName) => {
    const me = L.me(), pts = won ? 3 : mine === 1 ? 1 : 0;
    me.o++;
    if (won) me.g++; else me.m++;
    me.p += pts;
    const opp = L.row(oppName);
    if (opp) {
      opp.o++;
      if (won) { opp.m++; if (theirs === 1) opp.p += 1; } else { opp.g++; opp.p += 3; }
    }
    A.state.today++;
    L.catchUp();
    return { pts };
  };
  L.nextDay = () => {
    const S = A.state;
    L.catchUp(S.day); // everybody finishes the day that is ending
    S.today = 0;
    S.extra = 0;
    S.bonus = 0;
    S.day++;
    if (S.day > 7) return L.endWeek();
    L.reseat();
    A.village.dayTurn(); // a day away: the groves stand full
    A.visit.overnight(); // while the day turned, a few of the group came by the player's palace
    A.save();
    return null;
  };
  // The week's prize in coins, by the place it ends in: more in higher leagues, a bonus for going up, nothing for a week not played.
  const PRIZE = [100, 70, 50, 30, 30, 15, 15, 15, 15, 15];
  L.prize = (pos, league, move, played) => {
    if (!played) return 0;
    const base = PRIZE[pos - 1] || 5;
    return Math.round((base * (1 + 0.25 * league)) / 5) * 5 + (move > 0 ? 25 : 0);
  };
  L.endWeek = () => {
    const early = Math.max(0, 8 - A.state.day); // days cut short by the prototype's own button; none when the week ran out
    L.catchUp(7); // the group plays out the week, even when the player ends it early
    A.village.dayTurn(); // the groves stand full when a new week opens
    const S = A.state, me = L.me(), pos = L.pos(), old = S.league;
    let move = 0;
    if (me.o > 0 && pos <= 5 && old < 4) move = 1;
    else if (pos >= 16 && old > 0) move = -1;
    if (S.seat != null) { move = Math.max(move, S.seat - old); S.seat = null; } // a seat from placement that the week's end overtook
    const tbl = L.table(), rival = L.row(S.rival);
    const res = {
      pos, pts: me.p, played: me.o, won: me.g, old, now: old + move, move, early, top: tbl.slice(0, 3).map((r) => r.name),
      cup: me.o > 0 && pos <= 5,
      rival: rival && me.o > 0 ? { name: rival.name, ahead: tbl.indexOf(rival) + 1 > pos } : null,
    };
    res.prize = L.prize(pos, old, move, me.o);
    S.jeton = (S.jeton || 0) + res.prize;
    const snap = A.career.snap();
    S.league += move;
    A.career.afterWeek(res); // before the week number moves on, so the logbook dates the week that ended
    res.gained = A.career.gained(snap);
    S.week++;
    S.day = 1;
    S.today = 0;
    S.extra = 0;
    S.bonus = 0;
    A.visit.weekEnd();
    S.group = L.makeGroup();
    S.rival = L.pickRival();
    A.save();
    return res;
  };

  // Rows [from, to) of the table as a leaderboard: place, bust, name, wins-losses and points, with the promotion and
  // relegation lines drawn where they fall.
  // link: a row opens that member's palace (the player's own row opens theirs); its value is the tab the visit goes back to.
  L.tableEl = (from, to, link) => {
    const S = A.state, whole = to - from > 10;
    const up = S.league < 4, down = S.league > 0;
    const cut = (cls, text) => h('li', { class: 'cut ' + cls }, h('span', null, text));
    return h('ol', { class: 'lb' },
      L.table().map((r, i) => (i < from || i >= to ? null : [
        whole && down && i === 15 ? cut('down', 'Düşme hattı') : null,
        h('li', { class: (r.me ? 'me ' : '') + (link ? 'go ' : '') + (i < 5 && up ? 'up' : i >= 15 && down ? 'down' : ''), 'aria-label': `${i + 1}. ${r.name}, ${r.p} puan` + (link ? ': sarayına gir' : ''),
          role: link ? 'button' : null, tabindex: link ? '0' : null, onclick: link ? () => (r.me ? A.go('palace') : A.visit.open(r.name, link)) : null,
          onkeydown: link ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } : null },
          h('b', { class: 'rk' + (i < 3 ? ' m' + (i + 1) : '') }, i + 1),
          A.crest(r.name, 34, r.me),
          h('div', { class: 'nm' }, h('strong', null, r.name, r.name === S.rival ? h('em', null, 'rakibin') : null), r.me ? null : h('small', null, r.country)),
          h('span', { class: 'n' }, r.o ? `${r.g}-${r.m}` : ''),
          h('b', { class: 'pts' }, r.p)),
        whole && up && i === 4 ? cut('up', 'Yükselme hattı') : null,
      ])));
  };

  A.screens.league = () => {
    const S = A.state, el = A.stage('league');
    // How a week works, drawn: the group as one bar with the player standing on it, what a match is worth, and the prize steps.
    const rules = () => {
      const up = S.league < 4, down = S.league > 0, pos = L.pos(), size = L.table().length, placed = L.me().o > 0;
      const coins = (p) => String(L.prize(p, S.league, 0, 1));
      A.dialog(A.icon('trophy', 50), 'Hafta nasıl işler',
        h('div', { class: 'wk', role: 'img', 'aria-label': `${size} kişilik grup.` + (up ? ' İlk 5 yükselir.' : '') + (down ? ' Son 5 düşer.' : '') + (placed ? ` Sen ${pos}. sıradasın.` : '') },
          placed ? h('span', { class: 'wk-me', style: { '--x': (100 * (pos - 0.5)) / size + '%' } }, A.crest('Sen', 30, true)) : null,
          h('div', { class: 'wk-bar' },
            h('span', { class: up ? 'up' : '' }, up ? h('i', null, '▲') : null, h('b', null, 'İlk 5')),
            h('span', null, h('b', null, `${size} kişi`)),
            h('span', { class: down ? 'down' : '' }, down ? h('i', null, '▼') : null, h('b', null, 'Son 5'))),
          h('div', { class: 'wk-ends' },
            h('span', null, up ? [A.badge(S.league + 1, 30), A.LEAGUES[S.league + 1] + ' Ligi'] : null),
            h('span', null, down ? [A.LEAGUES[S.league - 1] + ' Ligi', A.badge(S.league - 1, 30)] : null))),
        h('div', { class: 'wk-pts' },
          h('div', null, A.icon('cup', 34), h('b', null, '+3'), h('span', null, 'galibiyet')),
          h('div', null, A.icon('duel', 34), h('b', null, '+1'), h('span', null, '1-2 yenilgi')),
          h('div', null, h('u', { class: 'wk-pips' }, Array.from({ length: A.DAILY }, () => h('i'))), h('b', null, A.DAILY), h('span', null, 'lig maçı, her gün'))),
        h('div', { class: 'row spread' }, h('h3', null, 'Hafta sonu ödülü'), up ? h('span', { class: 'chip on' }, 'Yükselirsen +25') : null),
        h('div', { class: 'wk-podium' }, [[2, '2.'], [1, '1.'], [3, '3.']].map(([p, label]) =>
          h('div', { class: 'p' + p }, h('span', null, label), A.icon('coin', p === 1 ? 32 : 26), h('b', null, coins(p))))),
        h('div', { class: 'wk-rest' }, [[4, '4-5.'], [6, '6-10.'], [11, '11-20.']].map(([p, label]) =>
          h('span', { class: 'chip' }, h('b', null, label), A.icon('coin', 16), coins(p)))));
    };
    const tbl = L.table(), left = 7 - S.day, nx = L.nextOpens(), me0 = L.me(), myPos = L.pos();
    // The first three stand in the block; a touch opens that palace, as a row of the table does.
    const top = Math.max(1, tbl[0].p);
    const pod = (i) => {
      const r = tbl[i];
      return h('button', { class: 'p' + (i + 1) + (r.me ? ' me' : ''), type: 'button', 'aria-label': `${i + 1}. ${r.name}, ${r.p} puan: sarayına gir`, onclick: () => (r.me ? A.go('palace') : A.visit.open(r.name, 'league')) },
        h('i', null, A.crest(r.name, i ? 62 : 78, r.me), h('u', null, i + 1)), h('span', null, r.name),
        // The points as a column: the higher the score, the taller; first stands tallest even on a tie.
        h('em', { class: 'bar', style: { '--h': Math.round(48 + 30 * (top ? r.p / top : 1) - i * 4) + 'px' } }, h('b', null, r.p)));
    };
    A.put(el,
      A.block('lg',
        h('header', { class: 'top' }, h('span', { class: 'chip' }, `${S.week}. hafta`), h('h1', null, A.LEAGUES[S.league] + ' Ligi'), btn('Kulüp', () => A.go('club'), 'small')),
        h('div', { class: 'ladder', role: 'img', 'aria-label': 'Ligler: ' + A.LEAGUES.join(', ') + '. Şu an ' + A.LEAGUES[S.league] + '.' },
          A.LEAGUES.map((n, i) => h('span', { class: i === S.league ? 'on' : i > S.peak ? 'far' : '' }, A.badge(i, i === S.league ? 58 : 42), h('small', null, n)))),
        h('div', { class: 'top3' }, pod(1), pod(0), pod(2)),
        A.seam('clock', left > 0 ? `Haftanın bitmesine ${left} gün` : 'Haftanın son günü', rules)),
      // What the week would pay if it ended now: the chest, and the coins for this place.
      h('button', { class: 'prizerow', type: 'button', onclick: rules },
        A.icon('chest', 46),
        h('div', null, h('small', null, 'Hafta sonu ödülü'), h('strong', null, me0.o ? `${myPos}. sırayla bitirirsen` : 'Bir maç oyna, ödüle gir')),
        h('em', null, A.icon('coin', 20), String(L.prize(myPos, S.league, myPos <= 5 && S.league < 4 ? 1 : 0, me0.o || 1)))),
      // The table first: it is what this screen is for. What the next league opens comes after it.
      L.tableEl(3, 20, 'league'),
      // What the next league opens, as the game itself: its picture, its name, and a door to try it once.
      nx ? nx.list.map((g) => h('button', { class: 'nextgame', type: 'button', style: { '--g': A.tint(g.id) }, onclick: () => A.go('practice', { id: g.id }) },
        h('img', { src: `img/games/${g.id}.png`, alt: '', draggable: 'false' }),
        h('div', null, h('small', null, A.badge(nx.lg, 18), `${A.LEAGUE_IN[nx.lg]} açılır`), h('strong', null, g.name)),
        h('span', { class: 'chip ink' }, (A.state.tried || {})[g.id] ? 'Bak' : 'Bir kez dene'))) : null);
  };

  A.screens.weekend = (r) => {
    const el = A.stage();
    const fresh = (r.opened || []).map((id) => A.game(id)).filter((g) => !A.state.learned[g.id]);
    const title = r.move > 0 ? 'Yükseldin' : r.move < 0 ? 'Düştün' : 'Ligde kaldın';
    const stat = (v, label) => h('div', null, h('b', null, v), h('span', null, label));
    const mine = A.league.me().name;
    A.put(el,
      A.block('mid even',
        h('p', { class: 'muted' }, 'Hafta bitti'),
        A.badge(r.now, fresh.length ? 120 : 156),
        h('h1', { class: 'huge banner ' + (r.move > 0 ? 'win' : r.move < 0 ? 'loss' : 'draw') }, title),
        h('h2', null, A.LEAGUES[r.now] + ' Ligi')),
      h('div', { class: 'fill center' },
        r.played === 0 ? h('p', { class: 'rule' }, 'Bu hafta hiç lig maçı oynamadın.')
          : h('div', { class: 'stats' }, stat(r.pos + '.', 'sırada bitirdin'), stat(r.pts, 'lig puanı'), stat(`${r.won == null ? '–' : r.won}/${r.played}`, 'galibiyet')),
        r.prize ? h('div', { class: 'prizebox' }, A.icon('chest', 64), h('div', null, h('small', null, 'Haftalık ödül'), h('b', { class: 'count' }, '+0'), h('span', null, 'jeton'))) : null,
        h('div', { class: 'podium' }, h('span', null, 'Grubun ilk üçü'),
          h('ol', { class: 'plain' }, r.top.map((n, i) => h('li', null, h('small', null, `${i + 1}.`), A.crest(n, 40, n === mine), h('b', null, n))))),
        r.early && r.played ? h('p', { class: 'muted' }, `Haftayı ${r.early} gün erken bitirdin: gruptakiler kalan günlerin maçlarını oynadı, sen oynamadın.`) : null,
        A.palace.gainBox(r.gained),
        fresh.length ? h('div', { class: 'newgames' },
          h('strong', null, fresh.length > 1 ? 'Yeni oyunlar açıldı' : 'Yeni oyun açıldı'),
          h('div', null, fresh.map((g) => h('span', null, A.glyph(g.id, 40), g.name))),
          h('small', null, 'Maçlarında karşına çıkar; ilk seferinde kartında öğretilir.'))
          : h('p', { class: 'muted' }, 'Yeni hafta: sıfır puan, yeni grup, yeni rakip.')),
      // On a short phone the week's summary is longer than the screen; the way on stays in view.
      h('div', { class: 'dock' }, btn('Yeni haftaya başla', () => A.go('home'), 'primary xl')));
    if (r.move > 0) { A.fx.cue('fanfare'); A.fx.confetti(); }
    // The prize counts up from zero, a tick for each step.
    const c = el.querySelector('.prizebox .count');
    if (c) {
      let k = 0;
      const n = 12, tick = () => { k++; c.textContent = '+' + Math.round((r.prize * k) / n); A.fx.play('tap'); if (k < n) A.ctx.later(tick, 55); else A.fx.play('ok'); };
      A.ctx.later(tick, 500);
    }
  };
})();
