// SnapStudy homepage: the logo pin, the ripple section that says what SnapStudy does, and the echo behind the questions.
import { shader, ticker, seen, pin, still } from './fx.js';

for (const el of document.querySelectorAll('[data-pin]')) pin(el).catch(() => {});   // the flat logo stays if this fails

// ---- each word lands on the water like a drop ----
const say = document.querySelector('.say');
if (say) {
  const canvas = say.querySelector('canvas'), words = [...say.querySelectorAll('.say-word')], MAX = 10, LIFE = 4.5;
  const paint = shader(canvas, `uniform vec3 drops[${MAX}];
    float h(vec2 p){float s=.35*sin(p.x*.0042+p.y*.0021)+.3*sin(p.y*.0051-p.x*.0017+1.7);
      for(int i=0;i<${MAX};i++){vec3 d=drops[i];if(d.z<0.)continue;float r=distance(p,d.xy)-d.z*230.;s+=1.1*sin(r*.05)*exp(-r*r*.00012)*exp(-d.z*.95)*smoothstep(0.,.12,d.z);}return s;}
    void main(){vec2 p=gl_FragCoord.xy/px;float c=h(p),e=3.;vec2 g=vec2(h(p+vec2(e,0))-c,h(p+vec2(0,e))-c)/e*20.;
      vec3 paper=vec3(.945,.957,.969),sky=vec3(.702,.784,.949),pink=vec3(.957,.70,.81),teal=vec3(.561,.847,.812);
      float t=clamp(c*.5+.5,0.,1.);vec3 col=mix(paper,sky,smoothstep(.45,1.,t)*.75);col=mix(col,pink,smoothstep(.5,.0,t)*.6);
      col=mix(col,teal,clamp(g.x*.5,0.,.55));col+=clamp(g.y,0.,1.)*.22;col-=clamp(-g.y,0.,1.)*.05;
      vec2 q=p/size;float edge=smoothstep(0.,.16,q.y)*smoothstep(1.,.84,q.y);o=vec4(mix(paper,col,edge),1);}`, 0.6);
  let drops = [];
  const flat = () => { const a = new Float32Array(MAX * 3).fill(-1); drops.forEach((d, i) => a.set([d.x, d.y, (performance.now() - d.t) / 1000], i * 3)); return a; };
  const wake = ticker(() => { drops = drops.filter((d) => performance.now() - d.t < LIFE * 1000); paint?.({ drops: flat() }); return drops.length > 0; });
  const drip = (cx, cy) => {
    if (!paint || still) return;
    const r = canvas.getBoundingClientRect();
    drops.push({ x: cx - r.left, y: r.bottom - cy, t: performance.now() }); drops = drops.slice(-MAX); wake();
  };
  wake(); addEventListener('resize', wake);
  if (paint) say.classList.add('has-water');
  if (still || !paint) words.forEach((w) => w.classList.add('in'));
  else {
    let told = false;
    seen(say, async (on) => {
      if (!on || told) return;
      told = true;
      for (const [i, w] of words.entries()) {
        w.classList.add('in');
        if (w.dataset.drop !== undefined || i === 0) { const r = w.getBoundingClientRect(); drip(r.left + r.width / 2, r.top + r.height / 2); }
        await new Promise((go) => setTimeout(go, w.dataset.drop !== undefined ? 330 : 95));
      }
    }, '0px 0px -35% 0px');
    say.addEventListener('pointerdown', (e) => drip(e.clientX, e.clientY));
  }
}

// ---- echoes behind the questions: they widen as the page scrolls, and opening an answer sends one out ----
const faq = document.querySelector('.faq');
if (faq) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'echo' });
  canvas.setAttribute('aria-hidden', 'true'); faq.prepend(canvas);
  const paint = shader(canvas, `uniform float shift,pulse;
    void main(){vec2 p=gl_FragCoord.xy/px;vec2 c=vec2(-.12*size.x,-.25*size.y);float R=length(size)*1.05,d=distance(p,c)/R;
      float v=d*7.-shift,f=fract(v);float ring=smoothstep(0.,.9,f)*smoothstep(1.,.965,f);
      vec3 deep=vec3(.063,.196,.482),blue=vec3(.114,.310,.722),lit=vec3(.169,.392,.827);
      vec3 col=mix(blue,deep,smoothstep(.05,1.1,d));col=mix(col,lit,ring*(.75-.45*d));
      float w=d-pulse*1.3;col+=vec3(.05,.07,.10)*exp(-w*w*160.)*(1.-pulse);
      col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;o=vec4(col,1);}`, 0.75);
  if (!paint) canvas.remove();
  else {
    let pulse = 1, sent = 0, on = false;
    const place = () => { const r = faq.getBoundingClientRect(); return still ? 0 : (innerHeight - r.top) / innerHeight * 1.1; };
    const wake = ticker(() => { if (pulse < 1) pulse = Math.min(1, (performance.now() - sent) / 1500); paint({ shift: place(), pulse }); return pulse < 1; });
    seen(faq, (x) => { on = x; if (x) wake(); }, '20% 0px');
    addEventListener('scroll', () => { if (on) wake(); }, { passive: true });
    new ResizeObserver(wake).observe(faq);
    if (!still) faq.addEventListener('toggle', (e) => { if (e.target.open) { pulse = 0; sent = performance.now(); wake(); } }, true);
  }
}
