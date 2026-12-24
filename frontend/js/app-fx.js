// SnapStudy app: the logo pin, the contour lines behind the notes list, and the shapes a student earns for right answers.
import { shader, ticker, pin, still } from './fx.js';

for (const el of document.querySelectorAll('[data-pin]')) pin(el).catch(() => {});

// ---- contour lines: they drift with the scroll and rest when it rests ----
const land = document.getElementById('land'), lines = land && shader(land, `uniform float t,top;
  vec2 k(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}
  float n(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(dot(k(i),f),dot(k(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(k(i+vec2(0,1)),f-vec2(0,1)),dot(k(i+1.),f-1.),u.x),u.y);}
  void main(){vec2 p=vec2(gl_FragCoord.x/px,size.y-gl_FragCoord.y/px+top)/430.;p+=.35*vec2(n(p*.8+t),n(p*.8-t+7.));
    float h=(n(p+vec2(t*.5,0))+.4*n(p*2.1-t*.3))*9.,w=fwidth(h);float l=1.-smoothstep(w*.4,w*1.5,abs(fract(h-.5)-.5));
    l*=1.-smoothstep(.25,.6,w);float a=l*.15;o=vec4(vec3(.114,.310,.722)*a,a);}`);
if (lines) {
  let ease = still ? 1 : 0;
  const on = () => document.body.dataset.screen === 'library';
  const wake = ticker((s) => {
    if (!on()) return false;
    if (ease < 1) ease = Math.min(1, s / 2.2);
    lines({ t: (1 - ease) ** 3 * -0.7 + (still ? 0 : scrollY * 0.0004), top: scrollY * 0.35 });
    return ease < 1;
  });
  wake();
  addEventListener('scroll', () => { if (on()) wake(); }, { passive: true });
  addEventListener('resize', wake);
  new MutationObserver(wake).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
}

// ---- one shape falls for every right answer; they can be picked up and thrown ----
let stop = null;
async function pile(host, count) {
  stop?.(); stop = null;
  if (still || !count) { host.hidden = true; return; }
  let M;
  try { M = (await import('https://cdn.jsdelivr.net/npm/matter-js@0.20.0/+esm')).default; } catch { host.hidden = true; return; }
  if (!host.isConnected) return;
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), W = host.clientWidth, H = host.clientHeight, px = Math.min(devicePixelRatio || 1, 2);
  canvas.width = W * px; canvas.height = H * px; c.scale(px, px); host.replaceChildren(canvas);
  const engine = M.Engine.create({ enableSleeping: true }), wall = (x, y, w, h) => M.Bodies.rectangle(x, y, w, h, { isStatic: true });
  M.Composite.add(engine.world, [wall(W / 2, H + 30, W + 200, 60), wall(-30, 0, 60, H * 6), wall(W + 30, 0, 60, H * 6)]);
  const COLOURS = ['#1d4fb8', '#f4a9c4', '#f7d84a', '#8fd8cf', '#b3c8f2'], n = Math.min(count, 24), r = Math.max(20, Math.min(34, W / 18)), shapes = [];
  const add = (i) => {
    const x = W * (0.15 + 0.7 * Math.random()), o = { restitution: 0.45, friction: 0.4, density: 0.002, angle: Math.random() * 2 - 1 }, kind = i % 4;
    const b = kind === 0 ? M.Bodies.rectangle(x, -r * 2, r * 1.6, r * 2.1, { ...o, chamfer: { radius: r * 0.35 } }) : kind === 1 ? M.Bodies.circle(x, -r * 2, r, o)
      : kind === 2 ? M.Bodies.polygon(x, -r * 2, 3, r * 1.25, { ...o, chamfer: { radius: r * 0.3 } }) : M.Bodies.circle(x, -r * 2, r * 1.02, o);
    shapes.push({ b, kind, colour: COLOURS[i % 5] }); M.Composite.add(engine.world, b);
  };
  const draw = () => {
    c.clearRect(0, 0, W, H);
    for (const { b, kind, colour } of shapes) {
      c.fillStyle = colour; c.beginPath();
      if (kind === 1) c.arc(b.position.x, b.position.y, r, 0, 7);
      else if (kind === 3) for (let k = 0; k < 6; k++) { const a = b.angle + k * Math.PI / 3, x = b.position.x + Math.cos(a) * r * 0.6, y = b.position.y + Math.sin(a) * r * 0.6; c.moveTo(x + r * 0.44, y); c.arc(x, y, r * 0.44, 0, 7); }
      else b.vertices.forEach((v, k) => (k ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
      c.fill();
      c.save(); c.translate(b.position.x, b.position.y);
      if (kind === 3) { c.beginPath(); c.arc(0, 0, r * 0.62, 0, 7); c.fill(); }
      c.rotate(b.angle); c.strokeStyle = colour === '#1d4fb8' ? '#fff' : '#13203f'; c.lineWidth = r * 0.17; c.lineCap = 'round';
      c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * r * 0.24, -r * 0.16); c.lineTo(s * r * 0.24, r * 0.14); } c.stroke(); c.restore();
    }
  };
  let made = 0, live = true, grab = null;
  const wake = ticker((s) => {
    if (!live || !host.isConnected) return false;
    while (made < n && s > made * 0.14) add(made++);
    M.Engine.update(engine, 1000 / 60); draw();
    return made < n || !!grab || shapes.some(({ b }) => !b.isSleeping);
  });
  const at = (e) => { const q = canvas.getBoundingClientRect(); return { x: e.clientX - q.left, y: e.clientY - q.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    const p = at(e), body = M.Query.point(shapes.map((s) => s.b), p)[0];
    if (!body) return;
    shapes.forEach(({ b }) => M.Sleeping.set(b, false)); canvas.setPointerCapture(e.pointerId);
    grab = M.Constraint.create({ pointA: p, bodyB: body, pointB: { x: p.x - body.position.x, y: p.y - body.position.y }, stiffness: 0.15, length: 0 });
    M.Composite.add(engine.world, grab); wake();
  });
  canvas.addEventListener('pointermove', (e) => { const p = at(e); if (grab) grab.pointA = p; else canvas.style.cursor = M.Query.point(shapes.map((s) => s.b), p).length ? 'grab' : ''; });
  const drop = () => { if (grab) { M.Composite.remove(engine.world, grab); grab = null; } };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  // a finger that lands on a shape moves the shape; anywhere else it scrolls the page
  canvas.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (M.Query.point(shapes.map((s) => s.b), at(t)).length) e.preventDefault(); }, { passive: false });
  stop = () => { live = false; M.Engine.clear(engine); };
  wake();
}
window.Fx = { pile };
