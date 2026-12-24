// SnapStudy hero: a real page of notes, then a brain, in grey dust.
//
// The bright points are the student's own ballpoint ink, taken pixel by pixel from a real page
// (assets/notes/03_cs_cpu_diagram.jpg → assets/notes/03_cs_ink.bin). The notebook's ruled lines and edge are
// grey dust around them. The ink lifts off, swirls and settles into a brain: bright points trace its folds,
// grey dust fills its surface. Then it flows back into the page. The cursor turns the object a little and
// lights the points near it; it never pushes them about.
//
// Falls back to the plain photo when WebGL is missing; reduced motion gets one still frame of the page.

import * as THREE from 'three';

const field = document.getElementById('hero-field');
const canvas = document.getElementById('hero-canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 760px)').matches;
const COUNT = phone ? 22000 : 44000;

// ---------- helpers ----------
function rng(seed) { // small deterministic random, so the brain looks the same every visit
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rand = rng(20261221);

// gradient noise in 3D, for the folds of the brain
const PERM = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
function grad(h, x, y, z) { const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
function noise(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(lerp(lerp(grad(PERM[AA] & 15, x, y, z), grad(PERM[BA] & 15, x - 1, y, z), u), lerp(grad(PERM[AB] & 15, x, y - 1, z), grad(PERM[BB] & 15, x - 1, y - 1, z), u), v),
    lerp(lerp(grad(PERM[AA + 1] & 15, x, y, z - 1), grad(PERM[BA + 1] & 15, x - 1, y, z - 1), u), lerp(grad(PERM[AB + 1] & 15, x, y - 1, z - 1), grad(PERM[BB + 1] & 15, x - 1, y - 1, z - 1), u), v), w);
}
function randDir() { const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a)]; }

// ---------- the brain ----------
// Axes: x across (left / right hemisphere), y up, z toward the forehead.
// One hemisphere's outer surface, as a point for a direction: an egg, flatter underneath, with the temporal
// lobe hanging low at the side and the frontal lobe rounder than the back.
function hemisphere(dx, dy, dz, h) {
  let x = dx * 0.5, y = dy * 0.62, z = dz * 0.92;
  if (dy < 0) y *= 0.62 + 0.25 * Math.max(0, dz);           // flatter base, deeper under the forehead
  y *= 1 + 0.1 * dz;                                         // taller at the front
  x *= 1 - 0.15 * Math.max(0, -dz);                          // narrower at the back
  // temporal lobe: a bulge low on the side, from the middle toward the front
  const t = Math.max(0, 1 - Math.hypot((dz - 0.2) / 0.55, (dy + 0.45) / 0.45));
  y -= 0.13 * t; x += h * 0.05 * t;
  if (dx * h < 0) x = dx * 0.06;                             // flat inner face along the midline
  return [x + h * 0.04, y, z];
}
// The Sylvian fissure: the deep groove that runs up and back, above the temporal lobe.
function inSylvian(y, z) {
  if (z < -0.35 || z > 0.55) return false;
  const lineY = -0.13 + (0.55 - z) * 0.32;
  return Math.abs(y - lineY) < 0.045;
}
// Fold lines (sulci): where a warped noise field crosses zero, giving winding, branching lines.
function foldValue(x, y, z) {
  const wx = x + 0.12 * noise(x * 3 + 5, y * 3, z * 3);
  const wy = y + 0.12 * noise(x * 3, y * 3 + 9, z * 3);
  return noise(wx * 6.4, wy * 6.4, z * 6.4);
}

