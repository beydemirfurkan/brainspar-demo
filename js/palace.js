// The Mind Palace: the career as a place. It grows through five buildings, from a watchtower to a palace in the sky; the one
// standing now is in colour from the ground up as far as the career has built it, an outline above that, with the courtyard's
// buildings beside it. On its own page the palace stands in the middle of the village (js/village.js): the courtyard's plots,
// the groves and the big log are things on the same ground, and the palace's own numbers open with a touch on it. Everything is read from Arena.career.parts() (or a visited member's parts); the only thing stored is
// the percentage the player last watched being built, so each gain is shown once, as it lands.
(function () {
  'use strict';
  const { h, btn, toast } = Lab.ui;
  const A = window.Arena;
  const C = A.career;
  const P = (A.palace = {});

  // ---- Stages: each building fills over its own stretch of the percentage, then gives way to the next, bigger one.
  // The stretches widen, so the first change comes in the first session and the last ones take weeks. h: its height in the scene.
  P.STAGES = [
    { at: 0, name: 'Burç', h: 60 },
    { at: 15, name: 'Kale', h: 68 },
    { at: 35, name: 'Saray', h: 84 },
    { at: 60, name: 'Büyük saray', h: 88 },
    { at: 85, name: 'Gök sarayı', h: 96 },
  ];
  P.stageOf = (pct) => { let i = 0; while (i + 1 < P.STAGES.length && pct >= P.STAGES[i + 1].at) i++; return i; };
  P.stagePic = (i) => `img/palace/${i + 1}.png`;
  // How far the standing building is, 0 to 1.
  P.within = (pct) => { const i = P.stageOf(pct), end = i + 1 < P.STAGES.length ? P.STAGES[i + 1].at : 100; return Math.max(0, Math.min(1, (pct - P.STAGES[i].at) / (end - P.STAGES[i].at))); };
  // How much of the picture is in colour: the platform stands from the first match on.
  const rise = (pct) => (pct <= 0 ? 0 : Math.round(14 + P.within(pct) * 86));
  const pic = (cls, src) => h('img', { class: cls, src, alt: '', draggable: 'false' });
  // guest: the parts of a palace being visited (left out, the player's own). grow: build it up from the ground as the screen opens.
  // at: show it at this percentage instead of the current one.
  P.scene = (guest, grow, at) => {
    const el = h('div', { class: 'scene' + (grow ? ' grow' : ''), role: 'img' });
    const yard = guest ? (guest.find((p) => p.id === 'avlu') || {}).yard : A.state.yard;
    P.paint(el, at != null ? at : guest ? C.percentOf(guest) : C.percent(), yard);
    return el;
  };
  // Draws a scene for a percentage: the building, and up to three courtyard buildings at its feet.
  P.paint = (el, pct, yard) => {
    const i = P.stageOf(pct), s = P.STAGES[i];
    el.setAttribute('aria-label', `Zihin Sarayı, ${s.name}: yüzde ${pct} kuruldu.`);
    el.style.setProperty('--h', s.h + '%');
    el.style.setProperty('--p', rise(pct));
    el.dataset.stage = i;
    const built = yard ? yard.slots.filter(Boolean) : [];
    el.replaceChildren(pic('ghost', P.stagePic(i)), pic('built', P.stagePic(i)), ...built.map((b, n) => pic('yb n' + n, `img/yard/${b.k}.png`)));
    if (el.yard === undefined) el.yard = yard;
  };
  // Moves the colour of a scene already drawn; a new building is drawn only when the stage changes.
  P.fill = (el, pct) => {
    if (P.stageOf(pct) !== +el.dataset.stage) return P.paint(el, pct, el.yard);
    el.style.setProperty('--p', rise(pct));
    el.setAttribute('aria-label', `Zihin Sarayı, ${P.STAGES[P.stageOf(pct)].name}: yüzde ${pct} kuruldu.`);
  };

  // ---- The building moment: the parts a match (a week, a duel, a visit) added fly into the palace one by one, the colour
  // climbs with each, and a stage that fills gives way to the next building. It starts where the player last watched it.
  P.ceremony = (gained) => {
    const S = A.state, to = C.percent(), from = Math.min(to, S.seenPct == null ? to : S.seenPct), list = (gained || []).slice(0, 5);
    if (!list.length && to <= from) return;
    S.seenPct = to;
    A.save();
    const scene = P.scene(null, false, from);
    // The very first time, the moment says what the palace is: every match adds to it.
    const first = from === 0 && S.w + S.l <= 1;
    const title = h('h2', null, first ? 'İlk sarayın kuruluyor' : 'Sarayına eklendi');
    const name = first ? h('p', { class: 'firstline' }, 'Her maç ona bir parça ekler.') : h('span', { class: 'chip on' }, P.STAGES[P.stageOf(from)].name);
    const count = h('b', { class: 'pct' }, '%' + from);
    const bar = h('i', { style: { '--p': Math.round(P.within(from) * 100) } });
    const goal = h('small', null);
    const chips = list.map((x) => h('li', null, P.partIcon(x.id, 30), h('span', null, x.text)));
    const layer = h('div', { class: 'overlay build', role: 'dialog', 'aria-label': 'Sarayına eklendi' },
      h('div', { class: 'buildin' }, title, name, scene, count, h('div', { class: 'tostage' }, h('span', null, bar), goal), h('ul', { class: 'plain parts' }, chips),
        btn('Devam', () => layer.remove(), 'primary xl')));
    layer.addEventListener('click', (e) => { if (!e.target.closest('button')) layer.remove(); });
    document.getElementById('phone').append(layer);
    const goalText = (v) => { const i = P.stageOf(v), next = P.STAGES[i + 1]; return next ? `${next.name} için %${next.at - v} kaldı` : v >= 100 ? 'Saray tamam' : `Tamamlanmasına %${100 - v} kaldı`; };
    goal.textContent = goalText(from);
    let now = from, grew = false;
    const steps = Math.max(1, list.length), keep = document.getElementById('phone').clientHeight < 760 ? 2 : 3;
    const land = (k) => {
      const v = Math.round(from + ((to - from) * (k + 1)) / steps);
      const up = P.stageOf(v) > P.stageOf(now);
      if (chips[k]) chips[k].classList.add('in');
      if (chips[k - keep]) chips[k - keep].remove(); // a few at a time: the screen keeps its button
      if (up) {
        // The building in hand fills to the top first; then the next one rises in its place.
        scene.style.setProperty('--p', 100);
        A.ctx.later(() => {
          if (!layer.isConnected) return;
          grew = true;
          // The new building arrives whole, for a look at what is to be built; then its colour sinks to where the career is.
          P.paint(scene, v, scene.yard);
          scene.style.setProperty('--p', 100);
          scene.classList.remove('evolve'); void scene.offsetWidth; scene.classList.add('evolve');
          A.ctx.later(() => P.fill(scene, v), 1500);
          title.textContent = 'Sarayın büyüdü';
          name.textContent = P.STAGES[P.stageOf(v)].name;
          A.fx.cue('fanfare');
          A.fx.confetti();
        }, 650);
      } else P.fill(scene, v);
      now = v;
      count.textContent = '%' + v;
      count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump');
      bar.style.setProperty('--p', Math.round(P.within(v) * 100));
      goal.textContent = goalText(v);
      if (!up) A.fx.play('place');
    };
    for (let k = 0; k < steps; k++) A.ctx.later(() => { if (layer.isConnected) land(k); }, 650 + k * 620);
    // A plain gain closes by itself; a new building waits to be looked at.
    A.ctx.later(() => { if (layer.isConnected && !grew) layer.remove(); }, 650 + steps * 620 + 1800);
  };

  // What each kind of part looks like in a list.
  const PART = { temel: 'base', kule: 'tower', kapi: 'brick', kupa: 'cup', levha: 'plaque', muhur: 'seal', avlu: 'stone' };
  P.partIcon = (id, size) => (id.startsWith('oda-') ? A.glyph(id.slice(4), size) : A.icon(PART[id], size));

  // After a match, a week, a duel or a visit: the building moment plays over the screen, and this row stays under it as the record.
  // Null when nothing was added.
  P.gainBox = (gained) => {
    if (!gained || !gained.length) return null;
    A.ctx.later(() => P.ceremony(gained), 1300); // after the result itself has been seen
    return h('button', { class: 'notice gained', type: 'button', onclick: () => A.go('keep', { fresh: gained.map((x) => x.id) }) },
      h('span', { class: 'icons' }, gained.slice(0, 4).map((x) => P.partIcon(x.id, 26))),
      h('span', null, gained.length > 1 ? `Sarayına ${gained.length} parça eklendi` : gained[0].text),
      h('b', null, 'Gör'));
  };

  // The parts that are counted and not chosen, as rings that close; the courtyard and the rooms have rows of their own.
  const RINGS = { kule: 'Kule', kapi: 'Kapı', kupa: 'Kupa', levha: 'Levha', muhur: 'Mühür' };

  // The palace's own page, a touch on the palace away: its five buildings, the counted parts, the rooms and their seals,
  // who came by, and the logbook. Everything the career has built that is not a thing to touch in the village.
  A.screens.keep = (arg) => {
    const S = A.state, el = A.stage('palace');
    const parts = C.parts(), pct = C.percent(), fresh = new Set((arg && arg.fresh) || []);
    const status = (p) => (
      p.id === 'kule' ? (p.done ? `En yüksek ligin ${A.LEAGUES[S.peak]}. Her lig bir kat.` : 'Çıktığın her lig bir kat.')
        : p.id === 'kapi' ? 'Kazandığın her maç bir tuğla.'
          : p.id === 'kupa' ? 'Haftayı ilk beşte bitirince bir kupa.'
            : p.id === 'muhur' ? (p.names.length ? p.names.slice(-C.SEALS).join('; ') : 'Başka bir sarayda rekor geçip aldığın her mühür.')
              : p.names.length ? p.names.join(', ') : 'İlk kez yendiğin her rakip bir levha.');
    const ring = (p) => h('button', { class: 'pring' + (p.done >= p.total ? ' full' : '') + (fresh.has(p.id) ? ' new' : ''), type: 'button',
      style: { '--p': Math.round((100 * p.done) / p.total) }, 'aria-label': `${p.name}: ${p.done}/${p.total}`, onclick: () => toast(status(p)) },
      h('i', null, P.partIcon(p.id, 28)), h('b', null, `${p.done}/${p.total}`), h('span', null, RINGS[p.id]));
    // A room is its game's picture and the stars earned in it; a room whose seal somebody holds carries a red mark.
    const room = (p) => h('button', { class: 'room' + (p.done ? '' : ' locked') + (fresh.has(p.id) ? ' new' : ''), type: 'button',
      'aria-label': `${p.name}: ${p.done ? C.TIERS[p.done - 1] : 'kurulmadı'}` + (S.seals.lost[p.game] ? ', mührü başkasında' : ''), onclick: () => A.go('practice', { id: p.game }) },
      A.glyph(p.game, 58), S.seals.lost[p.game] ? h('em') : null, A.pips(p.done, p.total));
    // A line of the logbook with the picture of what it was about: the game it names, or the kind of moment.
    const pictureOf = (t) => {
      const g = A.games.find((x) => t.startsWith(x.name + ' ') || t.startsWith(x.name + ':'));
      if (g) return A.glyph(g.id, 34);
      const ico = /yükseldin|alındın/.test(t) ? 'up' : /düştün/.test(t) ? 'down' : /haftayı/.test(t) ? 'trophy' : /seri/.test(t) ? 'flame'
        : /kütük|koru/i.test(t) ? 'wood' : /mühür/i.test(t) ? 'seal' : /Avlu/.test(t) ? 'stone' : /açılan oyun/.test(t) ? 'tiles' : /Rakip|rakib|Rövanş|yendiğin|galibiyet/.test(t) ? 'swords' : 'castle';
      return h('span', { class: 'lgico' }, A.icon(ico, 20));
    };
    // Lines grouped under their week, newest first.
    const timeline = (list) => h('ol', { class: 'plain timeline' }, list.map((e, i) => [
      i === 0 || list[i - 1].w !== e.w ? h('li', { class: 'wk' }, `${e.w}. hafta`) : null,
      h('li', null, pictureOf(e.t), h('span', null, e.t), h('small', null, `${e.d}. gün`)),
    ]));
    const log = S.log.slice().reverse();
    S.seenPct = Math.max(S.seenPct || 0, pct);
    A.save();
    // The five buildings as a path: the ones built in colour, the standing one framed, the ones ahead as outlines with their mark.
    const st = P.stageOf(pct);
    const path = h('div', { class: 'stages' }, P.STAGES.map((s, i) => h('button', { class: 'stg' + (i < st ? ' done' : i === st ? ' on' : ''), type: 'button',
      'aria-label': `${s.name}: ` + (i < st ? 'kuruldu' : i === st ? 'şimdi bu' : `yüzde ${s.at} olunca`),
      onclick: () => toast(i < st ? `${s.name}: kuruldu.` : i === st ? `${s.name}: %${Math.round(P.within(pct) * 100)} bitti.` : `${s.name}: sarayın yüzde ${s.at} olunca yükselir.`) },
      h('img', { src: P.stagePic(i), alt: '', draggable: 'false' }), h('small', null, i > st ? '%' + s.at : s.name))));
    A.put(el,
      h('header', { class: 'ky-top bn-top' }, btn('Köy', () => A.go('palace'), 'small back'), h('h1', null, 'Zihin Sarayı'), h('span', { class: 'chip on' }, `${P.STAGES[st].name}: %${pct}`)),
      path,
      h('div', { class: 'rings' }, parts.filter((p) => RINGS[p.id]).map(ring)),
      // One grid for the rooms: each game's room carries its mastery stars and its seal, so the games are not shown twice.
      A.visit.panel(fresh),
      h('div', { class: 'row spread' }, h('h2', null, 'Kariyer defteri'), h('span', { class: 'chip', role: 'img', 'aria-label': `${S.w} galibiyet, ${S.l} yenilgi` }, A.icon('swords', 14), `${S.w}-${S.l}`)),
      log.length ? timeline(log.slice(0, 4)) : h('p', { class: 'muted' }, 'İlk maçınla ilk satır yazılır.'),
      log.length > 4 ? btn(`Tüm defter: ${log.length} satır`, () => A.sheet(h('h2', null, 'Kariyer defteri'), timeline(log.slice(0, 60))), 'small') : null);
    const at = arg && arg.at && document.getElementById(arg.at);
    if (at) el.scrollTop = Math.max(0, at.offsetTop - 70);
  };

  // The Saray tab is the village and nothing else: one ground, the palace in the middle of it, and what stands around it.
  A.screens.palace = (arg) => {
    const S = A.state, el = A.stage('palace'), K = A.village;
    const pct = C.percent(), st = P.stageOf(pct), fresh = new Set((arg && arg.fresh) || []), step = K.step();
    S.seenPct = Math.max(S.seenPct || 0, pct);
    const inside = () => A.go('keep');
    const scene = h('div', { class: 'scene' + (arg && arg.at ? '' : ' grow'), role: 'img' });
    P.paint(scene, pct, null); // the courtyard's buildings stand on their own plots here, not at the palace's feet
    A.visit.pins(scene);
    scene.addEventListener('click', inside);
    // Visits of the night that have not been looked at: a count on the palace, since that is where they are told.
    const news = A.visit.unseen();
    const palace = h('div', { class: 'ky-palace' }, scene,
      news.length ? h('span', { class: 'ky-bub ky-news', role: 'img', 'aria-label': `${news.length} yeni ziyaret` }, A.icon('seal', 18), h('b', null, news.length)) : null,
      h('button', { class: 'ky-tag', type: 'button', 'aria-label': `Zihin Sarayı, ${P.STAGES[st].name}: yüzde ${pct} kuruldu. Sarayın içini aç`, onclick: inside }, A.icon('castle', 18), h('b', null, '%' + pct)));
    // A visitor who left with wood last night: said once.
    const robbed = news.filter((x) => x.wood && !x.told);
    if (robbed.length) {
      robbed.forEach((x) => { x.told = true; });
      A.ctx.later(() => toast(`${robbed[0].by} korundan ${robbed.reduce((n, x) => n + x.wood, 0)} odun götürdü.`, 'need', h('span', { class: 'coin' }, A.pic('village/odun', 28))), 500);
    }
    A.save();
    A.put(el,
      h('header', { class: 'ky-top' }, h('h1', null, 'Saray'), h('div', { class: 'row' }, step >= 2 || S.stone ? A.yard.stoneChip() : null, step >= 1 ? K.tally() : null)),
      K.land(palace, A.yard.plots(fresh), fresh));
    // What was just built may stand further down, on league land: the screen goes to it.
    const made = [...fresh].map((k) => el.querySelector(`[data-k="${k}"]`)).find(Boolean);
    if (made) made.scrollIntoView({ block: 'nearest' });
  };
})();
