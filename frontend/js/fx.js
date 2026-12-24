// SnapStudy: the shared effects. Every one draws only when something changes and then stops, so an idle page costs
// nothing; each keeps a plain version when WebGL is missing, and holds still under prefers-reduced-motion.
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- a full-canvas shader; null when it can't run ----
export function shader(canvas, body, scale = 1) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;out vec4 o;uniform vec2 size;uniform float px;${body}`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('SnapStudy effect:', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const at = {}, loc = (n) => (at[n] ??= gl.getUniformLocation(prog, n));
  return (values = {}) => {
    const px = Math.min(devicePixelRatio || 1, 1.5) * scale, w = Math.round(canvas.clientWidth * px), h = Math.round(canvas.clientHeight * px);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(loc('size'), canvas.clientWidth, canvas.clientHeight); gl.uniform1f(loc('px'), px);
    for (const [k, v] of Object.entries(values)) if (typeof v === 'number') gl.uniform1f(loc(k), v); else gl.uniform3fv(loc(k), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// runs step(seconds since start) every frame until it returns false; wake() starts it again
export function ticker(step) {
  let id = 0, from = 0;
  const loop = (t) => { from ||= t; id = step((t - from) / 1000) === false ? 0 : requestAnimationFrame(loop); };
  return () => { if (!id) { from = 0; id = requestAnimationFrame(loop); } };
}
export const seen = (el, fn, margin = '0px') => new IntersectionObserver((list) => fn(list.at(-1).isIntersecting), { rootMargin: margin }).observe(el);

// ---- the logo as an enamel pin: gold edge, glossy fill. It turns to face the pointer, and can be dragged round ----
export async function pin(host, { spin = true } = {}) {
  const T = await import('three');
  let gl;
  try { gl = new T.WebGLRenderer({ alpha: true, antialias: true }); } catch { return; }
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 1, 400), badge = new T.Group();
  cam.position.z = 112; scene.add(badge);

  // a small studio of light panels, only ever seen as reflections in the metal and the gloss
  const room = new T.Scene(), panel = (x, y, z, w, h, power) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power, power), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  room.background = new T.Color(0.32, 0.34, 0.42);
  panel(0, 9, 4, 12, 4, 7); panel(-9, 1, 5, 3, 10, 4); panel(9, -2, 5, 2, 9, 2.5); panel(0, -9, 2, 14, 3, 0.7);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(room, 0.03).texture; pm.dispose();
  const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-20, 40, 60); scene.add(sun);

  const gold = new T.MeshStandardMaterial({ color: 0xe2b04a, metalness: 1, roughness: 0.2 });
  const enamel = (c) => new T.MeshPhysicalMaterial({ color: c, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.75 });
  const slab = (w, h, r, depth, mat, bevel) => {
    const s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return new T.Mesh(new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 14 }), mat);
  };
  // the same shapes and colours as assets/logo-mark.svg (48 units square, y downwards)
  const plate = (cx, cy, w, h, r, z, colour, turn = 0) => {
    const g = new T.Group(), back = slab(w, h, r, 2.4, gold, 0.7), face = slab(w - 2.2, h - 2.2, Math.max(0.3, r - 1.1), 0.5, enamel(colour), 0.45);
    face.position.z = 2.75; g.add(back, face); g.position.set(cx - 24, 24 - cy, z); g.rotation.z = turn; badge.add(g);
  };
  plate(17, 24, 24, 32, 5, -4.4, 0xf28fb4, Math.PI / 15);
  plate(30, 24, 26, 34, 5, 0, 0x1746b0);
  const rule = (x, y, w, c) => { const m = slab(w, 3.4, 1.65, 0.5, enamel(c), 0.3); m.position.set(x + w / 2 - 24, 24 - y - 1.7, 3.6); badge.add(m); };
  rule(22.5, 15, 15, 0xf1f4f7); rule(22.5, 22.3, 10.5, 0xf1f4f7); rule(22.5, 29.6, 13, 0xf7c81e);

  const want = { x: 0.06, y: -0.22 }, now = { x: 0.06, y: -0.22 }, pace = { x: 0, y: 0 };
  let held = null, dragged = false;
  const size = () => { const n = host.clientWidth; if (n) { gl.setSize(n, n, false); wake(); } };
  // a spring: it settles, and then nothing is drawn until it is touched again
  const wake = ticker(() => {
    let moving = !!held;
    for (const k of ['x', 'y']) {
      if (!held) { pace[k] = (pace[k] + (want[k] - now[k]) * 0.03) * 0.9; now[k] += pace[k]; }
      if (Math.abs(pace[k]) > 0.0004 || Math.abs(want[k] - now[k]) > 0.002) moving = true;
    }
    badge.rotation.set(now.x, now.y, 0); gl.render(scene, cam);
    return moving;
  });
  const canvas = gl.domElement; canvas.className = 'pin-canvas'; canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas); new ResizeObserver(size).observe(host); size(); host.classList.add('has-pin');
  if (still) return;
  const area = host.closest('a') || host;
  if (spin) { let first = true; seen(host, (on) => { if (on && first) { first = false; now.y -= Math.PI * 2; wake(); } }); }
  area.addEventListener('pointermove', (e) => {
    if (held || e.pointerType === 'touch') return;
    const r = host.getBoundingClientRect();
    want.y = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / r.width)) * 0.6; want.x = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / r.height)) * 0.45; wake();
  });
  area.addEventListener('pointerleave', () => { want.x = 0.06; want.y = -0.22; wake(); });
  canvas.addEventListener('pointerdown', (e) => { held = { x: e.clientX, y: e.clientY }; dragged = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (Math.hypot(dx, dy) > 3) dragged = true;
    held = { x: e.clientX, y: e.clientY }; pace.y = dx * 0.012; pace.x = dy * 0.008; now.y += pace.y; now.x = Math.max(-0.9, Math.min(0.9, now.x + pace.x)); wake();
  });
  const drop = () => { if (!held) return; held = null; now.y = ((now.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; wake(); };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  area.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); dragged = false; } });
  area.addEventListener('dragstart', (e) => e.preventDefault());
}