function brainPoints(n) {
  const pos = new Float32Array(n * 3);
  const tone = new Float32Array(n); // 1 = a bright fold line, 0 = grey surface dust
  for (let i = 0; i < n; i++) {
    const pick = rand();
    let x = 0, y = 0, z = 0, bright = 0;
    if (pick < 0.84) {
      const wantFold = pick < 0.42;
      const h = rand() < 0.5 ? -1 : 1;
      for (let tries = 0; tries < 400; tries++) {
        const [dx, dy, dz] = randDir();
        if (dx * h < 0 && rand() > 0.08) continue;         // few points on the hidden inner face
        [x, y, z] = hemisphere(dx, dy, dz, h);
        if (dx * h > 0 && inSylvian(y, z)) continue;        // leave the fissure empty
        const f = Math.abs(foldValue(x * h, y, z));
        if (wantFold) { if (f > 0.08) continue; bright = 1; }
        else if (f < 0.07) continue;                         // dust stays on the ridges between folds
        break;
      }
      if (bright) { const len = Math.hypot(x, y, z) || 1; x -= (x / len) * 0.03; y -= (y / len) * 0.03; z -= (z / len) * 0.03; }
    } else if (pick < 0.95) {
      // cerebellum: tucked under the back, with fine horizontal stripes
      for (let tries = 0; tries < 200; tries++) {
        const [dx, dy, dz] = randDir();
        x = dx * 0.4; y = dy * 0.19 - 0.42; z = dz * 0.26 - 0.62;
        const stripe = Math.abs(Math.sin((y + 0.42) * 62 + dz * 1.5));
        bright = stripe < 0.25 ? 1 : 0;
        if (bright || rand() < 0.35) break;
      }
    } else {
      // brainstem: a short column leaning back from under the middle
      const a = rand() * Math.PI * 2, t = rand(), r = 0.085 + 0.02 * rand();
      x = Math.cos(a) * r; z = Math.sin(a) * r - 0.3 - t * 0.12; y = -0.32 - t * 0.5;
      bright = rand() < 0.35 ? 1 : 0;
    }
    // scatter: every point drifts off the surface a little, and a few drift well away, like dust
    const [jx, jy, jz] = randDir();
    const spread = rand() < 0.1 ? 0.08 + 0.22 * rand() : 0.045 * Math.pow(rand(), 1.5);
    x += jx * spread; y += jy * spread; z += jz * spread;
    const s = 1.42;
    pos[i * 3] = x * s; pos[i * 3 + 1] = y * s + 0.2; pos[i * 3 + 2] = z * s;
    tone[i] = bright;
  }
  return { pos, tone };
}

// ---------- the page: the real ink, on grey ruled lines ----------
async function pagePoints(n) {
  const buf = await (await fetch('assets/notes/03_cs_ink.bin')).arrayBuffer();
  const d = new Uint16Array(buf);
  const W = d[0], H = d[1], nInk = d[2];
  const ink = d.subarray(4, 4 + nInk * 2);
  const pos = new Float32Array(n * 3);
  const tone = new Float32Array(n);
  const scale = 3.6 / H;
  const left = 0.05 * W, right = 0.95 * W, top = 0.035 * H, bottom = 0.95 * H;
  const step = 47.5 * H / 1232, firstLine = 0.115 * H;
  const place = (i, px, py, t) => {
    const x = (px - W / 2) * scale, y = -(py - H / 2) * scale;
    pos[i * 3] = x; pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = -0.18 * (x / 1.2) * (x / 1.2) + (rand() - 0.5) * 0.015; // a gentle curl, like an open notebook
    tone[i] = t;
  };
  const nLines = Math.floor(n * 0.15), nEdge = Math.floor(n * 0.04), nMargin = Math.floor(n * 0.02), nPaper = Math.floor(n * 0.14);
  const nInkPts = n - nLines - nEdge - nMargin - nPaper;
  let i = 0;
  for (let k = 0; k < nInkPts; k++, i++) {
    // walk every pixel of the pen line once before doubling any, so no stroke has gaps
    const j = (k < nInk ? k : Math.floor(rand() * nInk)) * 2;
    place(i, ink[j] + (rand() - 0.5) * 0.6, ink[j + 1] + (rand() - 0.5) * 0.6, 1);
  }
  const rows = Math.floor((bottom - firstLine) / step) + 1;
  for (let k = 0; k < nLines; k++, i++) {
    const row = Math.floor(rand() * rows);
    place(i, left + rand() * (right - left), firstLine + row * step + (rand() - 0.5) * 1.2, 0.45);
  }
  for (let k = 0; k < nEdge; k++, i++) {
    const t = rand() * 2 * ((right - left) + (bottom - top)), w = right - left, hgt = bottom - top;
    let px, py;
    if (t < w) { px = left + t; py = top; } else if (t < w + hgt) { px = right; py = top + t - w; }
    else if (t < 2 * w + hgt) { px = right - (t - w - hgt); py = bottom; } else { px = left; py = bottom - (t - 2 * w - hgt); }
    place(i, px + (rand() - 0.5) * 2, py + (rand() - 0.5) * 2, 0.45);
  }
  // the margin line, a little in from the left edge
  for (let k = 0; k < nMargin; k++, i++) place(i, left + 0.09 * W + (rand() - 0.5) * 1.2, top + rand() * (bottom - top), 0.45);
  // the sheet itself: a faint even dust, so the page reads as paper
  const nBar = Math.floor(n * 0.035);
  for (; i < n - nBar; i++) place(i, left + rand() * (right - left), top + rand() * (bottom - top), 0);
  // the scanner bar: a crisp line, and a glow that trails above it (y here is the height above the bar)
  for (; i < n; i++) {
    const x = ((left - 0.01 * W) + rand() * (right - left + 0.02 * W) - W / 2) * scale;
    const above = rand() < 0.4 ? Math.abs(rand() - 0.5) * 0.008 : -Math.log(1 - rand() * 0.999) * 0.07;
    pos[i * 3] = x; pos[i * 3 + 1] = above; pos[i * 3 + 2] = -0.18 * (x / 1.2) * (x / 1.2) + 0.01;
    tone[i] = -1;
  }
  return { pos, tone };
}

