// A match: find an opponent, ban a game each, race two rounds, settle 1-1 with a third race, then rating and league.
// Head-to-head games are not part of a match: they are played as duels (runDuel).
(function () {
  'use strict';
  const { h, btn, rnd, pick, shuffle, clamp, seeded, toast } = Lab.ui;
  const A = window.Arena;

  const REACTS = ['İyi oyun', '🔥', '😅', '🤔'];
  const racePool = () => A.pool().filter((g) => g.kind === 'race');
  const AUTO = 8; // seconds a round result stays before the match moves on; the button shows it draining
  // Round i of a seed always produces the same puzzle, so a recorded run can be replayed elsewhere.
  A.roundRng = (seed, i) => seeded((seed + (i + 1) * 1000003) >>> 0);

  const dots = (won) => h('span', { class: 'dots' }, [0, 1].map((i) => h('i', { class: i < won ? 'on' : '' })));
  function scoreBar(m, label) {
    // The scoreboard is also the way out of a match: a touch on it asks before anything is given up.
    return h('div', { class: 'vswrap' },
      h('div', { class: 'score', onclick: () => { if (A.exit) A.leave(); } },
        h('span', { class: 'sd' }, A.crest('Sen', 30, true), h('b', null, 'Sen'), dots(m.me)),
        h('span', { class: 'lbl' }, label),
        h('span', { class: 'sd op' }, dots(m.them), h('b', null, m.opp.name), A.crest(m.opp.name, 30))),
      h('div', { class: 'reacts' }, h('span', { class: 'react', 'data-side': 'me' }), h('span', { class: 'react', 'data-side': 'op' })));
  }
  function say(side, text) {
    const el = document.querySelector(`#screen .react[data-side="${side}"]`);
    if (!el) return;
    el.textContent = text;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  const botReply = (mood) => pick(mood === 'won' ? ['🔥', 'İyi oyun'] : ['😅', 'İyi oyun', '🤔']);
  // mood is the opponent's: 'won' or 'lost' the thing that just ended.
  function reactRow(mood) {
    const row = h('div', { class: 'reactrow' }, REACTS.map((r) => {
      const b = h('button', { class: 'chip', type: 'button' }, r);
      b.addEventListener('click', () => {
        say('me', r);
        row.querySelectorAll('button').forEach((x) => { x.disabled = true; });
        if (Math.random() < 0.75) A.ctx.later(() => say('op', botReply(mood)), 700 + rnd(700));
      });
      return b;
    }));
    if (Math.random() < 0.3) A.ctx.later(() => say('op', botReply(mood)), 900 + rnd(600));
    return row;
  }

  // A race drawn as a track: each side's bust runs from the left to the finish line. sides: [{ name, me, text }];
  // set(i, part, text) moves a runner (part is 0..1) and writes what stands at the end of its lane.
  function track(sides, cls) {
    const lanes = sides.map((sd) => {
      const n = h('small', null, sd.text || '');
      const lane = h('div', { class: 'lane ' + (sd.me ? 'me' : 'op') }, h('i', { class: 'rail' }), h('span', { class: 'run' }, A.crest(sd.name, 30, sd.me)), n);
      lane.style.setProperty('--p', clamp(sd.part || 0, 0, 1));
      return { lane, n };
    });
    return {
      el: h('div', { class: 'heat' + (cls ? ' ' + cls : '') }, lanes.map((l) => l.lane), h('b', { class: 'fin' })),
      lanes: lanes.map((l) => l.lane),
      set(i, part, text) { if (!lanes[i]) return; lanes[i].lane.style.setProperty('--p', clamp(part, 0, 1)); if (text != null) lanes[i].n.textContent = text; },
    };
  }

  // The face-off: the whole screen, your side above and theirs below. opp is null while the search is still running.
  // Each side says who it is and three numbers; foot is whatever stands at the bottom (the plan and the button).
  // Under each face only what means something to the player, as a picture and a figure; nothing when there is nothing yet.
  // (Rating is the matchmaker's number, not the player's: it stays on the home screen.)
  const fact = (icon, text) => h('span', null, icon, h('b', null, text));
  const sideOf = (cls, crest, name, tag, facts, note) => {
    const list = facts.filter(Boolean);
    return h('section', { class: 'fside ' + cls },
      crest, h('strong', null, name), tag ? h('em', null, tag) : null, list.length ? h('div', { class: 'ffacts' }, list) : null, note ? h('p', null, note) : null);
  };
  function faceoff(title, opp, foot, easy) {
    const S = A.state, L = A.league;
    const mine = sideOf('me', A.crest('Sen', 92, true), S.name || 'Sen', null,
      [L.me().o ? fact(A.icon('cup', 22), `${L.pos()}. sıra`) : null, S.streak ? fact(A.icon('flame', 18), `${S.streak} seri`) : null]);
    let theirs;
    if (opp) {
      const rec = A.career.versus(opp.name), best = A.game(opp.best), place = L.table().indexOf(L.row(opp.name)) + 1;
      theirs = sideOf('op found', A.crest(opp.name, 92), opp.name, opp.name === S.rival ? 'Bu haftaki rakibin' : null,
        [place && L.row(opp.name).o ? fact(A.icon('cup', 22), `${place}. sıra`) : null,
          rec.w + rec.l ? fact(A.icon('duel', 22), `${rec.w}-${rec.l} aranızda`) : null,
          best ? fact(A.glyph(best.id, 26), `En iyisi ${best.name}`) : null]);
    } else {
      theirs = sideOf('op seek', A.crest('?', 92), '?', null, [], easy ? 'İlk maçın için kolay bir rakip aranıyor.' : 'Grubunda reytingi sana en yakın olanlardan biri aranıyor.');
    }
    theirs.prepend(h('b', { class: 'fvs' }, 'VS'));
    return h('div', { class: 'face' }, h('span', { class: 'ftitle' }, title), mine, theirs, h('div', { class: 'ffoot' }, foot));
  }

  // ---- Finding an opponent ----
  A.startMatch = (opts) => {
    opts = opts || {};
    // The day's matches are counted; past them, a video, coins or tomorrow (js/shop.js).
    if (A.state.onboarded && A.shop.left() <= 0) return A.shop.out();
    if (opts.opp) return build(opts.opp);
    A.exit = null; // the search has its own Vazgeç
    const S = A.state, el = A.stage();
    // The opponent is a row of the player's own league table, so the result moves both of them.
    // A newcomer's first match is against an easy opponent; starting it is what makes them a player.
    const first = opts.first || !S.onboarded;
    const opp = A.league.findOpp(first);
    if (!S.onboarded) { S.onboarded = true; A.save(); }
    // While looking, no name is shown: the only one that appears is the opponent that was found.
    A.put(el, faceoff('Rakip aranıyor', null, btn('Vazgeç', () => A.go('home')), first));
    let n = 0;
    const tick = () => {
      A.fx.play('tap');
      if (++n < 6) { A.ctx.later(tick, 220); return; }
      build(opp, true);
    };
    A.ctx.later(tick, 220);
  };

  // found: the opponent came out of the search (and not a challenge, a rematch or a rival picked by hand).
  function build(opp, found) {
    const S = A.state, Y = A.yard;
    opp.yard = opp.yard || Y.botYard(A.league.row(opp.name));
    const m = {
      found: !!found,
      opp, seed: (Math.random() * 4294967296) >>> 0, level: S.league,
      me: 0, them: 0, round: 0, log: [], runs: [], speeds: [],
      form: 0.92 + Math.random() * 0.2, // the opponent's day: below 1 is a good one
      counted: S.today < A.allow(),
      title: S.today < A.allow() ? `Lig maçı ${S.today + 1}/${A.allow()}` : 'Dostluk maçı',
      queue: [], isFinal: false,
      snap: A.career.snap(), // the palace before this match, to show afterwards what the match added
    };
    // Leaving before the first round costs nothing; after it, the match is given up and counts as lost.
    A.exit = {
      warn: () => (m.started ? (m.counted ? 'Lig maçından çıkarsan maçı kaybetmiş sayılırsın.' : 'Dostluk maçından çıkarsan maçı kaybetmiş sayılırsın.') : 'Maç daha başlamadı. Şimdi çıkarsan maç hakkın harcanmaz.'),
      run: () => {
        if (!m.started) return A.go('home');
        m.them = Math.max(m.them, 2); m.me = Math.min(m.me, 1); m.quit = true;
        matchEnd(m);
      },
    };
    // Three races decide a match: two rounds and, at 1-1, a final, drawn from the open races. Nothing is banned.
    // The games of the last match stay out while there are others, so two matches in a row rarely share a game.
    // Gözcü kulesi, second floor: the rival's best game stays out of the player's matches.
    const guard = Y.floor('gozcu') >= 2, last = A.state.lastGames || [];
    let pool = racePool();
    if (guard && pool.length > 3) pool = pool.filter((g) => g.id !== opp.best);
    const score = (g) => (last.includes(g.id) ? -1 : 0) + Math.random() * 0.9;
    const races = pool.map((g) => [g, score(g)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    m.queue = shuffle(races.slice(0, 3));
    rivalOrder(m);
    versus(m);
  }
  // Kura odası on the other side: when the player has none, the rival keeps its best game for the final.
  function rivalOrder(m) {
    if (A.yard.floor('kura') || !A.yard.of(m.opp.yard, 'kura') || m.queue.length < 3) return;
    const i = m.queue.findIndex((g) => g.id === m.opp.best);
    if (i < 0) return;
    m.queue.push(m.queue.splice(i, 1)[0]);
    m.oppFinal = true;
  }

  function versus(m) {
    const S = A.state, el = A.stage();
    // The order of the rounds is not told here: the first game is drawn on the reel before it.
    const plan = `Oyunlar: ${m.queue.map((g) => g.name).join(', ')}. Sıra kurayla${m.oppFinal ? `; final ${m.queue[2].name} (${m.opp.name} seçti)` : ''}.`;
    const Y = A.yard, own = Y.floor('kura') && m.queue.length === 3;
    // What this match is played for: the points, the place a win would give, a streak worth keeping.
    const L = A.league, now = L.pos(), then = L.ifWin(), up = L.me().o > 0 && then < now;
    const stakes = m.counted ? h('div', { class: 'stakes', role: 'img', 'aria-label': `Kazanırsan 3 lig puanı ve ${then}. sıra` },
      h('small', null, 'Kazanırsan'),
      h('span', { class: 'chip' }, A.icon('cup', 20), '+3'),
      h('span', { class: 'chip' + (up ? ' on' : '') }, A.icon(up ? 'up' : 'shield', 16), `${then}. sıra`),
      S.streak >= 2 ? h('span', { class: 'chip' }, A.icon('flame', 16), `Seri ${S.streak + 1}`) : null)
      : h('div', { class: 'stakes' }, h('small', null, 'Dostluk maçı: lig puanı yazmaz'));
    A.put(el, faceoff(m.title, m.opp, [
      stakes,
      own ? picker(m) : h('p', null, h('span', null, plan)),
      btn('Devam', () => intro(m), 'primary xl'),
      // Gözcü kulesi: once a day the opponent that came up can be passed over.
      m.found && m.counted && Y.floor('gozcu') && !Y.used('reroll') ? btn('Başka rakip ara (günde 1)', () => { Y.use('reroll'); A.save(); A.startMatch(); }) : null,
    ]));
  }

  // Kura odası: the three games stand on the face-off as chips. A tap makes one the final (on the second floor a
  // second tap picks the first round); no tap leaves the order to the draw. No screen of its own, so no extra step.
  function picker(m) {
    const full = A.yard.floor('kura') >= 2, list = m.queue.slice();
    let fin = null, first = null;
    const note = h('small', null, 'Kura odan: finali seçmek için bir oyuna dokun');
    const chips = list.map((g) => {
      const c = h('button', { class: 'pickgame', type: 'button' }, A.glyph(g.id, 34), h('b', null, g.name), h('em', null, ''));
      c.addEventListener('click', () => {
        if (g === fin || g === first) return;
        if (!fin) fin = g; else if (full && !first) first = g; else { fin = g; first = null; }
        const rest = list.filter((x) => x !== fin);
        m.queue = (first ? [first, rest.find((x) => x !== first)] : shuffle(rest)).concat(fin);
        m.arranged = !!first; // the first round is known only when the player chose it; otherwise the reel draws it
        chips.forEach((x, i) => { const gg = list[i]; x.classList.toggle('on', gg === fin || gg === first); x.querySelector('em').textContent = gg === fin ? 'Final' : gg === first ? '1. raunt' : ''; });
        note.textContent = full && !first ? 'İstersen ilk raundu da seç' : `1-1 olursa final ${fin.name}`;
        A.fx.play('tap');
      });
      return c;
    });
    return h('div', { class: 'picker' }, note, h('div', null, chips));
  }

  // ---- A round ----
  function nextGame(m) {
    m.isFinal = m.me === 1 && m.them === 1;
    const used = m.log.map((r) => r.id);
    // The queue runs out only after a drawn round: then any race not played yet in this match.
    return m.queue.shift() || pick(racePool().filter((g) => !used.includes(g.id))) || pick(racePool()) || A.games[0];
  }

  // The card before any round: name, one-sentence rule, a tiny moving example, then 3-2-1.
  // wait: the game is new to this player (a friend's link, the daily puzzle), so nothing starts until they say so.
  A.introCard = ({ g, header, label, start, wait, hot }) => {
    if (!A.exit) A.exit = { run: () => A.go('home') }; // a practice, a challenge or a visit: leaving costs nothing
    const el = A.stage();
    const demo = h('div', { class: 'demo big' });
    const count = h('span', { class: 'timer' });
    let left = 3, started = false;
    const best = (A.state.stats[g.id] || {}).best, gl = A.glevel(g.id), rules = A.twistsAt(g, gl);
    // A rule gained since this game was last played is taught first; the card then waits for the player.
    const fresh = A.state.newTwist && A.state.newTwist.g === g.id ? (g.twists || []).find((t) => t.at === A.state.newTwist.at) : null;
    if (fresh) { A.state.newTwist = null; A.save(); wait = true; }
    const go = () => {
      if (started) return;
      started = true;
      count.textContent = 'Başlıyor';
      A.fx.countdown(start);
    };
    A.put(el,
      A.block('',
        header,
        h('div', { class: 'ihead' },
          A.glyph(g.id, 64),
          h('div', null, h('span', { class: 'chip on' + (hot ? ' hot' : '') }, label), h('h1', null, g.name)),
          // The finer points live behind one button: the card itself shows the rule and the moving example.
          h('button', { class: 'round help', type: 'button', 'aria-label': 'Nasıl oynanır', onclick: () => A.sheet(h('h2', null, g.name), h('p', { class: 'rule' }, g.rule), h('p', null, g.hint), g.tip ? h('p', { class: 'muted' }, g.tip) : null) }, '?'))),
      h('p', { class: 'rule' }, g.rule),
      // The figure to beat, when there is one: the player's own best time in this game.
      fresh ? h('div', { class: 'newrule' }, h('small', null, 'Yeni kural'), h('strong', null, fresh.name), h('span', null, fresh.text)) : null,
      h('div', { class: 'recs' },
        h('span', { class: 'chip lv', role: 'img', 'aria-label': `Seviye ${gl}` }, 'Sv. ', h('b', null, gl), h('i', { class: 'lvbar', style: { '--p': Math.round((100 * A.glInto(g.id)) / A.GL_EVERY) } })),
        rules.filter((t) => t !== fresh).map((t) => h('span', { class: 'chip rulechip' }, t.name)),
        best != null ? h('span', { class: 'chip' }, A.icon('trophy', 16), 'Rekorun ', h('b', null, A.sec(best) + ' sn')) : null),
      demo,
      h('div', { class: 'col' }, count, btn('Hazırım', go, 'primary xl')));
    g.demo(demo, A.ctx);
    if (!A.sceneIntro(demo, g)) A.fitDemo(demo);
    const tick = () => {
      if (started) return;
      if (wait) { count.textContent = fresh ? 'Yeni kuralı oku, hazır olunca başla' : 'Hazır olunca başla'; return; }
      if (left <= 0) return go();
      count.textContent = `${left} sn sonra başlıyor`;
      left--;
    };
    tick();
    A.ctx.every(tick, 1000);
  };

  // The reel: game cards run past and slow down on the one this round is played in.
  // Shown when the game has not been named yet: the first round (unless the player set the order) and a round after a draw.
  function reveal(m, g, label, then) {
    const el = A.stage();
    let pool = [g, ...m.queue].filter((x, i, a) => a.indexOf(x) === i);
    if (pool.length < 3) pool = pool.concat(shuffle(racePool().filter((x) => !pool.includes(x))).slice(0, 3 - pool.length));
    const seq = [];
    for (let i = 0; i < 14; i++) seq.push(pool[(i + 1) % pool.length]);
    const at = seq.length;
    seq.push(g, pool[1 % pool.length], pool[2 % pool.length]);
    const cards = seq.map((x) => h('div', { class: 'rc', style: { '--g': A.tint(x.id) } }, h('img', { src: `img/games/${x.id}.png`, alt: '', draggable: 'false' }), h('strong', null, x.name)));
    const strip = h('div', { class: 'reel' }, cards), win = h('div', { class: 'reelwin', 'aria-hidden': 'true' }, strip);
    const title = h('h1', null, 'Oyun seçiliyor'), sub = h('span', { class: 'chip' }, label);
    let gone = false;
    const go = () => { if (gone) return; gone = true; then(); };
    A.put(el, A.block('', scoreBar(m, m.title), h('div', { class: 'reelhead' }, sub, title)),
      h('div', { class: 'fill center' }, win, h('p', { class: 'rule center-text reelrule', role: 'status' }, ' ')));
    // A tap skips the reel; listened for after this turn, or the tap that opened it would skip it at once.
    A.ctx.later(() => el.addEventListener('click', go), 0);
    A.fx.play('tap');
    A.ctx.later(() => {
      const c = cards[at], x = c.offsetLeft + c.offsetWidth / 2 - win.clientWidth / 2;
      strip.style.transform = `translateX(${-x}px)`;
    }, 60);
    A.ctx.later(() => {
      cards[at].classList.add('hit');
      title.textContent = g.name;
      sub.textContent = 'Oyun bulundu: ' + label.toLowerCase();
      el.querySelector('[role=status]').textContent = g.rule;
      A.fx.play('place');
    }, 1400);
    A.ctx.later(go, 2400);
  }

  function intro(m) {
    m.started = true;
    const named = m.queue.length && (m.round > 0 || m.arranged);
    const g = nextGame(m);
    // A round that can end the match says so in place of its number.
    const stake = m.isFinal ? 'Final: kazanan alır' : m.me === 1 ? 'Maç sayısı' : m.them === 1 ? 'Son şans' : null;
    const label = stake ? stake.split(':')[0] : `${m.round + 1}. raunt`;
    const card = () => A.introCard({ g, header: scoreBar(m, m.title), label: stake || label, hot: !!stake, wait: !A.state.learned[g.id], start: () => race(m, g, label) });
    if (named) card(); else reveal(m, g, stake ? stake.split(':')[0] : label, card);
  }

  // The race screen, shared by league matches, challenges and the daily puzzle.
  // oppStamps: seconds at which the opponent finishes each step (simulated or recorded); null for a solo run.
  // onEnd(res, info): res is 'win' | 'loss' | 'draw' | 'timeout'; info has time, mine, theirs, stamps, oppT, cap.
  A.runRace = ({ g, puzzle, header, oppName, oppStamps, onEnd }) => {
    const el = A.stage();
    const steps = g.steps, solo = !oppStamps;
    const oppT = !solo && oppStamps.length >= steps ? oppStamps[steps - 1] : Infinity;
    const cap = Math.max(45, steps * g.baseStep * 3, isFinite(oppT) ? oppT + 5 : 0);
    let mine = 0, theirs = 0, over = false, tense = false, beat = 0;
    const stamps = [];
    const t0 = performance.now();
    const elapsed = () => (performance.now() - t0) / 1000;
    const area = h('div', { class: 'game', style: { '--g': A.tint(g.id) } });
    // The opponent's place in the round, moving smoothly between the steps they have finished.
    const rivalAt = () => {
      const e = elapsed();
      let i = 0;
      while (i < steps && i < oppStamps.length && oppStamps[i] <= e) i++;
      if (i >= steps || i >= oppStamps.length) return Math.min(1, i / steps);
      const from = i ? oppStamps[i - 1] : 0;
      return (i + (e - from) / (oppStamps[i] - from)) / steps;
    };
    const tr = track(solo ? [{ name: 'Sen', me: true }] : [{ name: 'Sen', me: true }, { name: oppName }]);
    // A word over the board when the lead changes hands or the last step begins.
    const call = h('b', { class: 'call', 'aria-live': 'polite' });
    const shout = (text, cls) => { call.textContent = text; call.className = 'call ' + cls; void call.offsetWidth; call.classList.add('show'); };
    let lead = 0;
    const bars = () => {
      tr.set(0, mine / steps, `${mine}/${steps}`);
      if (!solo) tr.set(1, rivalAt(), `${theirs}/${steps}`);
      tr.lanes[0].classList.toggle('close', steps > 1 && mine === steps - 1);
      const now = solo || over ? 0 : mine > theirs ? 1 : mine < theirs ? -1 : 0;
      if (!now || now === lead) return;
      const first = !lead;
      lead = now;
      if (now > 0) { shout(first ? 'Öndesin' : 'Öne geçtin', 'good'); A.fx.play('boost'); }
      else { shout(first ? `${oppName} önde` : `${oppName} geçti`, 'bad'); if (!first) A.fx.play('tick'); }
    };
    const finish = (res) => {
      if (over) return;
      over = true;
      // One round is how a game is learned. A game from a league not reached yet (a visit, a friend's link) stays shut.
      if (A.opensAt(g) <= A.state.peak && !A.state.learned[g.id]) { A.state.learned[g.id] = true; A.save(); }
      onEnd(res, { time: mine >= steps ? stamps[steps - 1] : null, mine, theirs, stamps, oppT, cap });
    };
    const lanes = tr.el;
    // The running time is the middle of the scoreboard: a race is decided by it. Without a scoreboard (a solo run) it sits on the block's edge.
    const time = A.seam('clock', '0,0 sn');
    const mid = header && header.querySelector ? header.querySelector('.score .lbl') : null;
    if (mid) { mid.replaceChildren(time); mid.classList.add('clockin'); }
    A.put(el, A.block('even race', header, lanes, mid ? null : time, call), area);
    bars();
    // Right moves in a row: a rising note, and from the third a count on the board. A wrong move starts it again.
    let streak = 0, last = null;
    // Where the last touch landed, for the burst a right move throws from it.
    area.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; }, true);
    const COLS = ['#F27BA8', '#5CCB7A', '#4C9BF5', '#F2B84B', '#C9A2FF', '#F08A4B'];
    const burst = () => {
      const r = area.getBoundingClientRect(), b = area.querySelector('.board');
      const at = last || (b ? (() => { const q = b.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })() : null);
      last = null;
      if (!at || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const box = h('div', { class: 'shards', style: { left: at.x - r.left + 'px', top: at.y - r.top + 'px' } },
        Array.from({ length: 10 }, (_, k) => { const ang = (k / 10) * Math.PI * 2 + Math.random() * 0.5, d = 38 + Math.random() * 34;
          return h('i', { style: { '--tx': Math.cos(ang) * d + 'px', '--ty': Math.sin(ang) * d + 'px', background: COLS[k % COLS.length], '--rot': Math.random() * 360 + 'deg' } }); }));
      area.append(box);
      A.ctx.later(() => box.remove(), 650);
    };
    const combo = () => {
      // Five in a row sets the table alight until the next mistake.
      area.classList.toggle('fever', streak >= 5);
      const b = area.querySelector('.board');
      if (!b || streak < 3) return;
      const pop = h('b', { class: 'combo' + (streak % 5 === 0 ? ' big' : '') }, `${streak} seri`);
      b.querySelectorAll(':scope > .combo').forEach((x) => x.remove());
      b.append(pop);
      A.ctx.later(() => pop.remove(), 800);
    };
    g.mount(area, puzzle, A.api({
      miss() { streak = 0; area.classList.remove('fever'); A.fx.cue('bad'); },
      step(n) {
        if (over) return;
        while (stamps.length < n) stamps.push(elapsed());
        mine = n;
        streak++;
        if (streak > 1) A.fx.combo(streak); else A.fx.cue('ok');
        combo();
        burst();
        bars();
        if (!solo && steps > 1 && n === steps - 1) shout('Son adım', 'good');
      },
      done() {
        if (over) return;
        while (stamps.length < steps) stamps.push(elapsed());
        mine = steps;
        finish('win');
      },
      rival: () => (solo ? null : rivalAt()),
    }));
    A.ctx.every(() => {
      if (over) return;
      const e = elapsed();
      time.lastChild.textContent = A.sec(e) + ' sn';
      if (!solo) {
        while (theirs < oppStamps.length && theirs < steps && oppStamps[theirs] <= e) theirs++;
        bars();
        if (theirs >= steps) return finish('loss');
        if (!tense && steps > 1 && theirs >= steps - 1) {
          tense = true;
          lanes.classList.add('tense');
          time.classList.add('alarm');
          shout(`${oppName} son adımda`, 'bad');
        }
        if (tense && e - beat > 0.7) { beat = e; A.fx.play('heart'); }
      }
      if (e >= cap) finish(solo ? 'timeout' : mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw');
    }, 100);
  };

  // A rating is a speed, the same against whoever it meets: 1300 plays a game at its par pace and every 600 points
  // halve or double the time. Nobody runs faster than a master's pace (0.7 of par is what Üstat asks of the player).
  const paceOf = (mmr) => Math.max(0.72, Math.pow(2, (1300 - mmr) / 600));
  // The same scale read the other way: the rating whose owner would have tied this round. `secs` is the finish time, or for an
  // unfinished round the time the progress points to. Nothing is read from a round the player did not touch, nor from a game
  // with `slack`, where the time says little about the player.
  const ratingOf = (g, level, info) => {
    if (g.slack != null || !info.mine) return null;
    const stopped = info.theirs >= g.steps ? info.oppT : info.cap;
    const secs = info.time != null ? info.time : (stopped * g.steps) / (info.mine + 0.5);
    return Math.max(600, Math.min(1600, 1300 - 600 * Math.log2(secs / A.par(g, level))));
  };
  // A rating's pace in one game, as a multiple of par. A game whose worst run is bounded (one that moves on even if
  // nobody plays) gives `slack`: the share of a slower rival's extra time that it keeps. Without it a phone left on the
  // table beat the lower half of a league.
  A.pace = (g, mmr) => { const p = paceOf(mmr); return p > 1 && g.slack != null ? 1 + (p - 1) * g.slack : p; };
  // A league race. The opponent plays at its own strength, with a good or bad day and its favourite game;
  // nothing about its pace is read from the player, so playing better is the only way to win more.
  function race(m, g, label) {
    const steps = g.steps, idx = m.round;
    const pace = (A.par(g, m.level) / steps) * A.pace(g, m.opp.mmr) * m.form * (g.id === m.opp.best ? 0.88 : 1);
    const sim = [];
    let t = 0;
    for (let i = 0; i < steps; i++) { t += pace * (0.7 + Math.random() * 0.6); sim.push(t); }
    A.runRace({
      g, puzzle: g.make(m.level, A.roundRng(m.seed, idx)), header: scoreBar(m, `${label}: ${g.name}`), oppName: m.opp.name, oppStamps: sim,
      onEnd(res, info) {
        if (info.time != null) m.runs.push([g.id, idx, info.stamps.map((x) => Math.round(x * 10))]);
        let line;
        if (res === 'win' && info.time != null) line = `Sen ${A.sec(info.time)} saniyede bitirdin. ${m.opp.name} ${A.sec(info.oppT)} saniyede bitirecekti.`;
        else if (res === 'loss' && info.theirs >= steps) line = `${m.opp.name} ${A.sec(info.oppT)} saniyede bitirdi. Sen ${info.mine}/${steps} adımdaydın.`;
        else if (res === 'draw') line = `Süre doldu ve ikiniz de ${info.mine}/${steps} adımdaydınız.`;
        else line = `Süre doldu: sen ${info.mine}, ${m.opp.name} ${info.theirs} adımdaydı.`;
        // How the race stood when it ended: the time for whoever finished, the steps done for whoever did not.
        const lanes = [
          { name: 'Sen', me: true, part: info.mine / steps, text: info.time != null ? A.sec(info.time) + ' sn' : `${info.mine}/${steps} adım` },
          { name: m.opp.name, part: info.theirs / steps, text: info.theirs >= steps ? A.sec(info.oppT) + ' sn' : `${info.theirs}/${steps} adım` },
        ];
        // By how much: the seconds between the two finishes, or the steps the player still had to go.
        let margin = null;
        if (res === 'win' && info.time != null && isFinite(info.oppT)) { const d = info.oppT - info.time; margin = { close: d < 2, text: d < 2 ? `Kıl payı: ${A.sec(d)} sn` : `${A.sec(d)} sn farkla` }; }
        else if (res === 'loss' && info.theirs >= steps) { const left = steps - info.mine; margin = { close: left === 1, text: left === 1 ? 'Son adımda kaçtı' : `${left} adım kalmıştı` }; }
        const speed = ratingOf(g, m.level, info);
        if (speed != null) m.speeds.push(speed);
        A.logPlay({ g: g.id, lv: m.level, res, t: info.time, opp: info.theirs >= steps ? info.oppT : null, mine: info.mine, theirs: info.theirs, me: A.state.mmr, r: m.opp.mmr });
        roundEnd(m, g, res, { line, lanes, margin, time: res === 'win' ? info.time : null, stamps: info.stamps.map((x) => Math.round(x * 10)) });
      },
    });
  }

  // A head-to-head game on one shared board, outside the league. onEnd(win, line) is called once.
  A.runDuel = ({ g, level, opp, header, onEnd }) => {
    const el = A.stage();
    // A duel's table carries more than a board (a legend, a button), so its card is as tall as what it holds.
    const area = h('div', { class: 'game free', style: { '--g': A.tint(g.id) } });
    let over = false;
    A.put(el, A.block('even', header), area);
    g.mount(area, g.make(level, seeded((Math.random() * 4294967296) >>> 0)), A.api({
      opp,
      end(win, line) {
        if (over) return;
        over = true;
        A.ctx.later(() => onEnd(win, line), 1100);
      },
    }));
  };

  function roundEnd(m, g, res, info) {
    const S = A.state;
    if (res === 'win') m.me++; else if (res === 'loss') m.them++;
    m.log.push({ id: g.id, name: g.name, res });
    const was = A.career.tier(g.id);
    const st = S.stats[g.id] || (S.stats[g.id] = { played: 0, won: 0, best: null });
    const oldBest = st.best, gl0 = A.glevel(g.id);
    st.played++;
    if (res === 'win') {
      st.won++;
      // The record keeps its step times, so the player can race it later.
      if (info.time != null && (st.best == null || info.time < st.best)) { st.best = info.time; st.run = info.stamps; }
      // Mastery looks at the time as a share of that league's par, so a record set on an easier board does not count for more.
      if (info.time != null) A.career.timed(g, info.time, m.level);
    }
    A.career.afterRound(g, was, oldBest);
    // A level gained in this game, and the rule it brings: told here, and taught on the game's next card.
    const gl1 = A.glevel(g.id), twist = gl1 > gl0 ? (g.twists || []).find((t) => t.at === gl1) : null;
    if (twist) S.newTwist = { g: g.id, at: gl1 };
    m.round++;
    A.save();
    A.fx.cue(res === 'win' ? 'win' : res === 'loss' ? 'lose' : 'tick');

    const decided = m.me >= 2 || m.them >= 2;
    const next = () => (decided ? matchEnd(m) : intro(m));
    // The round that decides the match goes straight to the match result: the result shows every round, this one too.
    if (decided) return matchEnd(m);
    const title = res === 'win' ? 'Raunt senin' : res === 'loss' ? 'Raunt gitti' : 'Berabere';
    const coming = m.queue[0];
    const el = A.stage();
    A.put(el,
      h('div', { class: 'verdict ' + res },
        scoreBar(m, `Durum ${m.me}-${m.them}`),
        A.glyph(g.id, 84),
        h('p', { class: 'muted' }, `${m.round}. oyun: ${g.name}`),
        h('h1', { class: 'huge banner ' + (res === 'win' ? 'win' : res === 'loss' ? 'loss' : 'draw') }, title),
        info.margin ? h('span', { class: 'chip ' + (info.margin.close ? 'hot' : 'ink') }, info.margin.text) : null,
        gl1 > gl0 ? h('span', { class: 'chip lvup' }, A.icon('up', 16), `${g.name} Sv. ${gl1}`) : null),
      h('div', { class: 'fill center rend' },
        info.lanes ? track(info.lanes, 'panel').el : null,
        info.lanes && res !== 'draw' ? null : h('p', { class: info.lanes ? 'muted' : 'rule' }, res === 'draw' ? info.line + ' Ek raunt oynanacak.' : info.line),
        twist ? h('div', { class: 'newrule' }, h('small', null, `Yeni kural, Sv. ${twist.at}`), h('strong', null, twist.name), h('span', null, twist.text)) : null,
        res !== 'win' && res !== 'draw' && g.tip && !twist ? h('p', { class: 'tip' }, h('b', null, 'Bir dahakine: '), g.tip) : null,
        !decided && coming ? roadOf(m) : null),
      // On a short phone the result does not fit; the button and its draining line must not be what falls off the screen.
      h('div', { class: 'dock' },
        reactRow(res === 'win' ? 'lost' : 'won'),
        btn(decided ? 'Maç sonucunu gör' : 'Sıradaki raunt', next, 'primary xl auto')));
    A.ctx.later(next, AUTO * 1000);
  }

  // The match so far and what is left, as three cards: played rounds with their result, the next one lit, then the final.
  // A draw adds a round, so only the last three stand.
  function roadOf(m) {
    const played = m.log.map((r) => ({ g: A.game(r.id), res: r.res }));
    const left = m.queue.map((g, i) => ({ g, next: i === 0 }));
    const all = played.concat(left).slice(-Math.max(3, played.length + 1)).slice(-3);
    const fin = m.me === 1 && m.them === 1;
    return h('div', { class: 'road3' }, all.map((x, i) => {
      const last = i === all.length - 1 && !x.res;
      const label = x.res ? (x.res === 'win' ? 'Kazandın' : x.res === 'loss' ? 'Kaybettin' : 'Berabere') : x.next ? (fin ? 'Sıradaki: final' : 'Sıradaki') : last ? '1-1 olursa' : '';
      return h('div', { class: 'r3' + (x.next ? ' next' : '') + (x.res ? ' ' + x.res : ''), style: { '--g': A.tint(x.g.id) } },
        h('img', { src: `img/games/${x.g.id}.png`, alt: '', draggable: 'false' }),
        h('strong', null, x.g.name),
        h('small', null, x.res && x.res !== 'draw' ? A.icon(x.res === 'win' ? 'check' : 'cross', 14) : null, label));
    }));
  }

  function matchEnd(m) {
    A.exit = null;
    const S = A.state, won = m.me > m.them;
    S.lastGames = m.log.map((r) => r.id);
    const expected = 1 / (1 + Math.pow(10, (m.opp.mmr - S.mmr) / 400));
    // Placement: a rating is a speed, so in the first matches it is measured from the player's own round times and not guessed
    // from wins. Each match moves it to the average of every round measured so far. After that it moves the usual way.
    const nth = S.w + S.l + 1, placing = nth <= A.PLACING && m.speeds.length > 0;
    let rating;
    if (placing) {
      S.sampled = (S.sampled || 0) + m.speeds.length;
      const seen = m.speeds.reduce((a, b) => a + b, 0) / m.speeds.length;
      rating = Math.round(((seen - S.mmr) * m.speeds.length) / S.sampled);
    } else rating = Math.round(32 * ((won ? 1 : 0) - expected));
    S.mmr += rating;
    // Placement is over: a player the whole group is no match for is seated higher when the day turns.
    const seat = placing && nth === A.PLACING ? A.league.fit(S.mmr) : S.league;
    if (seat > S.league) S.seat = seat;
    if (won) { S.w++; S.streak++; } else { S.l++; S.streak = 0; }
    A.career.afterMatch(m, won);
    const placed = A.league.me().o > 0; // before the first match of a week the table order means nothing
    const before = A.league.pos();
    const lg = m.counted ? A.league.record(won, m.me, m.them, m.opp.name) : null;
    const after = A.league.pos();
    const gained = A.career.gained(m.snap);
    const stone = lg && lg.pts ? A.yard.earn(lg.pts) : 0; // a league point is a stone
    A.save();

    const el = A.stage();
    const rematch = btn('Rövanş', () => { rematch.disabled = true; A.startMatch({ opp: m.opp }); }), close = !won && m.me === 1;
    // A number that went up is green, one that went down is red; the rest stay ink.
    const prize = (icon, value, label, tone) => h('div', { class: tone || null }, icon, h('b', null, value), h('span', null, label));
    const signed = (n) => (n > 0 ? '+' + n : String(n));
    A.put(el,
      h('div', { class: 'verdict ' + (won ? 'win' : 'loss') },
        scoreBar(m, h('b', { class: 'final' }, `${m.me} – ${m.them}`)),
        won ? A.burst(132, S.league) : A.crest(m.opp.name, 84),
        // Three stars for the three rounds: gold for one you took, grey for one you gave, a hollow for one not played.
        h('div', { class: 'k-stars', role: 'img', 'aria-label': `Raunt: sen ${m.me}, ${m.opp.name} ${m.them}` },
          [0, 1, 2].map((i) => h('i', { class: m.log[i] ? (m.log[i].res === 'win' ? 'on' : 'off') : 'none' }))),
        h('h1', { class: 'huge banner ' + (won ? 'win' : 'loss') }, won ? 'Kazandın' : 'Kaybettin'),
        won && S.streak >= 2 ? h('span', { class: 'chip ink' }, A.icon('flame', 16), `${S.streak} maçlık seri`) : null,
        h('ul', { class: 'plain rounds' }, m.log.map((r) =>
          h('li', { class: r.res }, A.glyph(r.id, 30), h('span', null, r.name), A.icon(r.res === 'win' ? 'check' : r.res === 'loss' ? 'cross' : 'clock', 18))))),
      h('div', { class: 'fill center' },
        h('div', { class: 'prizes' },
          lg ? prize(A.icon('cup', 34), '+' + lg.pts, 'lig puanı', lg.pts ? 'up' : '') : prize(A.icon('duel', 34), 'Dostluk', 'puan yazmadı'),
          placing ? prize(A.icon('star', 30), S.mmr, `tahmini reyting, ${Math.min(nth, A.PLACING)}/${A.PLACING}`) : prize(A.icon('star', 30), signed(rating), 'reyting', rating > 0 ? 'up' : rating < 0 ? 'down' : ''),
          stone ? prize(A.icon('stone', 34), '+' + stone, 'taş', 'up') : null,
          lg ? prize(A.icon(!placed ? 'shield' : after < before ? 'up' : after > before ? 'down' : 'shield', 30), after + '.', !placed || after === before ? 'sıradasın' : `sıra (${before}. idin)`, !placed || after === before ? '' : after < before ? 'up' : 'down') : null),
        // The stone just earned has somewhere to go: say so here, where it was earned.
        stone && A.yard.canBuild() ? h('button', { class: 'notice', type: 'button', onclick: () => A.go('palace', { at: 'avlu' }) }, A.icon('stone', 26), h('span', null, 'Parçaların hazır: avluna bir yapı kurabilirsin.'), h('b', null, 'Kur'))
          : stone && A.bench.order() ? h('button', { class: 'notice', type: 'button', onclick: () => A.go('bench') }, A.icon('stone', 26), h('span', null, `${S.stone} taşın var: atölyede parçaya çevir.`), h('b', null, 'Atölye')) : null,
        placing ? h('p', { class: 'muted' }, nth < A.PLACING ? `Yerleştirme maçı ${nth}/${A.PLACING}: reytingin hızından ölçülüyor.`
          : seat > S.league ? `Yerleştirme bitti. Grubun en hızlısından da hızlısın: yarın ${A.LEAGUES[seat]} Ligi'ndesin.`
            : 'Yerleştirme bitti: reyting artık galibiyetle artar, yenilgiyle düşer.') : null,
        A.palace.gainBox(gained)),
      h('div', { class: 'dock' },
        // A match lost 1-2 asks for another go at the same opponent before anything else.
        h('div', { class: 'todayrow' }, A.shop.tickets(18), h('span', null, A.shop.left() ? `Bugün ${A.shop.left()} maçın kaldı` : 'Bugünkü maçların bitti')),
        close ? btn('Rövanş al', () => A.startMatch({ opp: m.opp }), 'primary xl') : btn('Sıradaki maç', () => A.startMatch(), 'primary xl'),
        h('div', { class: 'trio' }, close ? btn('Sıradaki maç', () => A.startMatch()) : rematch, m.runs.length ? btn('Arkadaşına gönder', () => A.challenge.fromMatch(m)) : null, btn('Ana ekran', () => A.go('home')))));
    if (won) { A.fx.cue('fanfare'); A.fx.confetti(); } else A.fx.cue('lose');
  }
})();
