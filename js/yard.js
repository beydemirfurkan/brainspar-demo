// The courtyard: the part of the palace the player decides. Stone comes from league points, defended visits and seals taken;
// wood grows in the village's groves (js/village.js). A building asks for both, on a plot too small for all of them, so two
// players with the same record end up with different palaces.
// A building gives a choice in a match or on a visit and never time. Building is instant: only the groves keep a clock.
(function () {
  'use strict';
  const { h, btn, seeded } = Lab.ui;
  const A = window.Arena;
  const C = A.career;
  const Y = (A.yard = {});

  // A first floor costs more the more buildings already stand, so the first one comes within the first session and the third takes a while.
  Y.FIRST = [{ stone: 6, wood: 4 }, { stone: 12, wood: 8 }, { stone: 18, wood: 12 }];
  Y.SECOND = { stone: 25, wood: 15 }; // a second floor
  Y.PLOT = { stone: 40 };             // the third plot
  Y.PLOTS = 3;
  Y.GUEST = 3;       // friendly records a day that the guest hall pays for

  // need(S): what the second floor still asks for, or null. Every second floor is gated by something played, not bought.
  Y.KINDS = [
    { id: 'gozcu', name: 'Gözcü kulesi',
      floors: ['Günde bir kez, çıkan rakibi beğenmezsen başkasını ararsın.', 'Rakibinin en iyi oyunu senin maçına giremez.'],
      need: (S) => (S.peak >= 2 ? null : 'Altın ligine çık') },
    { id: 'kura', name: 'Kura odası',
      floors: ['Finalde hangi oyunun oynanacağını sen seçersin.', 'İlk rauntun oyununu da sen seçersin.'],
      need: () => (A.games.some((g) => C.tier(g.id) >= 3) ? null : 'Bir oyunda Usta ol') },
    { id: 'ulak', name: 'Ulak kapısı',
      floors: ['Günde bir mühür hakkın daha olur.', 'Günün ilk başarısız mühür denemesi hak yakmaz.'],
      need: (S) => (S.seals.taken.length >= 3 ? null : '3 mühür al') },
    { id: 'konuk', name: 'Konuk salonu',
      floors: [`Dostça denemede geçtiğin her rekor 1 taş (günde ${Y.GUEST}).`, 'Aldığın her mühür 2 yerine 4 taş.'],
      need: (S) => (Object.keys(S.h2h).length >= 5 ? null : '5 farklı rakiple karşılaş') },
  ];
  Y.kind = (id) => Y.KINDS.find((k) => k.id === id);

  // ---- State ----
  const yard = () => A.state.yard;
  const day = () => A.state.week + '.' + A.state.day;
  // The floor a kind stands at in a yard (the player's when none is given); 0 when it is not built.
  Y.of = (y, id) => { const s = y && y.slots.find((x) => x && x.k === id); return s ? s.f : 0; };
  Y.floor = (id) => Y.of(yard(), id);
  Y.floors = (y) => y.slots.reduce((n, x) => n + (x ? x.f : 0), 0);
  Y.earn = (n) => { A.state.stone += n; return n; };
  // A price is { stone, wood }; either may be left out. Every purchase goes through pay: nothing is taken unless all of it is there.
  Y.can = (c) => A.state.stone >= (c.stone || 0) && A.state.wood >= (c.wood || 0);
  Y.pay = (c) => { const S = A.state; if (!Y.can(c)) return false; S.stone -= c.stone || 0; S.wood -= c.wood || 0; return true; };
  Y.firstCost = () => Y.FIRST[Math.min(Y.FIRST.length - 1, yard().slots.filter(Boolean).length)];
  // Once-a-day things the yard allows: 'reroll' (another opponent), 'guest' (paid friendly records, counted).
  Y.used = (key) => { const u = yard().used; return u && u.day === day() ? u[key] || 0 : 0; };
  Y.use = (key) => { const y = yard(); if (!y.used || y.used.day !== day()) y.used = { day: day() }; y.used[key] = (y.used[key] || 0) + 1; };
  // Something to do here: an empty plot, and the stone and wood for a first floor.
  Y.canBuild = () => { const y = yard(); return Y.can(Y.firstCost()) && y.slots.slice(0, y.plots).some((x) => !x); };

  // A group member's yard, the same every time this week: stronger members have built more.
  Y.botYard = (row) => {
    const slots = [null, null, null];
    if (!row) return { plots: 2, slots };
    const S = A.state, lg = S.league, r = seeded([...(row.name + '#' + S.week)].reduce((x, c) => (x * 33 + c.codePointAt(0)) >>> 0, 5));
    const n = Math.min(3, Math.max(0, Math.round((row.mmr - A.league.centre(lg)) / 220 + 1 + r.float())) + (lg >= 2 ? 1 : 0));
    const kinds = Y.KINDS.map((k) => k.id);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r.float() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    for (let i = 0; i < n; i++) slots[i] = { k: kinds[i], f: r.float() < 0.25 + lg * 0.12 ? 2 : 1 };
    return { plots: n > 2 ? 3 : 2, slots };
  };

  // ---- The player's courtyard in the village: three plots standing on the ground; a building's detail is a sheet ----
  const art = (k, size) => A.pic('yard/' + k, size);
  // A price, part by part; a part is red while what is in hand does not cover it.
  const price = (Y.price = (c) => h('span', { class: 'cost' }, [['stone', 'stone'], ['wood', 'wood']].map(([k, icon]) =>
    (c[k] ? h('span', { class: A.state[k] < c[k] ? 'short' : null }, A.icon(icon, 18), h('b', null, c[k])) : null))));
  // The stone in hand; a touch says where stone comes from.
  const stoneChip = (Y.stoneChip = () => h('button', { class: 'tally stone', type: 'button', 'aria-label': `${A.state.stone} taş: nereden gelir?`, onclick: () => A.sheet(
    h('h2', null, 'Taş nereden gelir'),
    h('div', { class: 'stats earn' }, [['+1', 'her lig puanı'], ['+1', 'her savunma'], ['+2', 'her mühür']].map(([v, label]) => h('div', null, h('b', null, A.icon('stone', 20), v), h('span', null, label))))) },
    A.icon('stone', 22), h('b', null, A.state.stone)));
  const redraw = (slot) => A.go('palace', { fresh: ['avlu-' + slot], at: 'avlu' });
  Y.plots = (fresh) => {
    const S = A.state, y = yard();
    const detail = (s, i) => {
      const k = Y.kind(s.k), need = s.f < 2 ? k.need(S) : null;
      const raze = h('button', { class: 'linkish', type: 'button' }, 'Yık');
      raze.addEventListener('click', () => {
        const stone = Math.floor((s.p || 0) / 2), wood = Math.floor((s.q || 0) / 2); // half of what this building cost
        if (!raze.dataset.sure) { raze.dataset.sure = '1'; raze.textContent = `Emin misin? ${stone} taş` + (wood ? `, ${wood} odun` : '') + ' geri gelir'; return; }
        S.stone += stone; S.wood += wood; y.slots[i] = null; A.save(); redraw(i);
      });
      A.sheet(
        h('div', { class: 'bhead' }, art(s.k, 92), h('div', null, h('h2', null, k.name), A.pips(s.f, 2))),
        h('ol', { class: 'plain floors' }, k.floors.map((t, n) => h('li', { class: n < s.f ? 'on' : '' }, h('b', null, n + 1), h('span', null, t, n >= s.f && need ? h('small', null, `Önce: ${need}`) : null)))),
        h('div', { class: 'row spread' },
          s.f < 2 ? h('button', { class: 'btn primary' + (!need && !Y.can(Y.SECOND) ? ' cant' : ''), type: 'button', disabled: need ? '' : null,
            onclick: (e) => { if (!Y.pay(Y.SECOND)) return A.short(Y.SECOND, e.currentTarget); s.f = 2; s.p = (s.p || 0) + Y.SECOND.stone; s.q = (s.q || 0) + Y.SECOND.wood; A.save(); redraw(i); } },
            need ? 'Koşul eksik' : 'Kat çık', need ? null : price(Y.SECOND)) : h('span', { class: 'chip on' }, 'İki kat da kurulu'),
          raze));
    };
    return y.slots.map((s, i) => {
      if (i >= y.plots) {
        return h('button', { class: 'ky-obj ky-plot shut', type: 'button', 'aria-label': `Üçüncü parsel: ${Y.PLOT.stone} taş`,
          onclick: (e) => { if (!Y.pay(Y.PLOT)) return A.short(Y.PLOT, e.currentTarget); y.plots = 3; A.save(); redraw(i); } },
          h('span', { class: 'ky-spot' }, A.icon('lock', 26)), h('span', { class: 'ky-tag' }, price(Y.PLOT)));
      }
      if (!s) {
        const c = Y.firstCost();
        return h('button', { class: 'ky-obj ky-plot empty' + (Y.can(c) ? ' ready' : ''), type: 'button', 'aria-label': `Boş parsel: yapı seç, ${c.stone} taş ve ${c.wood} odun`, onclick: () => A.go('yardpick', i) },
          h('span', { class: 'ky-spot' }, h('i', null, '+')), h('span', { class: 'ky-tag' }, price(c)));
      }
      return h('button', { class: 'ky-obj ky-plot' + (fresh && fresh.has('avlu-' + i) ? ' new' : ''), type: 'button', 'aria-label': `${Y.kind(s.k).name}, ${s.f}. kat`, onclick: () => detail(s, i) },
        art(s.k, 78), A.pips(s.f, 2));
    });
  };

  // ---- Choosing what to build on a plot: five buildings as cards ----
  A.screens.yardpick = (slot) => {
    const S = A.state, y = yard(), el = A.stage(), cost = Y.firstCost();
    A.put(el,
      A.block('turn',
        h('div', { class: 'row spread' }, btn('Saray', () => A.go('palace', { at: 'avlu' }), 'small back'), h('div', { class: 'row' }, stoneChip(), A.village.tally())),
        h('h1', null, 'Yapı seç')),
      h('div', { class: 'kinds' }, Y.KINDS.map((k) => {
        const built = Y.floor(k.id) > 0, short = !Y.can(cost);
        return h('div', { class: 'kind' + (built ? ' built' : '') }, art(k.id, 88),
          h('strong', null, k.name),
          h('span', null, k.floors[0]),
          built ? h('em', null, 'Kurulu')
            : h('button', { class: 'btn small primary' + (short ? ' cant' : ''), type: 'button', 'aria-label': `${k.name} kur: ${cost.stone} taş ve ${cost.wood} odun` + (short ? ', yetmiyor' : ''),
              onclick: (e) => { if (y.slots[slot]) return; if (!Y.pay(cost)) return A.short(cost, e.currentTarget); y.slots[slot] = { k: k.id, f: 1, p: cost.stone, q: cost.wood }; C.note(`Avluya ${k.name} kuruldu.`); A.save(); A.go('palace', { fresh: ['avlu-' + slot], at: 'avlu' }); } },
            'Kur', price(cost)));
      })));
  };

  // What stands in somebody else's courtyard, for the visit page. A touch says what that building means when you meet its owner.
  Y.guestList = (y, best) => {
    const built = y.slots.filter(Boolean);
    if (!built.length) return h('p', { class: 'muted' }, 'Avlusu boş.');
    return h('div', { class: 'plots' }, built.map((s) => {
      const k = Y.kind(s.k), g = A.game(best);
      const mine = s.k === 'kura' && g ? `Sende Kura odası yoksa finali o seçer: ${g.name}.`
          : s.k === 'gozcu' ? 'Günde bir kez rakibini değiştirebilir.'
            : s.k === 'ulak' ? 'Günde bir mühür hakkı fazla.' : 'Dostça ziyaretlerinden taş kazanır.';
      return h('button', { class: 'plot', type: 'button', 'aria-label': `${k.name}, ${s.f}. kat. ${mine}`, onclick: () => Lab.ui.toast(mine) }, art(s.k, 76), h('strong', null, k.name), A.pips(s.f, 2));
    }));
  };
})();
