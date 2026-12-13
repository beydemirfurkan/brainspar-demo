// Match rights and the shop. Five league matches a day are free. Three more can be opened each day,
// by watching a short video, with coins, or with Plus, which opens them for good. Eight a day is the ceiling
// for everybody, so money buys time and not league points. Practice and the daily puzzle stay free.
// Prototype: no payment is taken, the video is a stand-in and prices are examples.
(function () {
  'use strict';
  const { h, btn, toast } = Lab.ui;
  const A = window.Arena;
  const P = (A.shop = {});
  A.EXTRA = 3; // matches a day that a video, coins or Plus can open, on top of A.DAILY
  // While the game is in testing there is no real shop: testers open five more matches for free, past the ceiling.
  // Set to false for release.
  A.TEST = true;
  P.TEST_MORE = 5;
  P.MATCH = 10; // coins for one extra match
  P.AD = 5; // seconds of the stand-in video
  const PACKS = [{ n: 100, price: '₺29,99' }, { n: 550, price: '₺129,99', tag: 'En çok alınan' }, { n: 1200, price: '₺249,99', tag: '%20 fazla' }];
  const PLUS = '₺79,99';
  const STONE = { n: 50, cost: 30 };

  // Today's league matches: the free ones and those opened today.
  A.allow = () => { const S = A.state; return A.DAILY + (S.plus ? A.EXTRA : Math.min(A.EXTRA, S.extra || 0)) + (A.TEST ? S.bonus || 0 : 0); };
  P.left = () => Math.max(0, A.allow() - A.state.today);
  P.canOpen = () => !A.state.plus && (A.state.extra || 0) < A.EXTRA;
  const open = (how) => {
    const S = A.state;
    S.extra = (S.extra || 0) + 1;
    A.save();
    toast(how === 'ad' ? 'Bir maç daha açıldı.' : `${P.MATCH} jetonla bir maç açıldı.`, 'good');
  };

  // A row of tickets, used ones hollow.
  const tickets = (P.tickets = (size) => {
    const S = A.state, all = Math.min(12, Math.max(A.DAILY + A.EXTRA, A.allow()));
    if (all > 8) size = Math.min(size || 30, 24);
    return h('div', { class: 'tickets', role: 'img', 'aria-label': `Bugün ${S.today}/${A.allow()} maç oynandı` },
      Array.from({ length: all }, (_, i) => h('span', { class: i < S.today ? 'used' : i < A.allow() ? 'free' : 'shut' }, A.icon('ticket', size || 30))));
  });

  // The day's matches are over. The sheet says so with a picture, then offers what opens one more:
  // two cards side by side (a video, coins), and below them the shop and free practice.
  P.out = () => {
    const S = A.state;
    const can = P.canOpen(), coins = S.jeton || 0, more = A.EXTRA - (S.extra || 0);
    const card = (cls, icon, title, sub, fn) => h('button', { class: 'opencard ' + cls, type: 'button', onclick: fn },
      h('span', { class: 'oi' }, icon), h('strong', null, title), h('span', { class: 'chip ink' }, '+1 maç'), sub ? h('small', null, sub) : null);
    const layer = A.sheet(
      h('div', { class: 'outhero' },
        h('img', { src: 'img/ui/ticket.png', alt: '', draggable: 'false' }),
        h('h2', null, 'Bugünkü maçların bitti'),
        h('p', null, `Bugün ${S.today} maç oynadın. Yarın ${A.DAILY} maç yeniden dolar.`),
        tickets(18)),
      A.TEST ? h('div', { class: 'testmore' },
        h('span', { class: 'chip' }, 'Test sürümü'),
        btn(`${P.TEST_MORE} maç daha aç`, () => { S.bonus = (S.bonus || 0) + P.TEST_MORE; A.save(); layer.remove(); A.startMatch(); }, 'primary xl'),
        h('small', null, 'Mağaza açılınca aşağıdakiler gerçek olur.')) : null,
      can ? h('div', { class: 'opens2' },
        h('small', { class: 'opencap' }, `Bugün ${more} maç daha açabilirsin`),
        h('div', { class: 'opencards' },
          card('video' + (A.TEST ? '' : ' main'), A.icon('play', 26), 'Video izle', `${P.AD} saniye`, () => { layer.remove(); P.ad(() => { open('ad'); A.startMatch(); }); }),
          card('coin' + (coins < P.MATCH ? ' short' : ''), A.icon('coin', 30), `${P.MATCH} jeton`, coins < P.MATCH ? 'Jetonun yetmiyor' : `${coins} jetonun var`, () => {
            layer.remove();
            if (coins < P.MATCH) return A.go('shop');
            S.jeton -= P.MATCH; open('coin'); A.startMatch();
          }))) :
        h('p', { class: 'muted center-text' }, `Günde en fazla ${A.DAILY + A.EXTRA} lig maçı oynanır. Böylece kimse parayla öne geçemez.`),
      h('div', { class: 'duo' },
        btn([A.icon('coin', 18), ' Mağaza'], () => { layer.remove(); A.go('shop'); }),
        btn('Alıştırma oyna', () => { layer.remove(); A.go('games'); })));
    layer.classList.add('outsheet');
  };

  // The stand-in video: a countdown, then the reward. Closing it early gives nothing.
  P.ad = (done) => {
    let t = P.AD;
    const num = h('b', null, String(t)), ring = h('i', { class: 'adring', style: { '--p': 0 } });
    const take = btn('Ödülü al', () => { layer.remove(); done(); }, 'primary xl');
    take.disabled = true;
    const layer = h('div', { class: 'overlay adlayer' },
      h('div', { class: 'adbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Reklam' },
        h('button', { class: 'round x', type: 'button', 'aria-label': 'Kapat, ödülsüz', onclick: () => layer.remove() }, A.icon('cross', 24)),
        h('small', null, 'Reklam'),
        h('div', { class: 'adscreen' }, A.icon('play', 64), h('span', null, 'Prototip: burada kısa bir video reklam oynar.')),
        h('div', { class: 'adtime' }, ring, num),
        take));
    document.getElementById('phone').append(layer);
    const tick = () => {
      if (!layer.isConnected) return;
      t--;
      num.textContent = t > 0 ? String(t) : '✓';
      ring.style.setProperty('--p', Math.round((100 * (P.AD - t)) / P.AD));
      if (t > 0) A.ctx.later(tick, 1000); else take.disabled = false;
    };
    A.ctx.later(tick, 1000);
  };

  // Every purchase is asked once more before it happens.
  const sure = (title, text, yes, fn) => {
    const layer = A.sheet(h('h2', null, title), h('p', null, text),
      h('div', { class: 'col' }, btn(yes, () => { layer.remove(); fn(); }, 'primary xl'), btn('Vazgeç', () => layer.remove())));
  };
  const fake = 'Prototip: ödeme alınmaz.';

  A.screens.shop = () => {
    const S = A.state, el = A.stage('home');
    const coins = h('span', { class: 'tally coin' }, A.icon('coin', 22), h('b', null, String(S.jeton || 0)));
    const plus = S.plus ?
      h('div', { class: 'plus on' },
        h('strong', null, 'Plus açık'),
        h('p', null, `Her gün ${A.DAILY + A.EXTRA} lig maçı, video izlemeden.`),
        btn('Plus’ı kapat', () => sure('Plus kapansın mı?', 'Yarından sonra günde yine 5 maç ücretsiz olur.', 'Kapat', () => { S.plus = false; A.save(); A.go('shop'); }), 'small')) :
      h('button', { class: 'plus', type: 'button', onclick: () => sure('Plus’a geç', `Aylık ${PLUS}. ${fake}`, 'Plus’a geç', () => { S.plus = true; A.save(); toast('Plus açıldı: bugün 3 maç daha.', 'good'); A.go('shop'); }) },
        h('strong', null, A.icon('star', 22), ' Brainspar Plus'),
        h('div', { class: 'perks' },
          h('span', null, A.icon('ticket', 34), h('b', null, `+${A.EXTRA}`), h('small', null, 'maç her gün')),
          h('span', null, A.icon('play', 30), h('b', null, '0'), h('small', null, 'reklam'))),
        h('div', { class: 'cta' }, h('span', null, h('small', null, 'Aylık'), PLUS), h('em', null, 'Plus’a geç')));
    const pack = (p, i) => h('button', { class: 'pack', type: 'button', onclick: () => sure(`${p.n} jeton`, `${p.price}. ${fake}`, 'Satın al', () => { S.jeton = (S.jeton || 0) + p.n; A.save(); toast(`${p.n} jeton eklendi.`, 'good'); A.go('shop'); }) },
      p.tag ? h('i', null, p.tag) : null,
      h('span', { class: 'stack' }, Array.from({ length: i + 1 }, () => A.icon('coin', 46))),
      h('b', null, String(p.n)), h('span', { class: 'price' }, p.price));
    // Things coins buy: a tile each, the price as its button.
    const spend = (icon, label, note, cost, ok, fn) => h('button', { class: 'spend', type: 'button', disabled: !ok, onclick: fn },
      A.icon(icon, 52), h('strong', null, label), h('small', null, note), h('span', { class: 'price coinp' }, A.icon('coin', 18), String(cost)));
    const left = P.left();
    A.put(el,
      A.block('shop',
        h('div', { class: 'top' }, btn('Ana', () => A.go('home'), 'small back'), h('h1', null, 'Mağaza'), coins),
        h('div', { class: 'today' }, h('span', null, left ? `Bugün ${left} maçın kaldı` : 'Bugünkü maçların bitti'), tickets()),
        plus),
      h('h2', { class: 'shelf' }, 'Jeton'),
      h('div', { class: 'packs' }, PACKS.map(pack)),
      h('h2', { class: 'shelf' }, 'Jetonla al'),
      h('div', { class: 'spends' },
        spend('ticket', '1 maç daha', P.canOpen() ? 'Bugün, videosuz' : 'Bugünkü sınır doldu', P.MATCH, P.canOpen() && (S.jeton || 0) >= P.MATCH, () => sure('1 maç aç', `${P.MATCH} jeton harcanır.`, 'Aç', () => { S.jeton -= P.MATCH; open('coin'); A.go('shop'); })),
        spend('stone', `${STONE.n} taş`, 'Sarayın avlusu için', STONE.cost, (S.jeton || 0) >= STONE.cost, () => sure(`${STONE.n} taş`, `${STONE.cost} jeton harcanır.`, 'Al', () => { S.jeton -= STONE.cost; S.stone += STONE.n; A.save(); toast(`${STONE.n} taş eklendi.`, 'good'); A.go('shop'); }))),
      h('p', { class: 'muted small' }, `${fake} Fiyatlar örnektir.`));
  };
})();
