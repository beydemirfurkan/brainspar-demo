// Pieces every screen shares: icons, player crests, league badges, mastery stars. Signs (arrows, ticks, the clock) are drawn here;
// things (a house, a lock, stone, seals, cups, busts) are rendered pictures in img/: see PICS.
(function () {
  'use strict';
  const { h } = Lab.ui;
  const A = window.Arena;

  // Icons are one colour (whatever the text colour is) in two strengths: solid for the part that names the thing, soft for the rest.
  // CUT is the white used for a detail drawn on top of a solid part.
  const CUT = '#FFFFFF';
  const o = (w) => `stroke="currentColor" stroke-width="${w || 2}" stroke-linejoin="round" stroke-linecap="round"`;
  const line = (d, w) => `<path d="${d}" fill="none" ${o(w)}/>`;
  const solid = (d) => `<path d="${d}" fill="currentColor" ${o()}/>`;
  const soft = (d) => `<path d="${d}" fill="currentColor" fill-opacity=".2" ${o()}/>`;
  const cut = (d, w) => `<path d="${d}" fill="none" stroke="${CUT}" stroke-width="${w || 2.6}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const SHIELD = 'M16 3l11 4v8c0 7-4.5 11.5-11 14C9.5 26.5 5 22 5 15V7z';
  const SWORD = soft('M8.5 21.5L23 5h4v4L10.5 23.5z') + line('M6 17.5l8.5 8.5', 2.6) + line('M9.5 22.5L5 27', 3);
  const SPEAKER = solid('M5 12h5l7-6v20l-7-6H5z');

  const ICONS = {
    home: soft('M7 16.5l9-8 9 8V27H7z') + line('M3.5 15.5L16 4.5l12.5 11') + solid('M13.5 27v-5.5a2.5 2.5 0 0 1 5 0V27z'),
    trophy: line('M9 8H5c0 5 2 7.5 5.5 8M23 8h4c0 5-2 7.5-5.5 8') + solid('M8 5h16v6c0 5.5-3.5 9-8 9s-8-3.5-8-9z') + line('M16 20v4', 3) + solid('M10 24h12v4H10z') + cut('M12 8.5v3.5', 2),
    castle: soft('M11 16h10v12H11z') + soft('M4 12h7v16H4z') + soft('M21 12h7v16h-7z') + solid('M3 12l4.5-7.5L12 12z') + solid('M20 12l4.5-7.5L29 12z') + solid('M13.5 28v-5a2.5 2.5 0 0 1 5 0v5z'),
    tiles: [[4, 4, 1], [17, 4, 0.2], [4, 17, 0.2], [17, 17, 1]].map(([x, y, a]) => `<rect x="${x}" y="${y}" width="11" height="11" rx="3" fill="currentColor" fill-opacity="${a}" ${o()}/>`).join(''),
    shield: solid(SHIELD) + `<path d="M16 9.5l2 4.1 4.5.6-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.6z" fill="${CUT}"/>`,
    plaque: solid(SHIELD) + cut('M11 15.5l3.5 3.5 6.5-7'),
    seal: soft('M11 19l-3 10 8-4 8 4-3-10z') + `<circle cx="16" cy="13" r="10" fill="currentColor" ${o()}/><circle cx="16" cy="13" r="5.2" fill="none" stroke="${CUT}" stroke-width="2"/>`,
    flame: solid('M16 3c1 5 7 7 7 14a7 7 0 0 1-14 0c0-3 1.5-5 3-6 0 2 1 3 2 3 0-4 .5-7 2-11z') + `<path d="M16 18c1.2 1.6 2.4 2.4 2.4 4a2.4 2.4 0 0 1-4.8 0c0-1.6 1.2-2.4 2.4-4z" fill="${CUT}"/>`,
    star: solid('M16 3l3.9 8 8.8 1.2-6.4 6.2 1.6 8.7L16 23l-7.9 4.1 1.6-8.7-6.4-6.2L12.1 11z'),
    sound: SPEAKER + line('M21 11.5c2 2.5 2 6.5 0 9M24.5 8c4 4.5 4 11.5 0 16'),
    mute: SPEAKER + line('M21.5 12.5l7 7M28.5 12.5l-7 7'),
    calendar: (n) => `<rect x="4" y="6" width="24" height="22" rx="5" fill="currentColor" fill-opacity=".2" ${o()}/>` + solid('M4 13v-2a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v2z') + line('M11 3.5v5M21 3.5v5') +
      (n ? `<text x="16" y="24.5" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="11.5" fill="currentColor">${n}</text>` : ''),
    swords: SWORD + `<g transform="translate(32 0) scale(-1 1)">${SWORD}</g>`,
    lock: line('M10.5 14v-3.5a5.5 5.5 0 0 1 11 0V14', 2.6) + `<rect x="6" y="14" width="20" height="14" rx="4" fill="currentColor" ${o()}/><circle cx="16" cy="20" r="2.2" fill="${CUT}"/>` + cut('M16 21v3.5', 2.2),
    check: `<circle cx="16" cy="16" r="12" fill="currentColor" ${o()}/>` + cut('M10 16.5l4.5 4.5 8-9', 3.2),
    cross: `<circle cx="16" cy="16" r="12" fill="currentColor" ${o()}/>` + cut('M11 11l10 10M21 11L11 21', 3.2),
    stone: solid('M5 21l4-11 9-5 9 8-3 11-13 3z') + cut('M9 10l6 6 12-3M15 16l-4 11', 1.8),
    brick: soft('M4 9h24v14H4z') + line('M4 16h24M13 9v7M22 9v7M9 16v7M18 16v7', 1.6),
    more: solid('M5.5 16a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0z') + solid('M13.7 16a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0z') + solid('M21.9 16a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0z'),
    tower: soft('M9 12h14v16H9z') + solid('M7 5h4v3h3V5h4v3h3V5h4v7H7z') + solid('M14 28v-6a2 2 0 0 1 4 0v6z'),
    base: soft('M7 12h18v8H7z') + solid('M3 20h26v7H3z'),
    play: solid('M12 8.5v15L24 16z'),
    bolt: solid('M18 3L7 18h7l-2 11 13-16h-8z'),
    up: solid('M16 5l10 11h-6v11h-8V16H6z'),
    down: solid('M16 27L6 16h6V5h8v11h6z'),
    clock: `<circle cx="16" cy="17" r="11" fill="currentColor" fill-opacity=".2" ${o()}/>` + line('M16 11v6l4 3') + line('M12 4h8', 2.6),
  };

  // A rendered picture from img/, at a size.
  A.pic = (name, size) => h('img', { class: 'pic', src: `img/${name}.png`, alt: '', draggable: 'false', style: { width: size + 'px', height: size + 'px' } });
  // Icons that are objects and not signs are pictures.
  const PICS = { stone: 'ui/stone', seal: 'ui/seal', cup: 'ui/trophy', duel: 'ui/swords', cal: 'ui/calendar', letter: 'ui/letter', coin: 'ui/coin', ticket: 'ui/ticket', chest: 'ui/chest',
    // The things an icon names are rendered too, in the same navy and gold: only signs (arrows, ticks, the clock) stay drawn.
    home: 'ui/home', castle: 'ui/castle', tiles: 'ui/pad', trophy: 'ui/trophy', flame: 'ui/flame', lock: 'ui/lock', sound: 'ui/sound', mute: 'ui/mute',
    navhome: 'ui/nav-home', navcup: 'ui/nav-cup', navcastle: 'ui/nav-castle', navpad: 'ui/nav-pad', // the bottom menu's own gold set
    tower: 'ui/tower', brick: 'ui/gate', plaque: 'ui/shield', shield: 'ui/shield', clock: 'ui/clock', star: 'ui/star', play: 'ui/play',
    wood: 'village/odun' }; // the village's own things are in img/village
  // An icon by name; arg is for icons that carry a value (the calendar's day).
  A.icon = (name, size, arg) => {
    if (PICS[name]) return h('span', { class: 'ico pic i-' + name, style: { width: (size || 24) + 'px', height: (size || 24) + 'px' } }, A.pic(PICS[name], size || 24));
    const art = ICONS[name];
    return h('span', { class: 'ico i-' + name, style: { width: (size || 24) + 'px', height: (size || 24) + 'px' }, html: `<svg viewBox="0 0 32 32" aria-hidden="true">${typeof art === 'function' ? art(arg) : art || ''}</svg>` });
  };

  // A player's crest is a bust on that person's own colour: the league's ram for the player, and for anyone else
  // one of eleven animals, always the same one for the same name. The pictures are in img/busts.
  const HUES = ['#C8605F', '#C98A58', '#8577C6', '#B4658F', '#5E82C6', '#4F9A7A', '#B39A52'];
  const BUSTS = ['owl', 'fox', 'wolf', 'lion', 'bear', 'eagle', 'stag', 'bull', 'cat', 'horse', 'elephant'];
  const pickBy = (name, n, seed) => [...name].reduce((s, c) => (s * 31 + c.codePointAt(0)) >>> 0, seed) % n;
  const hue = (name) => HUES[pickBy(name, HUES.length, 7)];
  // A known name takes its bust from its place in the world list, so the animals are spread evenly; anyone else by their letters.
  const bustOf = (name) => { const i = A.league && A.league.names ? A.league.names.indexOf(name) : -1; return BUSTS[(i >= 0 ? i : pickBy(name, BUSTS.length, 13)) % BUSTS.length]; };
  A.crest = (name, size, me) => h('span', { class: 'crest' + (me ? ' me' : ''), 'aria-hidden': 'true', style: { '--s': size + 'px', '--c': me ? null : hue(name) } },
    name === '?' ? '?' : h('img', { src: `img/busts/${me ? 'ram' : bustOf(name)}.png`, alt: '', draggable: 'false' }));

  // A league's emblem (img/leagues): the ram on a shield in that league's metal, more ornate the higher the league.
  A.badge = (league, size) => h('span', { class: 'badge', style: { width: size + 'px', height: size + 'px' } }, A.pic('leagues/' + league, size));

  // Mastery as four stars (and a building's floors as two).
  A.pips = (done, total) => h('span', { class: 'tier', role: 'img', 'aria-label': `${done}/${total}` }, Array.from({ length: total }, (_, i) => h('i', { class: i < done ? 'on' : '' })));
  // A number with its icon, as in a game's top bar.
  A.count = (icon, value, label) => h('span', { class: 'tally', role: 'img', 'aria-label': `${label}: ${value}` }, A.icon(icon, 20), h('b', null, value));
  // The trophy on its disc.
  A.burst = (size, league) => h('div', { class: 'burst', style: { '--d': size + 'px' } }, A.trophy(Math.round(size * 0.86), A.LEAGUE_INK[league]));
})();
