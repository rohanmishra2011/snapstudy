// SnapStudy "How it works": a flowchart drawn in ballpoint-blue dust on paper, with a galaxy stream flowing through it.
//
// Scroll drives the story (the section is tall; its stage sticks to the screen):
//   1. a page of notes and a document gather out of the dust,
//   2. a twisting stream carries them into the Patram vision model, which spins up,
//   3. one stream carries what it read into the student's knowledge base,
//   4. three streams flow out of the knowledge base into revision notes, flashcards and a quiz.
// The streams never stop flowing; the cursor gently pulls the dust toward it and tilts the chart.
// Without WebGL the steps show as a plain list; reduced motion gets the finished chart, still.

import * as THREE from 'three';

const section = document.getElementById('how');
const canvas = document.getElementById('flow-canvas');
if (section && canvas) start().catch((err) => { console.warn('How-it-works scene could not start:', err); });

async function start() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { const c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) return; } catch { return; }
  section.classList.add('is-live');
  if (reduce) section.classList.add('is-still');

  const small = matchMedia('(max-width: 760px)').matches;
  let s = 977; const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- the six nodes, drawn on a small canvas and turned into points ----------
  // white = a pen stroke, grey = faint detail
  const N_NOTES = 0, N_DOC = 1, N_PATRAM = 2, N_REV = 3, N_CARDS = 4, N_QUIZ = 5, N_KB = 6;
  const inkBuf = await (await fetch('assets/notes/03_cs_ink.bin')).arrayBuffer();
  const ink = new Uint16Array(inkBuf);
  const S = 200;
  const DIM = '#787878', BRIGHT = '#ffffff';
  const draw = {
    [N_NOTES](g) {
      const W = ink[0], H = ink[1], n = ink[2];
      const x0 = 34, y0 = 10, w = 132, h = 180;
      g.strokeStyle = DIM; g.lineWidth = 3; g.strokeRect(x0, y0, w, h);
      g.lineWidth = 1.5; for (let y = y0 + 18; y < y0 + h - 4; y += 11) { g.beginPath(); g.moveTo(x0 + 4, y); g.lineTo(x0 + w - 4, y); g.stroke(); }
      g.fillStyle = BRIGHT;
      for (let k = 0; k < n; k += 2) { const px = ink[4 + k * 2], py = ink[5 + k * 2]; g.fillRect(x0 + (px / W) * w, y0 + (py / H) * h, 2.4, 2.4); }
    },
    [N_DOC](g) {
      g.strokeStyle = BRIGHT; g.lineWidth = 4; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(40, 10); g.lineTo(128, 10); g.lineTo(160, 42); g.lineTo(160, 190); g.lineTo(40, 190); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(128, 10); g.lineTo(128, 42); g.lineTo(160, 42); g.stroke();
      g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(60, 50); g.lineTo(108, 50); g.stroke();
      g.strokeStyle = DIM; g.lineWidth = 5;
      [[60, 140], [60, 130], [60, 142], [60, 112], [60, 138], [60, 124], [60, 96]].forEach(([a, b], k) => { g.beginPath(); g.moveTo(a, 78 + k * 16); g.lineTo(b, 78 + k * 16); g.stroke(); });
    },
    [N_REV](g) {
      g.strokeStyle = BRIGHT; g.lineWidth = 4; g.strokeRect(36, 12, 128, 176);
      g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(56, 42); g.lineTo(120, 42); g.stroke();
      for (let k = 0; k < 5; k++) {
        const y = 74 + k * 24;
        g.fillStyle = BRIGHT; g.beginPath(); g.arc(60, y, 4.5, 0, 7); g.fill();
        g.strokeStyle = DIM; g.lineWidth = 5; g.beginPath(); g.moveTo(74, y); g.lineTo(74 + [70, 56, 66, 44, 60][k], y); g.stroke();
      }
    },
    [N_CARDS](g) {
      const card = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 12); g.stroke(); };
      g.lineWidth = 4; g.strokeStyle = DIM; card(62, 26, 118, 86);
      g.strokeStyle = BRIGHT; g.fillStyle = '#000'; g.beginPath(); g.roundRect(22, 66, 128, 96, 12); g.fill(); card(22, 66, 128, 96);
      g.fillStyle = BRIGHT; g.font = '700 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 86, 116);
    },
    [N_KB](g) {
      const cx = 100, rx = 62, ry = 17, top = 34, layers = [34, 82, 130];
      g.strokeStyle = BRIGHT; g.lineWidth = 4;
      g.beginPath(); g.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2); g.stroke();
      layers.slice(1).forEach((y) => { g.beginPath(); g.ellipse(cx, y, rx, ry, 0, 0, Math.PI); g.stroke(); });
      g.beginPath(); g.ellipse(cx, 172, rx, ry, 0, 0, Math.PI); g.stroke();
      g.beginPath(); g.moveTo(cx - rx, top); g.lineTo(cx - rx, 172); g.moveTo(cx + rx, top); g.lineTo(cx + rx, 172); g.stroke();
      // a little web of linked facts on the top face
      const dots = [[78, 30], [100, 38], [124, 30], [92, 24], [112, 26]];
      g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath();
      [[0, 1], [1, 2], [0, 3], [3, 4], [4, 2], [1, 4]].forEach(([a, b]) => { g.moveTo(...dots[a]); g.lineTo(...dots[b]); }); g.stroke();
      g.fillStyle = BRIGHT; dots.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); });
    },
    [N_QUIZ](g) {
      for (let k = 0; k < 4; k++) {
        const y = 40 + k * 40, right = k === 1;
        g.lineWidth = 4; g.strokeStyle = BRIGHT; g.beginPath(); g.arc(46, y, 11, 0, 7); g.stroke();
        if (right) { g.fillStyle = BRIGHT; g.beginPath(); g.arc(46, y, 6, 0, 7); g.fill(); }
        g.strokeStyle = DIM; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(70, y); g.lineTo(70 + [92, 70, 84, 60][k], y); g.stroke();
      }
    },
  };
  function sample(node, count) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    draw[node](g);
    const d = g.getImageData(0, 0, S, S).data, px = [];
    for (let i = 0; i < S * S; i++) { const r = d[i * 4], gg = d[i * 4 + 1]; if (gg > 60) px.push(i, gg > 200 && r < 80 ? 2 : r > 200 ? 1 : 0.42); }
    const out = [];
    for (let k = 0; k < count; k++) {
      const j = Math.floor(rand() * (px.length / 2)) * 2, i = px[j];
      out.push(((i % S) + rand() - 0.5) / S - 0.5, 0.5 - (Math.floor(i / S) + rand() - 0.5) / S, (rand() - 0.5) * 0.03, px[j + 1]);
    }
    return out;
  }
  function patramPoints(count) { // a tilted ring around a small orb, with a faint halo
    const out = [];
    for (let k = 0; k < count; k++) {
      const r = rand(), a = rand() * Math.PI * 2;
      if (r < 0.55) { const b = rand() * Math.PI * 2, R = 0.4 + 0.03 * Math.cos(b); out.push(Math.cos(a) * R, 0.03 * Math.sin(b), Math.sin(a) * R, 1); }
      else if (r < 0.85) { const u = rand() * 2 - 1, q = Math.sqrt(1 - u * u), R = 0.17; out.push(q * Math.cos(a) * R, u * R, q * Math.sin(a) * R, 1); }
      else { const R = 0.22 + rand() * 0.38; out.push(Math.cos(a) * R, (rand() - 0.5) * 0.06, Math.sin(a) * R, 0.42); }
    }
    return out;
  }

  const PER_NODE = small ? 900 : 1700;
  const nodeData = [];
  for (let n = 0; n < 7; n++) {
    const pts = n === N_PATRAM ? patramPoints(Math.round(PER_NODE * 1.3)) : sample(n, PER_NODE);
    for (let k = 0; k < pts.length; k += 4) nodeData.push(pts[k], pts[k + 1], pts[k + 2], pts[k + 3], n);
  }
  const nCount = nodeData.length / 5;
  const nLocal = new Float32Array(nCount * 3), nTone = new Float32Array(nCount), nNode = new Float32Array(nCount), nRand = new Float32Array(nCount * 4);
  for (let i = 0; i < nCount; i++) {
    nLocal.set([nodeData[i * 5], nodeData[i * 5 + 1], nodeData[i * 5 + 2]], i * 3);
    nTone[i] = nodeData[i * 5 + 3]; nNode[i] = nodeData[i * 5 + 4];
    nRand.set([rand(), rand(), rand(), rand()], i * 4);
  }

  // ---------- the streams: two curves in, three out (a sixth, unused, is kept at zero) ----------
  const C_IN = [0, 1], C_OUT = [2, 3, 4], C_MID = 5; // two in, three out, and Patram → knowledge base
  const PER_STREAM = small ? 1300 : 2600;
  const streamCounts = [PER_STREAM, PER_STREAM, PER_STREAM, PER_STREAM, PER_STREAM, PER_STREAM];
  const sTotal = streamCounts.reduce((a, b) => a + b, 0);
  const sCurve = new Float32Array(sTotal), sRand = new Float32Array(sTotal * 4);
  for (let c = 0, i = 0; c < 6; c++) for (let k = 0; k < streamCounts[c]; k++, i++) { sCurve[i] = c; sRand.set([rand(), rand(), rand(), rand()], i * 4); }

  // ---------- shaders ----------
  const common = /* glsl */`
    uniform float uTime, uRatio, uSize, uAspect, uLight;
    uniform vec2 uMouse;
    // the cursor pulls the dust a little toward it and brightens it
    float pullToCursor(inout vec4 clip) {
      vec2 ndc = clip.xy / clip.w;
      vec2 d = (uMouse - ndc) * vec2(uAspect, 1.0);
      float near = smoothstep(0.38, 0.0, length(d)) * uLight;
      clip.xy += (normalize(d + 1e-5) / vec2(uAspect, 1.0)) * near * 0.035 * clip.w;
      return near;
    }
  `;
  const nodeVertex = common + /* glsl */`
    uniform vec3 uNodePos[7];
    uniform float uAppear[7];
    uniform float uNodeSize, uHit;
    attribute vec3 aLocal;
    attribute float aTone, aNode;
    attribute vec4 aRand;
    varying vec3 vColor; varying float vAlpha;
    void main() {
      int n = int(aNode + 0.5);
      vec3 c = uNodePos[n];
      float t = clamp(uAppear[n] * 1.7 - aRand.x * 0.7, 0.0, 1.0);
      float e = t * t * (3.0 - 2.0 * t);
      vec3 local = aLocal * uNodeSize;
      if (n == 2) { // Patram spins, ring tilted toward the viewer
        float a = uTime * 0.6;
        local.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * local.xz;
        float b = 1.1;
        local.yz = mat2(cos(b), -sin(b), sin(b), cos(b)) * local.yz;
      }
      float th = aRand.z * 6.2832 + uTime * 0.25;
      vec3 scatter = c + vec3(cos(th), sin(th) * 0.55, sin(th) * 0.5) * (0.5 + 1.3 * aRand.y) * uNodeSize;
      vec3 pos = mix(scatter, c + local, e);
      pos += 0.004 * vec3(sin(uTime * 1.3 + aRand.w * 40.0), cos(uTime * 1.1 + aRand.w * 30.0), 0.0);
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      vec4 clip = projectionMatrix * mv;
      float near = pullToCursor(clip);
      gl_Position = clip;

      // on paper: ballpoint blue strokes, faint blue-grey detail, a navy core for Patram
      vec3 faint = vec3(0.549, 0.635, 0.812), pen = vec3(0.114, 0.31, 0.722), navy = vec3(0.075, 0.125, 0.247);
      vec3 col = mix(faint, pen, step(0.9, aTone));
      if (n == 2) col = mix(col, navy, 0.55);
      float hit = 0.0;
      vColor = mix(col, vec3(0.2, 0.45, 1.0), near * 0.6);
      float bright = aTone > 0.9 ? 1.0 : 0.6;
      vAlpha = e * bright * (0.7 + 0.3 * aRand.w) * (1.0 + near * 0.4);
      gl_PointSize = uSize * (aTone > 0.9 ? 0.74 : 0.52) * (0.8 + 0.4 * aRand.y) * (1.0 + hit * 0.3) * uRatio / -mv.z;
    }
  `;
  const streamVertex = common + /* glsl */`
    uniform vec3 uCurve[24];
    uniform float uFront[6], uFlow[6];
    attribute float aCurve;
    attribute vec4 aRand; // start, spread, strand, tone
    varying vec3 vColor; varying float vAlpha;
    vec3 bez(vec3 a, vec3 b, vec3 c, vec3 d, float u) { float v = 1.0 - u; return v*v*v*a + 3.0*v*v*u*b + 3.0*v*u*u*c + u*u*u*d; }
    vec3 bezd(vec3 a, vec3 b, vec3 c, vec3 d, float u) { float v = 1.0 - u; return 3.0*v*v*(b-a) + 6.0*v*u*(c-b) + 3.0*u*u*(d-c); }
    void main() {
      int c = int(aCurve + 0.5);
      vec3 p0 = uCurve[c*4], p1 = uCurve[c*4+1], p2 = uCurve[c*4+2], p3 = uCurve[c*4+3];
      bool trace = false;
      float speed = trace ? 0.16 : 0.07 + 0.05 * aRand.w;
      float u = fract(aRand.x + uTime * speed);
      vec3 base = bez(p0, p1, p2, p3, u);
      vec3 tan = normalize(bezd(p0, p1, p2, p3, u) + 1e-5);
      vec3 nrm = normalize(vec3(-tan.y, tan.x, 0.0));
      vec3 bin = vec3(0.0, 0.0, 1.0);
      // a twisting ribbon, wide in the middle and pinched at the nodes, like an arm of a galaxy
      float env = pow(sin(u * 3.14159), 0.7);
      float strand = aRand.z < 0.5 ? 0.0 : 3.14159;
      float a = strand + u * 14.0 - uTime * 1.1 + aRand.y * 1.2;
      float r = (trace ? 0.035 : 0.16) * env * (0.25 + 0.75 * sqrt(aRand.y));
      vec3 pos = base + (nrm * cos(a) + bin * sin(a)) * r;
      vec4 mv = modelViewMatrix * vec4(pos, 1.0);
      vec4 clip = projectionMatrix * mv;
      float near = pullToCursor(clip);
      gl_Position = clip;

      float shown = smoothstep(uFront[c], uFront[c] - 0.06, u) * uFlow[c];
      float ends = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.9, u);
      vec3 faint = vec3(0.549, 0.635, 0.812), pen = vec3(0.114, 0.31, 0.722);
      float hot = step(0.68, aRand.w);
      vec3 col = mix(faint, pen, hot);
      vColor = mix(col, vec3(0.2, 0.45, 1.0), near * 0.6);
      vAlpha = shown * ends * mix(0.45, 0.9, hot) * (1.0 + near * 0.4);
      gl_PointSize = uSize * (trace ? 0.55 : mix(0.4, 0.58, hot)) * (0.7 + 0.6 * aRand.y) * uRatio / -mv.z;
    }
  `;
  const fragment = /* glsl */`
    varying vec3 vColor; varying float vAlpha;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.3, d) * min(vAlpha, 1.0);
      if (a < 0.01) discard;
      gl_FragColor = vec4(vColor, a);
    }
  `;

  // ---------- scene ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  const ratio = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(ratio);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0, 0, 7.4);
  const group = new THREE.Group();
  scene.add(group);

  const shared = {
    uTime: { value: 0 }, uRatio: { value: ratio }, uSize: { value: 20 }, uAspect: { value: 1 },
    uLight: { value: 0 }, uMouse: { value: new THREE.Vector2(9, 9) },
  };
  const nodePos = Array.from({ length: 7 }, () => new THREE.Vector3());
  const nodeU = {
    ...shared, uNodePos: { value: nodePos }, uAppear: { value: [0, 0, 0, 0, 0, 0, 0] },
    uNodeSize: { value: 0.8 }, uHit: { value: 0 },
  };
  const curvePts = Array.from({ length: 24 }, () => new THREE.Vector3());
  const streamU = { ...shared, uCurve: { value: curvePts }, uFront: { value: [0, 0, 0, 0, 0, 0] }, uFlow: { value: [0, 0, 0, 0, 0, 0] } };

  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nCount * 3), 3));
  nGeo.setAttribute('aLocal', new THREE.BufferAttribute(nLocal, 3));
  nGeo.setAttribute('aTone', new THREE.BufferAttribute(nTone, 1));
  nGeo.setAttribute('aNode', new THREE.BufferAttribute(nNode, 1));
  nGeo.setAttribute('aRand', new THREE.BufferAttribute(nRand, 4));
  nGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sTotal * 3), 3));
  sGeo.setAttribute('aCurve', new THREE.BufferAttribute(sCurve, 1));
  sGeo.setAttribute('aRand', new THREE.BufferAttribute(sRand, 4));
  sGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
  const mk = (vertexShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: fragment, uniforms, transparent: true, depthWrite: false });
  group.add(new THREE.Points(sGeo, mk(streamVertex, streamU)));
  group.add(new THREE.Points(nGeo, mk(nodeVertex, nodeU)));

  // ---------- layout: left to right on wide screens, top to bottom on phones ----------
  const labels = [...section.querySelectorAll('[data-node]')];
  let vertical = false;
  function setCurve(c, a, b, bend) {
    const p = curvePts, i = c * 4;
    p[i].copy(a); p[i + 3].copy(b);
    if (vertical) { p[i + 1].set(a.x, a.y - bend, 0); p[i + 2].set(b.x, b.y + bend, 0); }
    else { p[i + 1].set(a.x + bend, a.y, 0); p[i + 2].set(b.x - bend, b.y, 0); }
  }
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    shared.uAspect.value = w / h;
    vertical = w / h < 0.9;
    const P = nodePos;
    if (vertical) {
      // top to bottom: inputs, Patram, the knowledge base, the three outputs
      const sx = Math.min(1, (w / h) / 0.46);
      nodeU.uNodeSize.value = 0.44 * sx;
      const half = nodeU.uNodeSize.value * 0.5;
      P[N_NOTES].set(-0.5 * sx, 0.86, 0); P[N_DOC].set(0.5 * sx, 0.86, 0);
      P[N_PATRAM].set(0, -0.08, 0);
      P[N_KB].set(0, -0.95, 0);
      P[N_REV].set(-0.66 * sx, -1.78, 0); P[N_CARDS].set(0, -1.78, 0); P[N_QUIZ].set(0.66 * sx, -1.78, 0);
      setCurve(0, new THREE.Vector3(P[0].x, P[0].y - half - 0.24, 0), new THREE.Vector3(P[2].x - 0.08, P[2].y + 0.2, 0), 0.25);
      setCurve(1, new THREE.Vector3(P[1].x, P[1].y - half - 0.24, 0), new THREE.Vector3(P[2].x + 0.08, P[2].y + 0.2, 0), 0.25);
      setCurve(C_MID, new THREE.Vector3(0, P[2].y - 0.42, 0), new THREE.Vector3(0, P[N_KB].y + half + 0.02, 0), 0.1);
      [N_REV, N_CARDS, N_QUIZ].forEach((n, k) => setCurve(2 + k, new THREE.Vector3(P[N_KB].x, P[N_KB].y - half - 0.02, 0), new THREE.Vector3(P[n].x, P[n].y + half + 0.02, 0), 0.2));
    } else {
      // left to right: inputs, Patram, the knowledge base, the outputs fanned down the right
      const k = Math.min(1, (w / h) / 1.6), span = 2.45 * k;
      nodeU.uNodeSize.value = 0.9 * Math.max(0.8, k);
      const half = nodeU.uNodeSize.value * 0.5, ring = 0.4 * nodeU.uNodeSize.value;
      P[N_NOTES].set(-span, 0.0, 0); P[N_DOC].set(-span, -1.4, 0);
      P[N_PATRAM].set(-span * 0.36, -0.62, 0);
      P[N_KB].set(span * 0.36, -0.62, 0);
      P[N_REV].set(span, 1.0, 0); P[N_CARDS].set(span, -0.28, 0); P[N_QUIZ].set(span, -1.56, 0);
      setCurve(0, new THREE.Vector3(P[0].x + half * 0.8, P[0].y, 0), new THREE.Vector3(P[2].x - ring, P[2].y + 0.05, 0), 0.7);
      setCurve(1, new THREE.Vector3(P[1].x + half * 0.8, P[1].y, 0), new THREE.Vector3(P[2].x - ring, P[2].y - 0.05, 0), 0.7);
      setCurve(C_MID, new THREE.Vector3(P[2].x + ring, P[2].y, 0), new THREE.Vector3(P[N_KB].x - half * 0.72, P[N_KB].y, 0), 0.5);
      [N_REV, N_CARDS, N_QUIZ].forEach((n, k2) => setCurve(2 + k2, new THREE.Vector3(P[N_KB].x + half * 0.72, P[N_KB].y, 0), new THREE.Vector3(P[n].x - half * 0.8, P[n].y, 0), 0.7));
    }
    group.position.set(0, vertical ? 0.0 : 0.02, 0);
  }

  // ---------- scroll story ----------
  const ramp = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const steps = [...section.querySelectorAll('.flow-steps li')];
  let stepNow = -1;
  function apply(p) {
    const A = nodeU.uAppear.value, F = streamU.uFront.value, L = streamU.uFlow.value;
    A[N_NOTES] = ramp(p, 0.0, 0.1); A[N_DOC] = ramp(p, 0.04, 0.14);
    F[0] = F[1] = ramp(p, 0.13, 0.25) * 1.06; L[0] = L[1] = ramp(p, 0.11, 0.15);
    A[N_PATRAM] = ramp(p, 0.2, 0.32);
    F[C_MID] = ramp(p, 0.35, 0.47) * 1.06; L[C_MID] = ramp(p, 0.33, 0.37);
    A[N_KB] = ramp(p, 0.42, 0.54);
    for (let k = 0; k < 3; k++) { F[2 + k] = ramp(p, 0.57 + k * 0.04, 0.69 + k * 0.04) * 1.06; L[2 + k] = ramp(p, 0.55, 0.59); }
    A[N_REV] = ramp(p, 0.63, 0.74); A[N_CARDS] = ramp(p, 0.67, 0.78); A[N_QUIZ] = ramp(p, 0.71, 0.82);
    nodeU.uHit.value = 0;
    const step = p < 0.17 ? 0 : p < 0.36 ? 1 : p < 0.56 ? 2 : 3;
    if (step !== stepNow) { stepNow = step; steps.forEach((li, i) => li.classList.toggle('is-on', i === step)); }
    labels.forEach((el) => { el.style.opacity = A[+el.dataset.node] > 0.6 ? '1' : '0'; });
  }
  const v = new THREE.Vector3();
  function placeLabels() {
    const r = canvas.getBoundingClientRect(), half = nodeU.uNodeSize.value * 0.5;
    labels.forEach((el) => {
      const n = +el.dataset.node;
      // on phones the knowledge base is labelled at its side, so the streams below it run clear
      const side = vertical && n === N_KB;
      v.copy(nodePos[n]);
      if (side) v.x += half * 0.85; else v.y -= n === N_PATRAM ? half * 0.75 : half + 0.08;
      group.localToWorld(v); v.project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2) * r.width + (side ? 10 : 0)}px, ${((1 - v.y) / 2) * r.height}px) ${side ? 'translateY(-50%)' : 'translateX(-50%)'}`;
    });
  }
  function progress() {
    const r = section.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
  }

  // ---------- cursor ----------
  const target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  let lightTarget = 0;
  if (!reduce) {
    section.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width) * 2 - 1; target.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      lightTarget = e.pointerType === 'mouse' ? 1 : 0;
    });
    section.addEventListener('pointerleave', () => { lightTarget = 0; target.x = target.y = 0; });
  }
  const mouse = shared.uMouse.value;

  layout();
  addEventListener('resize', () => { layout(); placeLabels(); if (reduce) renderer.render(scene, camera); });

  if (reduce) {
    apply(1); streamU.uFlow.value.fill(1);
    shared.uTime.value = 3; renderer.render(scene, camera); placeLabels();
    return;
  }

  // ?flow-p=<0..1> scrolls straight to a moment of the story (for screenshots)
  const jump = parseFloat(new URLSearchParams(location.search).get('flow-p'));
  if (!Number.isNaN(jump)) scrollTo(0, section.offsetTop + jump * (section.offsetHeight - innerHeight));

  const clock = new THREE.Clock();
  let running = false, p = progress(), elapsed = 4;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    shared.uTime.value = elapsed;
    p += (progress() - p) * 0.12;
    apply(p);
    shared.uLight.value += (lightTarget - shared.uLight.value) * 0.06;
    mouse.x += (target.x - mouse.x) * 0.15; mouse.y += (target.y - mouse.y) * 0.15;
    look.x += (target.x - look.x) * 0.04; look.y += (target.y - look.y) * 0.04;
    group.rotation.y = look.x * 0.12; group.rotation.x = -look.y * 0.08;
    renderer.render(scene, camera);
    placeLabels();
    requestAnimationFrame(frame);
  }
  const play = () => { if (running) return; running = true; clock.getDelta(); requestAnimationFrame(frame); };
  const pause = () => { running = false; };
  new IntersectionObserver(([en]) => (en.isIntersecting ? play() : pause()), { threshold: 0 }).observe(section);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));
}
