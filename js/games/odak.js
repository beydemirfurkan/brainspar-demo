// Odak: a gold circle drifts over the board. Keep a finger inside it and its ring fills; ten rings finish the round.
// Out of the circle the ring drains a little, so chasing it is the whole game. One move: press and follow.
(function () {
  'use strict';
  const { h, table, board } = Lab.ui;
  const A = window.Arena;
  const N = 10;

  A.addGame({
    id: 'odak', name: 'Odak', kind: 'race', steps: N, baseStep: 1.5,
    stepAt: (level) => 1.5 + level * 0.1,
    rule: 'Parmağını kayan dairenin içinde tut.',
    hint: 'Daire içindeyken halkası dolar, dışına çıkınca hızla boşalır. Her halkada daire küçülür ve hızlanır.',
    tip: 'Daireye yetişmeye değil, gideceği yere bak: parmağın onun önünde dursun.',
    twists: [{ at: 3, name: 'Sıçrayan daire', text: 'Her halka dolunca daire başka bir yere sıçrar.' }, { at: 6, name: 'Sahte daire', text: 'Bir gri daire de dolaşır; sadece altın daire sayılır.' }],
    make(level, rng, gl) {
      const lv = level || 0, r = () => rng.float() * 6.28;
      return {
        fill: 0.7 + lv * 0.04, speed: 0.95 + lv * 0.08, size: 0.36 - Math.min(0.06, lv * 0.01),
        hop: gl >= 3, decoy: gl >= 6,
        phase: [r(), r(), r(), r()], hops: Array.from({ length: N }, () => [0.2 + rng.float() * 0.6, 0.2 + rng.float() * 0.6]),
      };
    },
    practicePuzzle() { return { fill: 0.62, speed: 0.5, size: 0.48, need: 6, phase: [0, 1.2, 2.4, 0.7], hops: [] }; },
    mount(el, pz, api) {
      const t = table(el, { tall: true, stage: 'focus' });
      const need = pz.need || N;
      const field = h('div', { class: 'focusfield' });
      const ring = h('div', { class: 'focus' }, h('b', null, '0'));
      const fake = pz.decoy ? h('div', { class: 'focus fake' }) : null;
      const finger = h('i', { class: 'fingerdot' });
      field.append(...[fake, ring, finger].filter(Boolean));
      let rings = 0, part = 0, clock = 0, size = pz.size, speed = pz.speed, done = false;
      let fx = -1, fy = -1, held = false, inside = false, off = [0, 0];
      // Where the circle is at a moment: two slow waves per axis, so it wanders without a pattern to learn.
      // A third, quicker wave makes it swerve now and then, so following it is never a smooth glide.
      const path = (c, ph) => [
        0.5 + 0.3 * Math.sin(c * 0.9 + ph[0]) * Math.cos(c * 0.37 + ph[1]) + 0.12 * Math.sin(c * 2.3 + ph[2]),
        0.5 + 0.32 * Math.sin(c * 0.71 + ph[2]) * Math.cos(c * 0.29 + ph[3]) + 0.12 * Math.cos(c * 1.9 + ph[0]),
      ];
      let pos = [0.5, 0.5];
      const place = (node, p, s, W, H) => {
        const d = s * Math.min(W, H), x = Math.max(d / 2, Math.min(W - d / 2, p[0] * W)), y = Math.max(d / 2, Math.min(H - d / 2, p[1] * H));
        node.style.width = node.style.height = d + 'px';
        node.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px)`;
        return [x, y, d / 2];
      };
      const point = (e) => { const r = field.getBoundingClientRect(); fx = e.clientX - r.left; fy = e.clientY - r.top; finger.style.transform = `translate(${fx}px, ${fy}px)`; };
      field.addEventListener('pointerdown', (e) => { held = true; field.classList.add('held'); point(e); try { field.setPointerCapture(e.pointerId); } catch (_) {} });
      field.addEventListener('pointermove', (e) => { if (held) point(e); });
      const up = () => { held = false; field.classList.remove('held'); };
      field.addEventListener('pointerup', up);
      field.addEventListener('pointercancel', up);
      api.ctx.frame((dt) => {
        if (done) return;
        clock += dt * speed;
        const W = field.clientWidth, H = field.clientHeight;
        if (!W || !H) return;
        const p = path(clock, pz.phase);
        pos = [p[0] + off[0], p[1] + off[1]];
        const [cx, cy, cr] = place(ring, pos, size, W, H);
        if (fake) place(fake, path(clock * 1.15 + 3, pz.phase), size, W, H);
        const now = held && Math.hypot(fx - cx, fy - cy) <= cr;
        if (held && inside && !now) { api.miss(); t.note('Daireden çıktın', 'bad'); }
        inside = now;
        ring.classList.toggle('on', now);
        part = Math.max(0, part + (now ? dt / pz.fill : -dt * 0.9));
        if (part >= 1) {
          part = 0; rings++;
          ring.firstChild.textContent = rings;
          t.flash('good');
          if (rings >= need) { done = true; t.label(`Halka ${need}/${need}`); return api.done(); }
          api.step(rings);
          t.label(`Halka ${rings}/${need}`);
          size *= 0.95; speed *= 1.07;
          // Level 3: the circle jumps somewhere else and has to be found again.
          if (pz.hop) { const to = pz.hops[rings % pz.hops.length]; off = [to[0] - p[0], to[1] - p[1]]; ring.classList.remove('hop'); void ring.offsetWidth; ring.classList.add('hop'); }
        }
        ring.style.setProperty('--p', Math.round(part * 100) + '%');
      });
      // Off-path drift back: after a hop the offset melts away slowly, so the circle rejoins its wandering path.
      api.ctx.every(() => { off = [off[0] * 0.85, off[1] * 0.85]; }, 200);
      field.style.touchAction = 'none';
      t.label(`Halka 0/${need}`);
      t.board.append(field);
      t.say(pz.decoy ? 'Altın dairede kal, gri sayılmaz' : 'Parmağını dairenin içinde tut');
    },
    demo(el, ctx) {
      const field = h('div', { class: 'focusfield held' });
      const ring = h('div', { class: 'focus on' }, h('b', null, '0'));
      const finger = h('i', { class: 'fingerdot' });
      field.append(ring, finger);
      let c = 0, part = 0, n = 0, lag = [0.5, 0.5];
      ctx.frame((dt) => {
        c += dt * 0.6;
        const W = field.clientWidth, H = field.clientHeight;
        if (!W) return;
        const p = [0.5 + 0.3 * Math.sin(c * 1.3), 0.5 + 0.28 * Math.sin(c * 0.9 + 1)], d = 0.42 * Math.min(W, H);
        lag = [lag[0] + (p[0] - lag[0]) * Math.min(1, dt * 5), lag[1] + (p[1] - lag[1]) * Math.min(1, dt * 5)];
        ring.style.width = ring.style.height = d + 'px';
        ring.style.transform = `translate(${p[0] * W - d / 2}px, ${p[1] * H - d / 2}px)`;
        finger.style.transform = `translate(${lag[0] * W}px, ${lag[1] * H}px)`;
        part += dt / 0.9;
        if (part >= 1) { part = 0; n = (n + 1) % 10; ring.firstChild.textContent = n; }
        ring.style.setProperty('--p', Math.round(part * 100) + '%');
      });
      el.append(board(field));
      el.lastChild.classList.add('dark', 'st-focus');
    },
  });
})();