// ---------- shaders ----------
const vertex = /* glsl */`
  uniform float uMix, uTime, uIntro, uSize, uRatio, uAspect, uLight, uScan;
  uniform vec2 uMouse;
  attribute vec3 aPage;
  attribute vec3 aBrain;
  attribute vec2 aTone;   // page tone, brain tone: 1 = bright line, 0 = grey dust
  attribute vec4 aRand;   // delay, size, phase, spare
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // each point leaves at its own moment, so the change sweeps through instead of snapping
    float t = clamp(uMix * 1.5 - aRand.x * 0.5, 0.0, 1.0);
    float e = t * t * (3.0 - 2.0 * t);
    float mid = sin(e * 3.14159);

    // the scanner: a few points (page tone -1) form a lime bar that rides down the page with the reading line;
    // their page y holds how far above the bar they glow
    float bar = step(aTone.x, -0.5);
    float pageTone = max(aTone.x, 0.0);
    float scanning = step(0.0, uScan);
    float scanY = (0.5 - uScan) * 3.6;
    vec3 pagePos = aPage;
    if (bar > 0.5) pagePos.y = scanY + aPage.y;

    vec3 pos = mix(pagePos, aBrain, e);

    // in between, the points swirl outward like a galaxy
    float ang = mid * (1.4 + aRand.z * 1.0);
    float ca = cos(ang), sa = sin(ang);
    pos.xz = mat2(ca, -sa, sa, ca) * pos.xz;
    pos += mid * 0.35 * vec3(sin(uTime * 0.6 + aRand.z * 12.0), cos(uTime * 0.5 + aRand.z * 9.0) * 0.6, sin(uTime * 0.4 + aRand.z * 7.0));

    // the first arrival: a small orb of light opens out
    float it = clamp(uIntro * 1.4 - aRand.x * 0.4, 0.0, 1.0);
    float ie = 1.0 - pow(1.0 - it, 3.0);
    vec3 orb = normalize(aBrain + 0.0001) * (0.16 + 0.1 * aRand.y);
    pos = mix(orb, pos, ie);

    // a slow shimmer, so the dust is never quite still
    pos += 0.006 * vec3(sin(uTime * 1.1 + aRand.z * 40.0), cos(uTime * 0.9 + aRand.z * 31.0), 0.0);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vec4 clip = projectionMatrix * mv;
    gl_Position = clip;

    // the cursor lights the points near it, like a torch over the page
    vec2 ndc = clip.xy / clip.w;
    float near = smoothstep(0.28, 0.0, length((ndc - uMouse) * vec2(uAspect, 1.0))) * uLight;

    // reading: ink at the bar flares lime; ink already read keeps a lime highlight; ink not yet read waits, dimmer
    float onPage = 1.0 - e;
    float dy = (aPage.y - scanY) / 3.6;                       // > 0: above the bar, already read
    float atBar = smoothstep(0.022, 0.0, abs(dy)) * pageTone * scanning;
    float read = step(0.0, dy) * pageTone * scanning;
    float waiting = (1.0 - step(0.0, dy)) * pageTone * scanning;
    float barVis = bar * scanning * smoothstep(1.0, 0.94, uScan) * onPage;
    float spark = 0.7 * step(0.98, aRand.w) * e * pow(0.5 + 0.5 * sin(uTime * 2.2 + aRand.z * 40.0), 8.0);

    float pageSize = mix(0.5 * (0.7 + 0.6 * aRand.y), 0.74, pageTone) * (1.0 + atBar * 0.15) + bar * 0.1;
    float brainSize = 0.42 + 0.68 * aRand.y;
    gl_PointSize = uSize * mix(pageSize, brainSize, e) * (1.0 + near * 0.35 + spark * 0.4) * uRatio / -mv.z;

    // colours. Page: paper-white ink on light-shade dust (#8ca2cf), lime accent (#a4f226) for the reading.
    // Brain: a mix of the brand's colours, so the thought looks alive.
    vec3 dust = vec3(0.549, 0.635, 0.812);
    vec3 ink = mix(vec3(0.86, 0.89, 0.94), vec3(0.95, 0.96, 0.97), aRand.w);
    vec3 lime = vec3(0.643, 0.949, 0.149);
    vec3 pageCol = mix(dust, ink, pageTone);
    pageCol = mix(pageCol, lime, clamp(atBar * 0.6 + read * 0.12 + bar, 0.0, 1.0));

    float pick = fract(aRand.z * 7.31);
    vec3 brainCol = vec3(0.549, 0.635, 0.812);                               // light shade
    if (pick > 0.30) brainCol = vec3(0.93, 0.95, 0.98);                        // paper white
    if (pick > 0.48) brainCol = vec3(0.31, 0.49, 1.0);                         // main blue, lifted
    if (pick > 0.66) brainCol = vec3(0.37, 0.88, 0.82);                        // teal
    if (pick > 0.79) brainCol = vec3(1.0, 0.5, 0.69);                         // pink
    if (pick > 0.91) brainCol = vec3(1.0, 0.82, 0.25);                        // yellow
    brainCol = mix(brainCol * 0.9, min(brainCol * 1.1 + 0.04, vec3(1.0)), aTone.y);
    brainCol = mix(dust, brainCol, 0.4);
    // ink that was read carries a little lime with it as it lifts off
    brainCol = mix(brainCol, lime, read * (1.0 - e) * 0.15);

    vec3 col = mix(pageCol, brainCol, e);
    col = mix(col, vec3(1.0), near * 0.5) + mid * 0.05;
    col = mix(col, lime, spark);
    vColor = col;

    float pageA = mix(0.28 * (0.65 + 0.35 * aRand.y), 1.0, pageTone * pageTone) * (1.0 - waiting * 0.15);
    float barA = barVis * mix(0.55, 0.0, clamp(aPage.y / 0.12, 0.0, 1.0));
    pageA = mix(pageA, barA, bar);
    float brainA = mix(0.4, 0.9, aTone.y) * (0.45 + 0.55 * aRand.w);
    vAlpha = mix(pageA, brainA, e) * ie * (1.0 + near * 0.8 + spark * 0.8);
  }
`;
const fragment = /* glsl */`
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.38, d) * min(vAlpha, 1.0);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

// ---------- build ----------
function supportsWebGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }

async function start() {
  if (!supportsWebGL()) { field.classList.add('no-gl'); return; }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  const ratio = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(ratio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0, 0, 7);

  const page = await pagePoints(COUNT);
  const brain = brainPoints(COUNT);
  const tones = new Float32Array(COUNT * 2);
  const rnd = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    tones[i * 2] = page.tone[i]; tones[i * 2 + 1] = brain.tone[i];
    rnd[i * 4] = rand(); rnd[i * 4 + 1] = rand(); rnd[i * 4 + 2] = rand(); rnd[i * 4 + 3] = rand();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(page.pos.slice(), 3));
  geo.setAttribute('aPage', new THREE.BufferAttribute(page.pos, 3));
  geo.setAttribute('aBrain', new THREE.BufferAttribute(brain.pos, 3));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 2));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);

  const uniforms = {
    uMix: { value: 0 }, uTime: { value: 0 }, uIntro: { value: reduce ? 1 : 0 },
    uSize: { value: phone ? 19 : 20 }, uRatio: { value: ratio }, uAspect: { value: 1 },
    uMouse: { value: new THREE.Vector2(9, 9) }, uLight: { value: 0 }, uScan: { value: -1 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending });
  const group = new THREE.Group();
  group.add(new THREE.Points(geo, mat));
  scene.add(group);

  // faint grey dust far behind, for depth
  const DUST = phone ? 500 : 1200;
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) { dpos[i * 3] = (rand() - 0.5) * 16; dpos[i * 3 + 1] = (rand() - 0.5) * 10; dpos[i * 3 + 2] = -2 - rand() * 8; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0x8ca2cf, size: 0.02, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // place the object beside the copy on wide screens, under it on phones
  function layout() {
    const w = field.clientWidth, h = field.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    uniforms.uAspect.value = w / h;
    if (w <= 760) { group.position.set(0.05, -1.25, 0); group.scale.setScalar(0.44); }
    else if (w <= 1100) { group.position.set(1.15, -0.1, 0); group.scale.setScalar(0.72); }
    else { group.position.set(1.55, -0.05, 0); group.scale.setScalar(0.92); }
    if (reduce) renderer.render(scene, camera);
  }
  layout();
  addEventListener('resize', layout);

  // cursor: the object turns gently toward it, and the points near it brighten
  const target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  let lightTarget = 0;
  const hero = field.closest('.hero');
  if (!reduce) {
    hero.addEventListener('pointermove', (e) => {
      const r = field.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      target.x = nx; target.y = ny; lightTarget = e.pointerType === 'mouse' ? 1 : 0;
    });
    hero.addEventListener('pointerleave', () => { target.x = 0; target.y = 0; lightTarget = 0; });
  }
  const mouse = uniforms.uMouse.value;

  // the cycle: page, then brain, then page again (seconds)
  const HOLD_PAGE = 4.5, TO_BRAIN = 3.2, HOLD_BRAIN = 6, TO_PAGE = 3.2;
  const CYCLE = HOLD_PAGE + TO_BRAIN + HOLD_BRAIN + TO_PAGE;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function mixAt(t) {
    t %= CYCLE;
    if (t < HOLD_PAGE) return 0;
    t -= HOLD_PAGE; if (t < TO_BRAIN) return ease(t / TO_BRAIN);
    t -= TO_BRAIN; if (t < HOLD_BRAIN) return 1;
    t -= HOLD_BRAIN; return 1 - ease(t / TO_PAGE);
  }

  const clock = new THREE.Clock();
  const INTRO = 2.4;
  // ?hero-t=<seconds> starts the cycle at a given moment (for screenshots)
  let running = false, elapsed = parseFloat(new URLSearchParams(location.search).get('hero-t')) || 0;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    const m = elapsed < INTRO ? 0 : mixAt(elapsed - INTRO);
    // the reading line: once per page hold, top to bottom
    const tp = elapsed < INTRO ? -1 : (elapsed - INTRO) % CYCLE;
    const sp = (tp - 0.5) / 3.6;
    uniforms.uScan.value = tp < 0 || sp < 0 || tp > HOLD_PAGE + TO_BRAIN ? -1 : 0.03 + Math.min(sp, 1) * 0.95;
    uniforms.uMix.value = m;
    uniforms.uTime.value = elapsed;
    uniforms.uIntro.value = Math.min(1, elapsed / INTRO);
    uniforms.uLight.value += (lightTarget - uniforms.uLight.value) * 0.06;
    mouse.x += (target.x - mouse.x) * 0.12; mouse.y += (target.y - mouse.y) * 0.12;

    look.x += (target.x - look.x) * 0.04; look.y += (target.y - look.y) * 0.04;
    // the page leans a little; the brain is seen from the side and sways slowly
    const sway = Math.sin(elapsed * 0.22) * 0.3;
    group.rotation.y = -0.18 * (1 - m) + (-1.42 + sway) * m + look.x * 0.18;
    group.rotation.x = 0.05 * (1 - m) + 0.12 * m - look.y * 0.12;
    group.rotation.z = -0.04 * (1 - m);
    dust.rotation.y = elapsed * 0.01 + look.x * 0.04;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  function play() { if (running || reduce) return; running = true; clock.getDelta(); requestAnimationFrame(frame); }
  function pause() { running = false; }

  if (reduce) {
    group.rotation.set(0.05, -0.18, -0.06); // one still frame: the page of ink
    renderer.render(scene, camera);
  } else {
    // only run while the first screen is on view and the tab is visible
    new IntersectionObserver(([en]) => (en.isIntersecting ? play() : pause()), { threshold: 0.02 }).observe(hero);
    document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
  }
  field.classList.add('is-live');
}

start().catch((err) => { console.warn('Hero particles could not start:', err); field.classList.add('no-gl'); });
