// Brainspar prototype: state, screen lifecycle, and the Home / Games / Club / onboarding screens.
(function () {
  'use strict';
  const { h, btn, seeded } = Lab.ui;
  const A = (window.Arena = { games: [], screens: {} });

  A.LEAGUES = ['Bronz', 'Gümüş', 'Altın', 'Elmas', 'Şampiyonlar'];
  A.LEAGUE_IN = ["Bronz'da", "Gümüş'te", "Altın'da", "Elmas'ta", "Şampiyonlar'da"];
  A.STARTERS = ['hesap', 'oda', 'kule']; // the three races of the first match
  // The league a game opens in: seven games from the start, and each league up adds one, so climbing brings something new.
  A.OPENS = { sira: 1, ritim: 2, bardak: 3, ayir: 4 };
  A.DAILY = 5; // matches per day that count for the league
  A.PLACING = 5; // first matches of a career (one day of league play), in which the rating is measured from round times

  // A game is one file that calls addGame with: id, name, rule (one sentence), hint, tip (shown after a lost round),
  // kind ('race': played in league matches | 'versus': played in duels),
  // steps, baseStep (seconds per step for a bot), make(level), mount(el, puzzle, api), demo(el, ctx).
  // Game levels: every two rounds won in a game raise it a level. At some levels the game gains a rule (g.twists: [{ at, name, text }]).
  // A game's make(level, rng, gl) gets the player's level in it unless a shared board (a challenge, the daily puzzle) fixes it.
  A.GL_EVERY = 2;
  A.GL_MAX = 12;
  A.glevel = (id) => { const st = A.state && A.state.stats && A.state.stats[id]; return Math.min(A.GL_MAX, 1 + Math.floor(((st && st.won) || 0) / A.GL_EVERY)); };
  A.glInto = (id) => { const st = A.state && A.state.stats && A.state.stats[id]; return A.glevel(id) >= A.GL_MAX ? A.GL_EVERY : ((st && st.won) || 0) % A.GL_EVERY; };
  A.twistsAt = (g, gl) => (g.twists || []).filter((t) => gl >= t.at);
  A.addGame = (g) => {
    const raw = g.make;
    g.make = (level, rng, gl) => raw(level, rng, gl == null ? A.glevel(g.id) : gl);
    A.games.push(g);
  };
  A.game = (id) => A.games.find((g) => g.id === id);
  // The time a round of this game should take in a league: what mastery is measured against and what a rival's pace is built from.
  // Each rule a game has gained slows everybody a little, the rival too, so a new rule is not a handicap.
  A.par = (g, level, gl) => g.steps * (g.stepAt ? g.stepAt(level || 0) : g.baseStep) * Math.pow(1.12, A.twistsAt(g, gl == null ? A.glevel(g.id) : gl).length);
  // The games a match can draw: every open one. A game nobody has shown the player yet is taught on its card the first time
  // it comes up, so nothing has to be learned before it is played.
  A.pool = () => A.games.filter(A.isOpen);
  A.opensAt = (g) => A.OPENS[g.id] || 0;
  // Open: the player has reached its league at least once. A game learned earlier stays open after a relegation.
  A.isOpen = (g) => A.opensAt(g) <= A.state.peak || !!A.state.learned[g.id];
  // Games opened by reaching `to` from `from` (highest leagues reached) that the player has not played yet.
  A.opened = (from, to) => A.games.filter((g) => A.opensAt(g) > from && A.opensAt(g) <= to && !A.state.learned[g.id]);

  // ---- State ----
  const KEY = 'bs-state-v1';
  const OLD_KEY = 'zl-state-v1'; // the save from before the game was called Brainspar
  A.fresh = () => ({
    v: 1, mmr: 1000, league: 0, week: 1, day: 1, today: 0, group: null, learned: {}, stats: {}, onboarded: false, w: 0, l: 0, streak: 0, name: '', sound: true, daily: null,
    // Career: head-to-head by opponent name, this week's rival, the logbook, the highest league reached, weekly cups.
    h2h: {}, rival: null, log: [], peak: 0, cups: [], sampled: 0,
    // Visits: seals taken in other palaces and the player's own that somebody holds, today's challenges, and what happened at home.
    seals: { taken: [], lost: {} }, seenSeals: false, raids: null, news: [], seat: null, seenPct: 0,
    // The courtyard: stone to spend, the plots owned, what stands on each ({ k: kind, f: floor }), the home game.
    stone: 0, yard: { plots: 2, slots: [null, null, null, null], used: null },
    // The village (js/village.js): wood in hand, each grove as the moment it was last emptied (0: it stands full),
    // the big log lying there ({ g: game, opp, n: wood, tries }), and how many turned up today.
    // and the workshop's board (js/bench.js): twenty-five cells, each empty or one piece.
    wood: 0, village: { groves: [{ at: 0 }], big: null, logs: null, lastBig: null, step: 0, seen: 0, reach: 0, reachSeen: 0, anit: {}, bench: { cells: Array(25).fill(null) } },
    // The shop: coins, league matches opened today on top of the free ones, and Plus (js/shop.js).
    jeton: 20, extra: 0, plus: false,
  });
  A.save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(A.state)); } catch (e) { /* storage unavailable: play without saving */ }
  };
  function load() {
    try {
      let raw = localStorage.getItem(KEY);
      if (raw == null && (raw = localStorage.getItem(OLD_KEY)) != null) { localStorage.setItem(KEY, raw); localStorage.removeItem(OLD_KEY); }
      // Fark became Sürü: its records, seals and rooms carry over. Games taken out are dropped by roster().
      if (raw) raw = raw.replace(/"fark"/g, '"suru"');
      const s = JSON.parse(raw);
      if (s && s.v === 1) return roster(Object.assign(A.fresh(), s)); // older saves get the newer fields
    } catch (e) { /* fall through */ }
    return A.fresh();
  }
  // A save made with an earlier set of games: forget the games that are gone, and make sure a played-in save can still find a match.
  function roster(s) {
    // Numbers that were damaged in storage are put right instead of being spent from.
    s.stone = Number.isFinite(s.stone) && s.stone > 0 ? Math.floor(s.stone) : 0;
    s.jeton = Number.isFinite(s.jeton) && s.jeton > 0 ? Math.floor(s.jeton) : 0;
    s.extra = Number.isFinite(s.extra) ? Math.max(0, Math.min(3, Math.floor(s.extra))) : 0;
    s.plus = s.plus === true;
    s.bonus = Number.isFinite(s.bonus) ? Math.max(0, Math.floor(s.bonus)) : 0;
    const y = s.yard || {}, fresh = A.fresh().yard;
    s.yard = { plots: y.plots === 3 ? 3 : 2, slots: [0, 1, 2, 3].map((i) => { const b = (y.slots || [])[i]; return b && b.k && b.k !== 'ev' && (b.f === 1 || b.f === 2) ? b : null; }), used: y.used || null };
    const known = (id) => !!A.game(id);
    s.wood = Number.isFinite(s.wood) && s.wood > 0 ? Math.floor(s.wood) : 0;
    const v = s.village || {}, groves = (Array.isArray(v.groves) ? v.groves : []).filter((g) => g && Number.isFinite(g.at)).slice(0, 6);
    const board = v.bench && Array.isArray(v.bench.cells) ? v.bench.cells : [];
    s.village = { groves: groves.length ? groves : [{ at: 0 }], big: v.big && known(v.big.g) && v.big.opp && v.big.n > 0 ? v.big : null, logs: v.logs || null, lastBig: v.lastBig || null, step: v.step | 0, seen: Number.isFinite(v.seen) ? v.seen : null,
      // Land used to be bought with stone: whoever owns a third plot or grove from then keeps the first league land it stands on.
      reach: Math.max(v.reach | 0, y.plots === 3 || groves.length > 2 || (y.slots || [])[2] ? 1 : 0), reachSeen: Number.isFinite(v.reachSeen) ? v.reachSeen : null,
      anit: v.anit && typeof v.anit === 'object' ? v.anit : {},
      bench: { cells: Array.from({ length: 25 }, (_, i) => (/^[ws][1-4]$/.test(board[i]) ? board[i] : null)) } };
    ['learned', 'stats', 'tried'].forEach((k) => s[k] && Object.keys(s[k]).forEach((id) => { if (!known(id)) delete s[k][id]; }));
    if (Array.isArray(s.lastGames)) s.lastGames = s.lastGames.filter(known);
    // A game taken out (Koşu) leaves no trace that a screen would try to draw: seals, plays, news, today's puzzle.
    const sl = s.seals || (s.seals = { taken: [], lost: {} });
    if (Array.isArray(sl.taken)) sl.taken = sl.taken.filter((x) => known(x.g));
    if (sl.lost && typeof sl.lost === 'object') Object.keys(sl.lost).forEach((id) => { if (!known(id)) delete sl.lost[id]; });
    ['plays', 'news'].forEach((k) => { if (Array.isArray(s[k])) s[k] = s[k].filter((x) => !x || !x.g || known(x.g)); });
    if (s.daily && s.daily.g && !known(s.daily.g)) s.daily = null;
    delete s.pace; // rivals used to copy the player's own pace; they no longer do
    s.peak = Math.max(s.peak || 0, s.league || 0);
    const races = A.games.filter((g) => g.kind === 'race');
    (s.group || []).forEach((r) => { if (!r.me && !known(r.best)) r.best = races[Math.floor(Math.random() * races.length)].id; });
    return s;
  }

  // ---- Screen lifecycle ----
  let cleanup = [];
  A.keyHandler = null;
  A.ctx = {
    later(fn, ms) { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); return t; },
    every(fn, ms) { const t = setInterval(fn, ms); cleanup.push(() => clearInterval(t)); return t; },
    undo(fn) { cleanup.push(fn); }, // anything else a screen must take back when it closes
    // Calls fn(dt) with the seconds since the last frame, until the screen changes. A stalled tab counts as one short frame.
    frame(fn) {
      let id = 0, last = performance.now();
      const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; fn(dt); id = requestAnimationFrame(loop); };
      id = requestAnimationFrame(loop);
      cleanup.push(() => cancelAnimationFrame(id));
    },
  };
  // The dock: two places on each side, and in the middle (null) the one thing to do.
  const TABS = [['home', 'Ana', 'navhome'], ['league', 'Lig', 'navcup'], null, ['palace', 'Saray', 'navcastle'], ['games', 'Oyunlar', 'navpad']];

  // Empties the screen and stops timers and key handling left over from the previous view.
  // Pass a tab id for a tabbed screen; leave it out for full-screen flows (the nav is hidden).
  A.stage = (tab) => {
    cleanup.forEach((f) => f());
    cleanup = [];
    A.keyHandler = null;
    document.querySelectorAll('#phone .overlay').forEach((o) => o.remove());
    const screen = document.getElementById('screen');
    screen.textContent = '';
    screen.scrollTop = 0;
    const phone = document.getElementById('phone');
    phone.classList.toggle('playing', !tab);
    // A way out of every game: the × in the corner. A.exit is set by the flow that is running (a league match forfeits).
    if (tab) A.exit = null;
    phone.querySelectorAll(':scope > .quitx').forEach((b) => b.remove());
    phone.classList.toggle('has-quit', !tab && !!A.exit);
    // Where a scoreboard is on the screen, the scoreboard is the way out (a touch on it asks); elsewhere a back button in the corner.
    if (!tab && A.exit) phone.append(h('button', { class: 'btn small back only quitx', type: 'button', 'aria-label': 'Oyundan çık', onclick: A.leave }));
    document.getElementById('nav').replaceChildren(...TABS.map((t) => {
      if (!t) {
        // The day's league matches are pips on the button itself: lit ones are still to play.
        const used = A.state ? A.state.today : 0, all = A.state ? A.allow() : A.DAILY, left = Math.max(0, all - used), pips = Math.min(all, A.DAILY + A.EXTRA), off = Math.max(0, all - pips);
        return h('button', { type: 'button', class: 'go', 'aria-label': left ? `Maç bul. Bugün ${left} lig maçın kaldı` : 'Maç bul. Bugünkü maçların bitti', onclick: () => A.startMatch() },
          A.icon('duel', 30), h('span', null, 'Maç bul'), A.state && A.state.onboarded ? h('b', { class: 'left' + (left ? '' : ' none'), 'aria-hidden': 'true' }, String(left)) : null, h('u', { 'aria-hidden': 'true' }, Array.from({ length: pips }, (_, i) => h('i', { class: i + off < used ? 'used' : '' }))));
      }
      const [id, label, icon] = t;
      const news = !A.state || !A.visit || id === tab ? false : id === 'palace' ? A.visit.unseen().length || A.yard.canBuild() || A.village.calls()
        : id === 'games' ? A.state.onboarded && !A.challenge.dailyDone() : false; // the day's puzzle waits on the Oyunlar tab
      return h('button', { type: 'button', class: (id === tab ? 'on' : '') + (news ? ' dot' : ''), 'aria-current': id === tab ? 'page' : null, onclick: () => A.go(id) },
        h('i', null, A.icon(icon, 38)), h('span', null, label));
    }));
    return screen;
  };
  // A named screen ends any game flow that was running: its × goes, and a flow that needs one sets it again.
  A.go = (name, arg) => { A.exit = null; return A.screens[name](arg); };
  // The block at the top of a screen, in the league's colour, and the pill that sits on its lower edge:
  // the one fact the screen is about. With fn the pill is a button.
  A.leave = () => {
    const x = A.exit;
    if (!x) return A.go('home');
    // Leaving is always asked once: a touch in the corner should not end a game by accident.
    const warn = (typeof x.warn === 'function' ? x.warn() : x.warn) || 'Oyun yarıda kalır, bu deneme kaydedilmez.';
    const layer = A.sheet(h('h2', null, 'Çıkmak istiyor musun?'), h('p', null, warn),
      h('div', { class: 'col' }, btn('Çık', () => { layer.remove(); x.run(); }, 'primary xl quitgo'), btn('Oyuna dön', () => layer.remove())));
  };
  A.block = (cls, ...kids) => h('section', { class: 'block' + (cls ? ' ' + cls : '') }, kids.flat(Infinity).filter((k) => k != null && k !== false));
  A.seam = (icon, text, fn) => h(fn ? 'button' : 'span', { class: 'seam', type: fn ? 'button' : null, onclick: fn || null }, icon ? A.icon(icon, 20) : null, h('span', null, text));
  // A sheet that rises over the screen, for the detail a tile has no room for. A touch outside it, or a change of screen, closes it.
  A.sheet = (...kids) => {
    const layer = h('div', { class: 'overlay sheet' },
      h('div', { role: 'dialog', 'aria-modal': 'true' },
        h('button', { class: 'round x', type: 'button', 'aria-label': 'Kapat', onclick: () => layer.remove() }, A.icon('cross', 24)),
        kids.flat(Infinity).filter((k) => k != null && k !== false)));
    layer.addEventListener('click', (e) => { if (e.target === layer) layer.remove(); });
    document.getElementById('phone').append(layer);
    return layer;
  };
  // A sheet that is a small page of its own: capped in the block's yellow with a picture and a title, like every screen.
  A.dialog = (pic, title, ...kids) => {
    const layer = A.sheet(h('header', { class: 'dcap' }, pic, h('h2', null, title)), ...kids);
    layer.classList.add('dlg');
    return layer;
  };
  // The example before a game fills the card it stands on: the largest zoom at which all of it still fits.
  // Some examples grow while they play (a caption appears), so it is looked at again and only ever made smaller.
  // A stage game's intro is its scene: the moving example fills the page from the header to the bottom edge,
  // the rule sentence goes behind the "?" button, and what stood under the example floats on the scene's foot.
  // Returns true when the page was turned into a scene.
  A.sceneIntro = (demo, g) => {
    if (!demo.querySelector(':scope > .board.dark')) return false;
    const page = demo.parentElement;
    page.querySelectorAll(':scope > p.rule').forEach((p) => p.remove());
    const top = h('div', { class: 'scenetop' }), foot = h('div', { class: 'scenefoot' });
    page.querySelectorAll(':scope > .recs, :scope > .newrule').forEach((e) => top.append(e));
    for (let n = demo.nextSibling; n; ) { const x = n.nextSibling; foot.append(n); n = x; }
    const head = page.querySelector('.ihead');
    if (head && !head.querySelector('.help')) head.append(h('button', { class: 'round help', type: 'button', 'aria-label': 'Nasıl oynanır', onclick: () => A.sheet(h('h2', null, g.name), h('p', { class: 'rule' }, g.rule), h('p', null, g.hint), g.tip ? h('p', { class: 'muted' }, g.tip) : null) }, '?'));
    page.classList.add('scenepage');
    demo.classList.add('introscene');
    demo.append(top, foot);
    // The scene keeps its picture clear of the chips on top and the buttons at its foot.
    const room = () => { if (!demo.isConnected) return; demo.style.setProperty('--top', Math.max(56, top.offsetTop + top.offsetHeight + 14) + 'px'); demo.style.setProperty('--foot', (demo.clientHeight - foot.offsetTop + 14) + 'px'); };
    requestAnimationFrame(room);
    A.ctx.every(room, 500);
    return true;
  };
  A.fitDemo = (demo) => {
    // A stage game's example is the card's whole scene and is drawn for that size: it is never zoomed.
    if (demo.querySelector(':scope > .board.dark')) return;
    let z = 1;
    const set = (v) => { z = v; [...demo.children].forEach((k) => { k.style.zoom = v; }); };
    const size = () => {
      const rs = [...demo.children].map((k) => k.getBoundingClientRect()).filter((r) => r.width);
      if (!rs.length) return null;
      return { w: Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left)), h: Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top)) };
    };
    const room = () => { const b = demo.getBoundingClientRect(); return { w: b.width - 28, h: b.height - 28 }; };
    requestAnimationFrame(() => {
      if (!demo.isConnected) return;
      set(1);
      const k = size(), r = room();
      if (k) set(Math.max(0.75, Math.min(2.4, r.w / k.w, r.h / k.h)));
    });
    A.ctx.every(() => {
      const k = demo.isConnected && size(), r = room();
      if (k && (k.w > r.w + 1 || k.h > r.h + 1)) set(Math.max(0.75, z * Math.min(r.w / k.w, r.h / k.h)));
    }, 400);
  };

  // Two sides and the figure each brings, face to face: before a contest and after it.
  // A side: { crest, name, value, unit, win } where win is true for the better figure, false for the beaten one.
  A.duo = (a, b) => {
    const side = (x) => h('div', { class: 'duo-side' + (x.win ? ' win' : x.win === false ? ' lost' : '') }, x.crest, h('span', null, x.name), h('b', null, x.value), x.unit ? h('small', null, x.unit) : null);
    return h('div', { class: 'duo' }, side(a), h('i', null, 'VS'), side(b));
  };
  // Short of a price ({ stone, wood }): how much is missing and how much of it is in hand; the touched control shakes and the
  // count of what is missing answers. Stone is named first: it is the one that has to be won.
  A.short = (price, el, stay) => {
    const Y = A.yard, k = Object.keys(price).find((x) => Y.have(x) < price[x]) || Object.keys(price)[0], cost = price[k], have = Y.have(k), part = A.bench.part(k);
    Lab.ui.toast([h('b', null, `${cost - have} ${part ? part.name.toLocaleLowerCase('tr') : k === 'stone' ? 'taş' : 'odun'} eksik`),
      h('span', { class: 'have' }, h('i', { class: 'bar', style: { '--p': Math.round((100 * have) / cost) } }), h('small', null, `${have}/${cost}`))], 'need',
    h('span', { class: 'coin' }, part ? A.bench.pic(k, 28) : A.pic(k === 'stone' ? 'ui/stone' : 'village/odun', 28)));
    A.fx.play('bad');
    // A missing piece is made in the workshop, so that is where the player is taken; stay: they are already there.
    if (part && !stay) return A.go('bench');
    [el, ...(part ? [] : document.querySelectorAll('#screen .tally.' + k))].forEach((x) => { if (!x) return; x.classList.remove('nope'); void x.offsetWidth; x.classList.add('nope'); });
  };

  // What a demo needs and a player never would: move the calendar, load a career, start over. One sheet, off the screens.
  A.demo = () => {
    const S = A.state, L = A.league;
    // Sound lives here too: one switch does not earn a place at the top of the home screen.
    const snd = h('button', { class: 'setrow', type: 'button', onclick: () => { S.sound = !S.sound; A.save(); paint(); } });
    const paint = () => { snd.replaceChildren(A.icon(S.sound ? 'sound' : 'mute', 30), h('span', null, 'Ses'), h('i', { class: 'switch', 'aria-hidden': 'true' })); snd.setAttribute('aria-pressed', String(!!S.sound)); snd.setAttribute('aria-label', S.sound ? 'Ses açık' : 'Ses kapalı'); };
    paint();
    const tool = (icon, label, fn, cls) => h('button', { class: 'dtool' + (cls ? ' ' + cls : ''), type: 'button', onclick: fn }, A.icon(icon, 30), h('span', null, label));
    A.dialog(A.crest('Sen', 50, true), 'Ayarlar',
      snd,
      // The prototype's own tools, set apart from what a player would be given.
      h('section', { class: 'demobox' },
        h('h3', null, 'Demo araçları'),
        h('div', { class: 'demogrid' },
          tool('cal', 'Günü atla', () => { const r = L.nextDay(); if (r) A.go('weekend', r); else A.go('home'); }),
          tool('trophy', 'Haftayı bitir', () => A.go('weekend', L.endWeek())),
          tool('castle', 'Örnek kariyer yükle', () => A.career.sample()),
          (S.plays || []).length ? tool('letter', 'Test kaydını kopyala', async () => { const ok = await A.challenge.copy(A.playLog()); Lab.ui.toast(ok ? 'Test kaydı kopyalandı.' : 'Kopyalanamadı.', ok ? 'good' : 'bad'); }) : null,
          tool('cross', 'Prototipi sıfırla', () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } A.boot(); }, 'red')),
        h('p', { class: 'muted' }, A.visit.PROTO)));
  };
  // Appends children to a screen, skipping empty ones and flattening lists.
  A.put = (el, ...kids) => el.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  // Three games in the order they are played: number, cover, name; with tag(id, i), the value each ended with.
  // With mark(id, i) returning 'win' or 'loss', each card says who took that game.
  A.gameTrio = (ids, tag, mark) => h('div', { class: 'gcards three' }, ids.map((id, i) =>
    h('div', { class: 'gcard' + (mark ? ' ' + mark(id, i) : ''), style: { '--g': A.tint(id) } }, h('u', null, i + 1),
      mark ? h('span', { class: 'res' }, A.icon(mark(id, i) === 'win' ? 'check' : 'cross', 20)) : null, h('img', { src: `img/games/${id}.png`, alt: '', draggable: 'false' }),
      h('div', null, h('strong', null, A.game(id).name),
        tag ? h('span', { class: 'tag' }, tag(id, i)) : A.state.learned[id] ? null : h('span', { class: 'tag new' }, 'Yeni')))));
  // ---- Test log: every league round, so a play-test leaves numbers behind and not just impressions ----
  A.logPlay = (row) => {
    const S = A.state, log = S.plays || (S.plays = []);
    log.push(Object.assign({ w: S.week, d: S.day, par: Math.round(A.par(A.game(row.g), row.lv) * 10) / 10 }, row, { t: row.t == null ? null : Math.round(row.t * 10) / 10, opp: row.opp == null ? null : Math.round(row.opp * 10) / 10 }));
    if (log.length > 300) log.splice(0, log.length - 300);
  };
  // The log as text to paste somewhere: a summary by game, then one line per round.
  A.playLog = () => {
    const S = A.state, log = S.plays || [];
    const by = {};
    log.forEach((p) => { const b = by[p.g] || (by[p.g] = { n: 0, w: 0, t: 0, k: 0, par: 0 }); b.n++; if (p.res === 'win') b.w++; if (p.t != null) { b.t += p.t; b.par += p.par; b.k++; } });
    const wins = log.filter((p) => p.res === 'win').length;
    return [
      `Brainspar test kaydı: ${log.length} raunt, ${wins} galibiyet (%${log.length ? Math.round((wins / log.length) * 100) : 0}). Reyting ${S.mmr}, ${A.LEAGUES[S.league]} Ligi, ${S.w} maç galibiyeti, ${S.l} maç yenilgisi.`,
      'Oyun: raunt, galibiyet, bitirilen rauntlarda ortalama süre / beklenen süre',
      ...Object.keys(by).map((id) => `${A.game(id).name}: ${by[id].n}, ${by[id].w}, ${by[id].k ? A.sec(by[id].t / by[id].k) + ' / ' + A.sec(by[id].par / by[id].k) + ' sn' : 'bitirilen yok'}`),
      'Rauntlar: hafta.gün oyun lig sonuç süre beklenen rakipSüre adım reytingim rakipReyting',
      ...log.map((p) => [`${p.w}.${p.d}`, p.g, p.lv, p.res, p.t == null ? '-' : p.t, p.par, p.opp == null ? '-' : p.opp, `${p.mine}:${p.theirs}`, p.me, p.r].join(' ')),
    ].join('\n');
  };
  // One decimal, Turkish style: 12,4
  A.sec = (n) => n.toFixed(1).replace('.', ',');
  // What every game receives. Callers override step/done/end; miss() is the shared wrong-answer cue.
  // rival() is how far the opponent is through the round, 0 to 1, or null when there is nobody to race.
  A.api = (over) => Object.assign({ ctx: A.ctx, keys: (fn) => { A.keyHandler = fn; }, step() {}, done() {}, miss() { A.fx.cue('bad'); }, rival: () => null }, over);
  const freshRng = () => seeded((Math.random() * 4294967296) >>> 0);
  A.dirKeys = (fn) => {
    A.keyHandler = (e) => {
      const d = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' }[e.key];
      if (d) { e.preventDefault(); fn(d); }
    };
  };

  // ---- Home has one job: your palace, where you stand this week, and the next match. The village lives on the Saray tab,
  // the daily puzzle and the challenge on the Oyunlar tab, the neighbours on the Lig tab; a dot on a tab calls when one of them has something. ----
  A.screens.home = () => {
    const S = A.state, L = A.league, el = A.stage('home');
    const tbl = L.table(), pos = L.pos(), me = tbl[pos - 1];
    const zone = me.o === 0 ? '' : pos <= 5 && S.league < 4 ? 'up' : pos >= 16 && S.league > 0 ? 'down' : '';
    let gap;
    if (me.o === 0) gap = 'Henüz lig maçın yok';
    else if (zone === 'down') gap = `Düşme hattı: ${Math.max(1, tbl[14].p - me.p)} puan lazım`;
    else if (zone === 'up' || pos <= 5) gap = S.league < 4 ? 'Yükselme hattındasın' : 'İlk beşte kal';
    else gap = tbl[4].p === me.p ? 'Hatla aynı puandasın' : `Yükselme hattına ${tbl[4].p - me.p} puan`;

    const fresh = !S.onboarded; // has not played a match yet: no rival story
    const rv = L.row(S.rival), rec = A.career.versus(S.rival);
    // The palace alone: what stands around it is the village's, a tab away.
    const scene = h('div', { class: 'scene', role: 'img' });
    A.palace.paint(scene, A.career.percent(), null);
    scene.addEventListener('click', () => A.go('palace'));
    // The rival: both scores as one bar, yours from the left.
    const share = me.p + rv.p ? Math.min(92, Math.max(8, Math.round((100 * me.p) / (me.p + rv.p)))) : 50;
    A.put(el,
      A.block('hub',
        h('header', { class: 'hud' },
          h('div', { class: 'plate' }, A.crest('Sen', 42, true), h('div', null, h('strong', null, S.name || 'Sen'), h('span', null, `${S.mmr} reyting`))),
          h('button', { class: 'tally coin', type: 'button', 'aria-label': `Jeton: ${S.jeton}. Mağazayı aç`, onclick: () => A.go('shop') }, A.icon('coin', 20), h('b', null, String(S.jeton)), h('i', { class: 'plusdot', 'aria-hidden': 'true' }, '+')),
          h('button', { class: 'round more', type: 'button', 'aria-label': 'Ayarlar', onclick: A.demo }, A.icon('more', 22))),
        h('div', { class: 'hubrow' },
          // The winning streak stands beside the date: the top row is for what is spent.
          h('p', { class: 'when' }, `${S.week}. hafta, ${S.day}. gün`, S.streak ? h('span', { role: 'img', 'aria-label': `${S.streak} maçlık galibiyet serisi` }, A.icon('flame', 16), h('b', null, S.streak)) : null),
          scene),
        A.seam('castle', fresh ? 'Her galibiyet sarayına bir parça ekler' : `Sarayın %${A.career.percent()} kuruldu`, () => A.go('palace'))),
      h('button', { class: 'stand ' + zone, type: 'button', 'aria-label': `${A.LEAGUES[S.league]} Ligi: tabloyu aç`, onclick: () => A.go('league') },
        h('b', { class: 'rank' }, me.o ? pos + '.' : '–'),
        h('div', null, h('strong', null, A.LEAGUES[S.league] + ' Ligi'), h('span', { class: 'zone' }, zone ? A.icon(zone, 16) : null, gap)),
        A.badge(S.league, 56)),
      // Before a first match there is no rival story yet: the first match takes its place.
      fresh ? h('div', { class: 'rival firstup' },
        h('div', { class: 'fan' }, A.STARTERS.map((id) => A.glyph(id, 40))),
        h('div', null, h('small', null, 'İlk maçın'), h('strong', null, 'Kolay bir rakip'), h('span', null, 'Oyunları maçta öğrenirsin')),
        btn('Oyna', () => A.startMatch(), 'small primary')) :
      h('div', { class: 'rival' },
        h('button', { class: 'who', type: 'button', 'aria-label': `Rakibin ${rv.name}: sarayına gir`, onclick: () => A.visit.open(rv.name, 'home') }, A.crest(rv.name, 58)),
        h('div', null,
          h('small', null, 'Rakibin'),
          h('strong', null, rv.name, rec.w + rec.l ? h('em', { role: 'img', 'aria-label': `Aranızda ${rec.w}-${rec.l}` }, A.icon('swords', 14), `${rec.w}-${rec.l}`) : null),
          h('div', { class: 'tug', role: 'img', 'aria-label': `Sen ${me.p} puan, ${rv.name} ${rv.p} puan` }, h('b', null, me.p), h('i', { style: { '--p': share + '%' } }), h('b', null, rv.p))),
        btn('Maç yap', () => A.startMatch({ opp: L.asOpp(rv) }), 'small primary')),
      // A newcomer sees the road: five leagues and the game each one opens.
      fresh ? h('button', { class: 'road', type: 'button', 'aria-label': 'Ligler ve açtıkları oyunlar: lig sayfasını aç', onclick: () => A.go('league') },
        h('small', null, 'Her lig yeni bir oyun açar'),
        h('div', null, A.LEAGUES.map((n, i) => {
          const g = A.games.find((x) => A.opensAt(x) === i && i > 0);
          return h('span', { class: i ? 'far' : 'on' }, A.badge(i, i ? 30 : 36), g ? h('img', { src: `img/games/${g.id}.png`, alt: '', draggable: 'false' }) : h('b', null, A.games.filter((x) => !A.opensAt(x)).length + ' oyun'));
        }))) : null);
    // Once, the morning after the first night (that is when visitors start coming): how a seal is taken, in three moving pictures.
    if (!fresh && !S.seenSeals && (S.week > 1 || S.day > 1)) A.ctx.later(() => { if (!document.querySelector('#phone .overlay')) A.visit.explain(); }, 700); // never over a sheet the player has just opened
  };

  // ---- Games: the collection. The game you are best at leads; the rest are cards on their own colour. ----
  A.screens.games = () => {
    const S = A.state, C = A.career, el = A.stage('games');
    const won = (g) => (S.stats[g.id] ? S.stats[g.id].won : 0);
    const stars = A.games.reduce((n, g) => n + C.tier(g.id), 0);
    const daily = A.challenge.dailyDone();
    const best = A.games.filter((g) => S.learned[g.id]).sort((a, b) => C.tier(b.id) - C.tier(a.id) || won(b) - won(a))[0];
    const card = (g, big) => {
      const on = !!S.learned[g.id], open = A.isOpen(g), tier = C.tier(g.id);
      return h('button', { class: 'gcard' + (big ? ' big' : '') + (on ? '' : open ? ' fresh' : ' locked'), type: 'button', style: { '--g': A.tint(g.id) }, onclick: () => A.go('practice', { id: g.id }) },
        g.kind === 'versus' ? h('em', null, 'Düello') : null,
        on ? h('b', { class: 'lvtag' }, `Sv. ${A.glevel(g.id)}`) : null,
        h('img', { src: `img/games/${g.id}.png`, alt: '', draggable: 'false' }),
        h('div', null,
          big ? h('small', null, 'En iyi oyunun') : null,
          h('strong', null, g.name),
          on ? A.pips(tier, 4) : open ? h('span', { class: 'tag new' }, 'Yeni') : h('span', { class: 'tag' }, A.badge(A.opensAt(g), 20), A.LEAGUE_IN[A.opensAt(g)]),
          on ? h('span', { class: 'rank' }, C.TIERS[tier - 1]) : null));
    };
    A.put(el,
      A.block('turn',
        h('header', { class: 'top' }, h('h1', null, 'Oyunlar'), h('span', { class: 'chip' }, `${A.games.filter(A.isOpen).length}/${A.games.length} açık`)),
        A.seam('star', `${stars}/${A.games.length * 4} yıldız`)),
      // Two things to play outside the league: the day's puzzle (a dot until it is done) and a challenge to send.
      S.onboarded ? h('div', { class: 'gquick' },
        h('button', { class: 'gq' + (daily ? ' done' : ' dot'), type: 'button', onclick: () => A.go('daily') }, A.icon('cal', 44), h('span', null, h('strong', null, 'Günün bulmacası'), daily ? h('small', null, `Yenisi ${A.challenge.clock(A.challenge.untilNew(), true)}`) : null)),
        h('button', { class: 'gq', type: 'button', onclick: () => A.challenge.create() }, A.icon('letter', 44), h('span', null, h('strong', null, 'Arkadaşına meydan oku')))) : null,
      best ? card(best, true) : null,
      h('div', { class: 'gcards' }, A.games.filter((g) => g !== best).map((g) => card(g))));
  };

  // ---- Club (illustrative) ----
  A.screens.club = () => {
    const el = A.stage('league');
    const me = A.league.me();
    const mates = [['Ayşe', 13], ['Mehmet', 10], ['Zeynep', 9], ['Can', 7], ['Burak', 4], ['Selin', 3]]
      .map(([name, p]) => ({ name, p })).concat([{ name: 'Sen', p: me.p, me: true }]).sort((a, b) => b.p - a.p);
    const pod = (i) => {
      const r = mates[i];
      return h('div', { class: 'p' + (i + 1) + (r.me ? ' me' : '') }, h('i', null, A.crest(r.name, i ? 62 : 78, r.me), h('u', null, i + 1)), h('span', null, r.name), h('b', null, r.p));
    };
    const mine = mates.findIndex((r) => r.me) + 1;
    A.put(el,
      A.block('lg',
        h('header', { class: 'top' }, btn('Lig', () => A.go('league'), 'small back'), h('h1', null, 'Kulüp'), h('span', { class: 'chip' }, 'Örnek')),
        h('div', { class: 'top3' }, pod(1), pod(0), pod(2)),
        A.seam('cup', `${mates.reduce((n, r) => n + r.p, 0)} kulüp puanı, sen ${mine}. sıradasın`)),
      h('ol', { class: 'lb club' }, mates.slice(3).map((r, i) =>
        h('li', { class: r.me ? 'me' : '' }, h('b', { class: 'rk' }, i + 4), A.crest(r.name, 34, r.me), h('div', { class: 'nm' }, h('strong', null, r.name)), h('b', { class: 'pts' }, r.p)))),
      h('p', { class: 'muted center-text' }, 'Örnek ekran: kulüp kurma ve davet yok.'));
  };

  // ---- A game's own page: what it is, how you stand in it, and a practice with no clock. Playing it is never required. ----
  A.screens.practice = (arg) => {
    const S = A.state, g = A.game(arg.id);
    const after = () => A.go('games');
    const el = A.stage();
    const on = !!S.learned[g.id], open = A.isOpen(g), st = S.stats[g.id], tier = A.career.tier(g.id);
    const duel = open && g.kind === 'versus', tried = !open && !!(S.tried || {})[g.id];
    const demo = h('div', { class: 'demo big' });
    const stat = (v, label) => h('div', null, h('b', null, v), h('span', null, label));
    // One line at the top: back, the game's picture and name, where you stand in it, and "?" for how it is played.
    // Nothing is explained on the page itself: the example below is the game, and the words are behind a touch.
    const how = () => A.sheet(h('h2', null, g.name), h('p', { class: 'rule' }, g.rule), h('p', null, g.hint), g.tip ? h('p', { class: 'muted' }, g.tip) : null);
    const standing = on ? A.career.next(g.id) : open ? 'İlk kez oynayınca Çırak olursun.' : `${A.LEAGUES[A.opensAt(g)]} Ligi'ne çıkınca açılır.`;
    A.put(el,
      A.block('bare',
        h('div', { class: 'ihead slim' },
          h('button', { class: 'btn small back only', type: 'button', 'aria-label': 'Oyunlar', onclick: () => A.go('games') }),
          A.glyph(g.id, 44),
          h('h1', null, g.name),
          h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', onclick: () => Lab.ui.toast(standing) }, on ? A.career.TIERS[tier - 1] : open ? 'Yeni' : 'Kilitli'),
          h('button', { class: 'round help', type: 'button', 'aria-label': 'Nasıl oynanır', onclick: how }, '?'))),
      demo,
      st && st.played ? h('div', { class: 'stats line' }, stat(st.played, 'raunt'), stat(st.won, 'galibiyet'), st.best != null ? stat(A.sec(st.best), 'sn rekor') : null) : null,
      !open ? h('p', { class: 'opens' }, A.icon('lock', 20), h('span', null, `${A.LEAGUES[A.opensAt(g)]} Ligi'nde açılır`)) : null,
      // A locked game can be tried once, so what the next league brings is something already wanted, not a name.
      !open && !tried ? btn('Bir kez dene', () => { (A.state.tried = A.state.tried || {})[g.id] = true; A.save(); taste = true; run(); }, 'primary xl') : null,
      duel ? btn('Düello oyna', () => A.career.duel(g.id), 'primary xl') : null,
      open ? btn('Alıştırma yap', run, duel ? '' : 'primary xl') : null,
      st && st.best != null ? btn('Rekoruna karşı yarış', () => A.career.ghost(g.id)) : null);
    demo.setAttribute('aria-label', g.rule);
    g.demo(demo, A.ctx);
    if (!A.sceneIntro(demo, g)) A.fitDemo(demo);
    let taste = false;

    function run() {
      const s = A.stage();
      const area = h('div', { class: 'game', style: { '--g': A.tint(g.id) } });
      // No sentence under the table while playing: the hint is behind the "?" on the game's page.
      A.put(s, A.block('bare', h('div', { class: 'row spread' }, h('h2', null, g.name), btn('Bırak', after, 'small'))), area);
      if (g.practice) g.practice(area, A.api({ done }));
      else if (g.kind === 'versus') {
        // A head-to-head game is learned by playing one game against an easy opponent; the result does not matter.
        g.mount(area, g.make(0, freshRng()), A.api({
          opp: { name: 'Alıştırma rakibi', mmr: 800 },
          end(win, line) { area.append(h('p', { class: 'cap ' + (win ? 'good-text' : 'bad-text') }, line), btn('Alıştırmayı bitir', done, 'primary')); },
        }));
      } else g.mount(area, g.practicePuzzle ? g.practicePuzzle() : g.make(0, freshRng()), A.api({ done }));
      // A stage game plays to the bottom edge: no sentence under it.
    }
    // The end of a practice run wears what every result wears: the cap, the ribbon, and plates for what comes of it.
    function done() {
      const C = A.career, tile = (pic, big, small) => h('div', null, pic, h('b', null, big), h('span', null, small));
      if (!taste) { A.state.learned[g.id] = true; A.save(); }
      const s = A.stage();
      A.put(s,
        h('div', { class: 'verdict win learnt' },
          A.glyph(g.id, 104),
          h('h1', { class: 'huge banner win' }, taste ? 'Nasıldı?' : 'Öğrendin'),
          h('p', { class: 'rule' }, g.name)),
        h('div', { class: 'fill center' },
          h('div', { class: 'stats take' },
            taste ? tile(A.badge(A.opensAt(g), 40), `${A.LEAGUES[A.opensAt(g)]} Ligi`, 'çıkınca maçlarına girer')
              : g.kind === 'race' ? tile(A.icon('duel', 40), 'Lig maçı', 'artık karşına çıkar') : tile(A.icon('duel', 40), 'Düello', 'artık burada oynanır'),
            taste ? null : tile(A.pips(C.tier(g.id), 4), C.TIERS[Math.max(1, C.tier(g.id)) - 1], 'oda kademesi'))),
        btn('Oyunlara dön', after, 'primary xl'),
        taste ? null : btn('Bir daha dene', run));
      A.fx.cue('win');
    }
  };

  document.addEventListener('keydown', (e) => {
    if (A.keyHandler && !(e.target.matches && e.target.matches('input, textarea, select'))) A.keyHandler(e);
  });

  A.boot = () => {
    A.state = load();
    A.league.ensure();
    if (A.state.seenPct == null) A.state.seenPct = A.career.percent();
    const ch = A.challenge.fromHash();
    if (ch) A.challenge.open(ch); else A.go('home'); // a newcomer lands on the home screen too; nothing has to be learned first
  };
  // A challenge link pasted into an already open tab.
  window.addEventListener('hashchange', () => { const ch = A.challenge.fromHash(); if (ch) A.challenge.open(ch); });
})();
