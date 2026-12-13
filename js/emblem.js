// The brand mark (a ram's head: "kafa kafaya") in two forms: a flat SVG, and the 3D trophy
// shaded as polished metal, in the metal of the player's league.
(function () {
  'use strict';
  const { h } = Lab.ui;
  const A = window.Arena;

  // One metal per league: Bronz, Gümüş, Altın, Elmas, Şampiyonlar.
  A.LEAGUE_INK = ['#C77B45', '#B4BCD2', '#F2B84B', '#58C6E8', '#9A7BF0'];
  // The game's own colour, the yellow of --block, stays the same in every league: a league shows in its emblem and trophy only.

  const MARK = '<g fill="none" stroke="currentColor" stroke-width="11">' +
    '<path d="M63 40C63 12 108 10 110 42C112 66 84 72 80 54C78 44 90 40 93 49"/>' +
    '<path d="M57 40C57 12 12 10 10 42C8 66 36 72 40 54C42 44 30 40 27 49"/></g>' +
    '<path fill="currentColor" d="M44 33H76L70 78L60 93L50 78Z"/>';
  const SVG = '<svg viewBox="0 0 120 100" aria-hidden="true">' + MARK + '</svg>';
  A.mark = (size) => h('span', { class: 'mark', style: { width: size + 'px', height: Math.round(size * 0.83) + 'px' }, html: SVG });
  // The same drawing as markup, for nesting inside a larger SVG (viewBox 0 0 120 100).
  A.markSvg = MARK;

  // Each game's own tint, so the nine read apart at a glance.
  const TILE = { sira: '#C9A2FF', hesap: '#F7A8C4', yon: '#4C9BF5', suru: '#5CCB7A', kule: '#2CC4C0', odak: '#F7C04A', oda: '#E9B97A', anahtar: '#8FA3E8', bardak: '#6CC49A', ritim: '#F28C7C', ayir: '#B8A2F0' };
  A.tint = (id) => TILE[id] || '#F2B84B';
  // A game's picture (img/games) on a ground of that game's tint.
  A.glyph = (id, size) => h('span', { class: 'glyph', style: { '--g': A.tint(id), '--s': size ? size + 'px' : null } },
    h('img', { src: `img/games/${id}.png`, alt: '', draggable: 'false' }));

  const VERT = `
    varying vec3 vN;
    void main() {
      vN = normalMatrix * normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  // Polished metal under one key light: a soft falloff into shade, a tight highlight, and a bright edge where the surface turns away.
  const FRAG = `
    precision highp float;
    uniform vec3 uBase;
    varying vec3 vN;
    void main() {
      vec3 n = normalize(vN);
      vec3 key = normalize(vec3(0.45, 0.75, 0.6));
      vec3 col = mix(uBase * vec3(0.24, 0.22, 0.32), uBase, smoothstep(-0.4, 0.85, dot(n, key)));
      col += vec3(1.0, 0.97, 0.9) * pow(max(dot(n, normalize(key + vec3(0.0, 0.0, 1.0))), 0.0), 38.0) * 0.8;
      col += uBase * smoothstep(0.5, 0.9, dot(n, normalize(vec3(-0.8, 0.1, 0.45)))) * 0.22;
      float edge = pow(1.0 - max(n.z, 0.0), 3.0);
      gl_FragColor = vec4(mix(col, mix(uBase, vec3(1.0), 0.6), edge * 0.5), 1.0);
    }`;

  let loading = null, rig = null;
  function load() {
    if (loading) return loading;
    loading = Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]).then(([T, G]) => new Promise((ok, fail) => {
      const bin = atob(window.BS_GLB);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      new G.GLTFLoader().parse(bytes.buffer, '', (gltf) => {
        let geo = null;
        gltf.scene.traverse((o) => { if (o.isMesh && !geo) geo = o.geometry; });
        if (!geo) return fail(new Error('model has no mesh'));
        geo.center();
        geo.computeBoundingSphere();
        ok(build(T, geo));
      }, fail);
    }));
    return loading;
  }

  // One renderer and one canvas, moved to whichever trophy is on screen.
  function build(T, geo) {
    T.ColorManagement.enabled = false; // the shader writes the palette's sRGB values as they are
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 0.05, 4.1);
    const scale = 1 / geo.boundingSphere.radius;
    const mat = new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uBase: { value: new T.Color('#F2B84B') } },
    });
    const group = new T.Group();
    group.add(new T.Mesh(geo, mat));
    group.scale.setScalar(scale);
    scene.add(group);
    const canvas = renderer.domElement;

    // It sways around its best side instead of spinning, so it never shows its back for long.
    let dragging = false, lastX = 0, turn = 0, t = 0;
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (dragging) { turn += (e.clientX - lastX) * 0.012; lastX = e.clientX; } });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('pointercancel', () => { dragging = false; });

    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let running = false;
    const frame = () => {
      if (!canvas.isConnected) { running = false; return; }
      if (!calm) t += 0.016;
      if (!dragging) turn *= 0.97; // eases back after a drag
      group.rotation.y = -0.5 + Math.sin(t * 0.7) * 0.5 + turn;
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    };
    return {
      show(host, size, ink) {
        renderer.setSize(size, size);
        mat.uniforms.uBase.value.set(ink);
        group.rotation.x = 0.08;
        turn = 0;
        host.replaceChildren(canvas);
        if (!running) { running = true; requestAnimationFrame(frame); }
      },
    };
  }

  // The trophy at a given size and league metal. Shows the flat mark at once, then swaps in the 3D one when it is ready.
  A.trophy = (size, ink) => {
    const host = h('div', { class: 'trophy', style: { width: size + 'px', height: size + 'px', color: ink } }, A.mark(Math.round(size * 0.72)));
    if (!window.BS_GLB || !window.WebGLRenderingContext) return host;
    const ready = rig ? Promise.resolve(rig) : load().then((r) => (rig = r));
    ready.then((r) => {
      // The screen may have changed while the model loaded; wait a tick for the host to be attached.
      requestAnimationFrame(() => { if (host.isConnected) r.show(host, size, ink); });
    }).catch(() => { /* offline or WebGL unavailable: the flat mark stays */ });
    return host;
  };
})();
