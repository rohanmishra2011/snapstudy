(() => {
  const html = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  function roll(el, text) {
    el.setAttribute('aria-label', text);
    if (reduce) { el.textContent = text; return; }
    const prev = el.dataset.value || '';
    el.dataset.value = text;
    const chars = [...text];
    el.replaceChildren(...chars.map((ch, i) => {
      if (!/\d/.test(ch)) { const s = document.createElement('span'); s.textContent = ch; s.setAttribute('aria-hidden', 'true'); return s; }
      const col = document.createElement('span');
      col.className = 'odo'; col.setAttribute('aria-hidden', 'true');
      const strip = document.createElement('span');
      strip.className = 'odo-strip';
      const turns = 1 + Math.min(i, 3);
      const target = +ch;
      const from = prev[i] && /\d/.test(prev[i]) ? +prev[i] : 0;
      strip.dataset.digits = Array.from({ length: turns * 10 + target + 1 }, (_, n) => n % 10).join('\n');
      strip.style.setProperty('--from', from);
      strip.style.setProperty('--to', turns * 10 + target);
      strip.style.setProperty('--delay', (i * 70) + 'ms');
      col.append(strip);
      requestAnimationFrame(() => requestAnimationFrame(() => col.classList.add('go')));
      return col;
    }));
    clearTimeout(el._settle);
    el._settle = setTimeout(() => { if (el.dataset.value === text) el.textContent = text; }, 1000 + chars.length * 70);
  }
  window.SnapMotion = { roll };

  function splitWords(el) {
    if (el.dataset.split) return;
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    el.setAttribute('aria-label', text);
    const parts = [];
    el.childNodes.forEach((node) => {
      if (node.nodeName === 'BR') { parts.push({ br: true }); return; }
      const cls = node.nodeType === 1 ? node.className : '';
      node.textContent.trim().split(/\s+/).filter(Boolean).forEach((w) => parts.push({ w, cls }));
    });
    let i = 0;
    el.replaceChildren(...parts.flatMap((p, idx) => {
      if (p.br) return [document.createElement('br')];
      const mask = document.createElement('span'); mask.className = 'wmask'; mask.setAttribute('aria-hidden', 'true');
      const word = document.createElement('span'); word.className = 'w' + (p.cls ? ' ' + p.cls : ''); word.textContent = p.w; word.style.setProperty('--w', i++);
      mask.append(word);
      return idx && !parts[idx - 1].br ? [' ', mask] : [mask];
    }));
    el.dataset.split = 'words';
  }

  function splitChars(el) {
    const text = el.textContent;
    el.replaceChildren(...[...text].map((c, i) => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; s.style.setProperty('--c', i); return s; }));
  }

  if (!reduce) {
    document.querySelectorAll('[data-words]').forEach(splitWords);
    const mark = document.querySelector('.foot-mark span');
    if (mark) splitChars(mark);
  }

  const hero = document.querySelector('.hero');
  const shutter = document.querySelector('[data-shutter]');
  const start = () => requestAnimationFrame(() => { shutter && shutter.classList.add('is-in'); hero && hero.classList.add('is-on'); });
  const heroImg = shutter && shutter.querySelector('img');
  if (heroImg && !heroImg.complete) { heroImg.addEventListener('load', start, { once: true }); setTimeout(start, 1200); } else start();

  document.querySelectorAll('section, footer').forEach((s) => s.querySelectorAll('[data-reveal]').forEach((el, i) => el.style.setProperty('--d', i)));
  document.querySelectorAll('.tile').forEach((el, i) => el.style.setProperty('--n', i));
  const targets = document.querySelectorAll('[data-reveal], .how, .tiles, .stat, .foot');
  const words = document.querySelectorAll('[data-words]');
  const onEnter = (el) => {
    el.classList.add('is-in');
    const fig = el.querySelector && el.querySelector('.figure [data-count]');
    if (fig && !fig.dataset.done) { fig.dataset.done = '1'; roll(fig, fig.dataset.count); }
  };
  if (!('IntersectionObserver' in window) || reduce) { targets.forEach(onEnter); words.forEach(onEnter); }
  else {
    const wio = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { onEnter(en.target); wio.unobserve(en.target); }
    }, { rootMargin: '0px 0px 10% 0px', threshold: 0 });
    words.forEach((el) => wio.observe(el));
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { onEnter(en.target); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.08 });
    targets.forEach((el) => io.observe(el));
    addEventListener('load', () => setTimeout(() => targets.forEach((el) => { const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) onEnter(el); }), 2500));
  }

})();
