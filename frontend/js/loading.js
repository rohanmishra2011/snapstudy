// SnapStudy: the loading screen. A red highlighter writes "A+" as Patram gets through the pages.
// The percentage follows the server's real steps; inside a long step it creeps towards that step's end, never past it.
window.Loading = (() => {
  const $ = (id) => document.getElementById(id);
  const box = $('loading'), num = $('loading-n'), bar = $('loading-bar'), stepText = $('loading-step');
  const strokes = [...box.querySelectorAll('.grade path')];
  const SHARE = [0, 0.52, 0.7, 0.85, 1];   // how much of the writing is done after each stroke
  // step: [starts at, ends at, seconds it usually takes]
  const STEP = { uploading: [0, 0.04, 2], queued: [0.04, 0.06, 5], straightening: [0.06, 0.1, 1], reading: [0.1, 0.5, 18], 'reading diagram': [0.5, 0.65, 18],
    'writing revision notes': [0.65, 0.75, 15], 'drawing diagrams': [0.75, 0.8, 15], 'making flashcards': [0.8, 0.9, 12], 'writing quiz': [0.9, 1, 12] };
  const FASTEST = 0.42;                    // of the whole per second, so the writing can always be seen
  let run = null;

  function paint(v) {
    const n = Math.floor(v * 100 + 1e-6);
    num.textContent = n; bar.setAttribute('aria-valuenow', n);
    strokes.forEach((s, i) => {
      const t = Math.min(1, Math.max(0, (v - SHARE[i]) / (SHARE[i + 1] - SHARE[i])));
      s.style.visibility = t ? 'visible' : 'hidden';
      s.style.strokeDashoffset = 1 - t;
    });
  }

  function pageProgress(p, now) {
    if (p.status !== 'working') return 1;
    const seen = run.seen.get(p.id);
    if (!seen || seen.step !== p.step) run.seen.set(p.id, { step: p.step, at: now });
    const [from, to, secs] = STEP[p.step] || STEP.queued;
    const t = (now - run.seen.get(p.id).at) / 1000;
    return from + (to - from) * 0.95 * (1 - Math.exp(-t / secs));
  }

  function tick(now) {
    if (!run) return;
    const list = run.pages(), left = list.filter((p) => p.status === 'working');
    if (!list.length || list.every((p) => p.status === 'error')) return end();
    const target = left.length ? Math.min(0.99, list.reduce((a, p) => a + pageProgress(p, now), 0) / list.length) : 1;
    const dt = Math.min(0.1, (now - run.last) / 1000);
    run.last = now;
    run.shown = Math.max(run.shown, Math.min(target, run.shown + FASTEST * dt));
    paint(run.shown);
    const at = left.find((p) => p.step !== 'queued') || left[0];
    const text = at ? run.label(at) + (list.length > 1 ? `, page ${list.length - left.length + 1} of ${list.length}` : '') : run.shown >= 1 ? 'All done' : 'Finishing up';
    if (stepText.textContent !== text) stepText.textContent = text;
    if (run.shown >= 1) { run.timer = setTimeout(end, 900); return; }
    run.frame = requestAnimationFrame(tick);
  }

  function end() {
    if (!run) return;
    cancelAnimationFrame(run.frame); clearTimeout(run.timer);
    const { done } = run;
    run = null;
    box.classList.remove('on');
    setTimeout(() => { if (!run) box.close(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350);
    done?.();
  }
  $('loading-hide').addEventListener('click', end);
  box.addEventListener('cancel', (e) => { e.preventDefault(); end(); });

  return {
    // pages(): the pages being read now; label(page): its step in words; done(): called once, however it closes
    start({ pages, label, done }) {
      if (run) { cancelAnimationFrame(run.frame); clearTimeout(run.timer); }
      run = { pages, label, done, shown: 0, seen: new Map(), last: performance.now() };
      paint(0); stepText.textContent = '';
      if (!box.open) box.showModal();
      box.focus();   // the screen itself, so the button is not ringed before anyone reaches for it
      requestAnimationFrame(() => { if (run) box.classList.add('on'); });
      run.frame = requestAnimationFrame(tick);
    },
  };
})();
