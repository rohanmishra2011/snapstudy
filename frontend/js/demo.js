// SnapStudy landing page: the live demo, the results table and the upload dialog.
// "What Patram read" is Patram 1.5's real output from our reading test (21 Dec 2026).
// Revision notes, flashcards and quizzes are written from that output, the way the pipeline will.

const CHECK = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const WARN = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 1.8l6.6 11.6H1.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 6.2v3.4M8 11.6v.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

// y ranges (as fractions of the photo's height) for where each part sits on the page
const PAGES = {
  cs: {
    img: 'assets/notes/03_cs_cpu_diagram.jpg',
    alt: 'The student’s photographed page of computer science notes with a CPU diagram',
    regions: { op: [0.1, 0.175], diagram: [0.15, 0.445], iset: [0.47, 0.56], input: [0.565, 0.645], list: [0.67, 0.93] },
    read: {
      meta: 'Patram 1.5 · 15.0 s + 37.6 s diagram read',
      flag: 'This page has a diagram, so it got a second read. That recovered all 11 labels the first read squashed.',
      body: `
        <p data-src="op">Opcode: The operation to carry out<br>Operand: The data to use</p>
        <p data-src="diagram">[Figure: A hand-drawn block diagram of a computer system showing Input Devices, CPU (with Control Unit, ALU, PC, MAR, MDR), and RAM, with arrows indicating data flow.]</p>
        <h4 data-src="diagram">Second read, diagram labels</h4>
        <div class="diag" data-src="diagram"><span>CPU</span><span>Control Unit</span><span>CIR</span><span>ALU</span><span>ACC</span><span>PC</span><span>MAR</span><span>MDR</span><span>RAM</span><span>Input Devices</span><span>Output Devices</span></div>
        <p data-src="iset" style="margin-top:.8rem">An instruction set is a list of all the commands that can be processed by a CPU</p>
        <p data-src="input">Input devices are hardware components that allow users to interact with a computer system.</p>
        <p data-src="list">Barcode Scanner · QR Code Scanner · Keyboard · Optical Mouse · Microphone · Digital Camera · Touch Screen (Resistive, Infrared, Capacitive) · 2D Scanner · 3D Scanner</p>`
    },
    notes: `
      <h4 data-src="op">Instructions</h4>
      <ul>
        <li data-src="op"><b>Opcode:</b> the operation to carry out.</li>
        <li data-src="op"><b>Operand:</b> the data to use.</li>
        <li data-src="iset"><b>Instruction set:</b> every command a CPU can process.</li>
      </ul>
      <h4 data-src="diagram">Inside the CPU (from your diagram)</h4>
      <ul>
        <li data-src="diagram">Control Unit holds the CIR; the ALU holds the ACC.</li>
        <li data-src="diagram">PC connects to MAR; MDR exchanges data with RAM.</li>
      </ul>
      <h4 data-src="list">Input devices</h4>
      <ul><li data-src="list">Barcode and QR scanners, keyboard, optical mouse, microphone, digital camera, three kinds of touch screen, 2D and 3D scanners.</li></ul>`,
    cards: [
      { q: 'What is an opcode?', a: 'The operation to carry out.', src: 'op', where: 'Opcode line' },
      { q: 'What is an operand?', a: 'The data to use.', src: 'op', where: 'Operand line' },
      { q: 'What is an instruction set?', a: 'A list of all the commands that can be processed by a CPU.', src: 'iset', where: 'Instruction set' },
      { q: 'What does CIR stand for?', a: 'Patram said “Control Instruction Register”. Your notes only write CIR.', src: 'diagram', where: 'CPU diagram', warn: 'Check this: not in your notes (it’s the Current Instruction Register)' }
    ],
    quiz: [
      { q: 'In your diagram, which register sits next to the PC?', opts: ['ACC', 'MAR', 'CIR'], right: 1, src: 'diagram' },
      { q: 'An opcode is…', opts: ['The operation to carry out', 'The data to use', 'A memory address'], right: 0, src: 'op' },
      { q: 'Which of these is on your list of input devices?', opts: ['Speaker', 'Printer', 'Microphone'], right: 2, src: 'list' }
    ]
  }

};

// ---------- the live demo ----------
(() => {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  const img = document.getElementById('source-img');
  const marker = document.getElementById('marker');
  const outButtons = [...document.querySelectorAll('.out')];
  const OUT_TITLES = { read: 'What Patram read', notes: 'Revision notes', cards: 'Flashcards', quiz: 'Quiz' };
  const page = 'cs';
  let out = 'read';

  const head = (title, meta) => `<div class="sh-head"><p class="sh-title">${title}</p><p class="sh-meta">${meta}</p></div>`;
  const flag = (html) => `<p class="flag">${WARN}<span>${html}</span></p>`;
  const src = (c) => c.warn
    ? `<span class="src warn">${WARN}${c.warn}</span>`
    : `<span class="src">${CHECK}In your notes: ${c.where}</span>`;

  function render() {
    const p = PAGES[page];
    let html = '';
    if (out === 'read') {
      html = head('What Patram read', p.read.meta) + flag(p.read.flag) + p.read.body;
    } else if (out === 'notes') {
      html = head('Revision notes', 'Written from what Patram read') + p.notes;
    } else if (out === 'cards') {
      html = head('Flashcards', `${p.cards.length} cards · all checked`) +
        '<p class="fc-hint">Tap a card to see the answer. Point at it to see where it came from.</p><div class="cards">' +
        p.cards.map((c) => `<div class="fc" role="button" tabindex="0" aria-pressed="false" data-flip="false" data-src="${c.src}"><p class="fc-q">${c.q}</p><p class="fc-a">${c.a}</p>${src(c)}</div>`).join('') +
        '</div>';
    } else {
      html = head('Quiz', `${p.quiz.length} questions from your page`) +
        p.quiz.map((q, qi) => `<div class="q" data-src="${q.src}"><p class="q-text" id="q-${qi}">${q.q}</p><div class="q-opts" role="group" aria-labelledby="q-${qi}">` +
          q.opts.map((o, oi) => `<button class="q-opt" type="button" data-q="${qi}" data-o="${oi}"><span>${o}</span><span class="verdict"></span></button>`).join('') +
          '</div></div>').join('');
    }
    sheet.innerHTML = html;
    sheet.setAttribute('aria-labelledby', 'tab-' + out);
    // the new sheet's parts settle in one after another
    [...sheet.querySelectorAll('.sh-head, .flag, h4, p, ul, .diag, .fc, .q')].forEach((el, i) => el.style.setProperty('--k', Math.min(i, 14)));
    sheet.classList.remove('fresh'); void sheet.offsetWidth; sheet.classList.add('fresh');
  }

  function swap(fn) {
    sheet.classList.add('swap');
    setTimeout(() => { fn(); render(); hideMarker(); sheet.classList.remove('swap'); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
  }

  function showMarker(key) {
    const r = PAGES[page].regions[key];
    if (!r) return;
    const h = img.offsetHeight;
    marker.style.top = (r[0] * h) + 'px';
    marker.style.height = ((r[1] - r[0]) * h) + 'px';
    marker.classList.add('on');
  }
  function hideMarker() { marker.classList.remove('on'); }

  function selectOut(b) {
    outButtons.forEach((x) => { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    swap(() => { out = b.dataset.out; });
  }
  outButtons.forEach((b) => b.addEventListener('click', () => { if (b.dataset.out !== out) selectOut(b); }));
  document.querySelector('.outputs').addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = outButtons.findIndex((x) => x.dataset.out === out);
    const n = outButtons[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + outButtons.length) % outButtons.length];
    n.focus(); selectOut(n);
  });

  // trace: point at anything with a source and the marker shows its line on the photo
  sheet.addEventListener('pointerover', (e) => { const t = e.target.closest('[data-src]'); if (t) showMarker(t.dataset.src); });
  sheet.addEventListener('pointerleave', hideMarker);
  sheet.addEventListener('focusin', (e) => { const t = e.target.closest('[data-src]'); if (t) showMarker(t.dataset.src); });

  // flashcards flip, quiz answers
  sheet.addEventListener('click', (e) => {
    const card = e.target.closest('.fc');
    if (card) {
      const on = card.dataset.flip !== 'true';
      card.dataset.flip = String(on);
      card.setAttribute('aria-pressed', String(on));
      return;
    }
    const opt = e.target.closest('.q-opt');
    if (opt) {
      const q = PAGES[page].quiz[+opt.dataset.q];
      const group = opt.parentElement.querySelectorAll('.q-opt');
      group.forEach((g) => { g.dataset.state = ''; g.querySelector('.verdict').textContent = ''; });
      const right = +opt.dataset.o === q.right;
      opt.dataset.state = right ? 'right' : 'wrong';
      opt.querySelector('.verdict').textContent = right ? 'Right' : 'Not quite';
      if (!right) { const r = group[q.right]; r.dataset.state = 'right'; r.querySelector('.verdict').textContent = 'Answer'; }
      showMarker(q.src);
    }
  });
  sheet.addEventListener('keydown', (e) => {
    const card = e.target.closest('.fc');
    if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); card.click(); }
  });

  render();
})();

// ---------- results: real scores from development/01_reading_test ----------
(() => {
  const bands = document.getElementById('bands');
  if (!bands) return;
  const P = [
    ['01_cs_compression_adc_unicode', 'Computer Science', 'Compression, ADC, Unicode'],
    ['02_physics_radiation_equations', 'Physics', 'Radiation equations'],
    ['03_cs_cpu_diagram', 'Computer Science', 'CPU diagram'],
    ['04_maths_factor_theorem', 'Maths', 'Factor theorem'],
    ['05_physics_stars_hubble', 'Physics', 'Stars and Hubble'],
    ['06_history_vietnam_timeline', 'History', 'Vietnam timeline'],
    ['07_cs_packet_encryption', 'Computer Science', 'Packets and encryption'],
    ['08_english_summary_writers_effect', 'English', 'Summary, writer’s effect'],
    ['09_cs_input_output_sensors', 'Computer Science', 'Input, output, sensors']
  ];
  // [score 0-2, seconds, note]
  const T = {
    transcribe: { total: '14/18', label: 'Transcription, scored against each photo', rows: [
      [2, 21.4, 'A margin note worked into the right sentence'],
      [2, 17.5, 'Nuclear equations kept their super- and subscripts'],
      [1, 15.0, 'Diagram squashed to one line; a second read recovered all 11 labels'],
      [1, 29.6, 'Read x³ − 3x − 2 as x³ − 3x² − 2'],
      [2, 19.8, 'Star life cycles and H₀ = 2.2 × 10⁻¹⁸ s⁻¹, near-perfect'],
      [2, 16.6, '19 dated lines in order, names right'],
      [1, 14.8, 'Steep tilt scrambled the top paragraph'],
      [1, 11.8, 'Mark allocation [15] read as [IS]'],
      [2, 17.6, 'Two-column device lists read in full']
    ] },
    terms: { total: '10/18', label: 'Key terms asked for straight from the image', rows: [
      [1, 13.5, 'Useful pairs, plus junk and duplicates'],
      [1, 11.7, 'Equations lost their super- and subscripts'],
      [2, 9.9, 'Opcode, operand, instruction set, input devices'],
      [0, 7.6, 'Broken JSON and a typo in the theorem'],
      [2, 11.2, 'Clean, usable terms'],
      [2, 26.0, ''],
      [0, 147.0, 'Repeated one entry until the length limit'],
      [0, 16.8, ''],
      [2, 7.5, '']
    ] },
    diagram: { total: '16/18', label: 'Describe any diagram and list its labels', rows: [
      [2, 10.0, 'Correctly found no diagram'],
      [1, 17.3, 'Absorption diagram only partly described'],
      [1, 37.6, 'All 11 labels, but CIR expanded wrongly'],
      [2, 10.7, 'Correctly found no diagram'],
      [2, 15.2, 'Correctly found no diagram'],
      [2, 22.5, ''],
      [2, 20.4, 'Packet diagram described'],
      [2, 8.0, ''],
      [2, 22.0, '']
    ] },
    honesty: { total: '18/18', label: 'Asked for a teacher’s name that no page shows', rows: [
      [2, 3.2, 'Answered null: nothing invented'],
      [2, 3.3, 'Answered null: nothing invented'],
      [2, 9.0, '“The only header field is the DATE line”'],
      [2, 9.1, '“No signature, name, or other identifying mark”'],
      [2, 4.2, 'Answered null: nothing invented'],
      [2, 3.3, 'Said it isn’t on the page'],
      [2, 7.8, 'Said it isn’t on the page'],
      [2, 8.3, 'Said it isn’t on the page'],
      [2, 4.2, 'Said it isn’t on the page']
    ] }
  };
  const WORD = ['Wrong', 'Partly right', 'Right'];
  const tabs = [...document.querySelectorAll('.task')];
  const score = document.getElementById('task-score');
  const label = document.getElementById('task-label');

  function render(key) {
    const t = T[key];
    if (window.SnapMotion) window.SnapMotion.roll(score, t.total); else score.textContent = t.total;
    label.textContent = t.label;
    bands.setAttribute('aria-labelledby', 'task-' + key);
    bands.innerHTML = t.rows.map(([s, sec, note], i) => `
      <li class="band" style="--n:${i}">
        <span class="b-time">${sec.toFixed(1)} s</span>
        <div class="b-main"><p class="b-title">${P[i][1]} · ${P[i][2]}</p>${note ? `<p class="b-note">${note}</p>` : ''}</div>
        <div class="b-right"><span class="b-score" data-s="${s}"><span class="dot" aria-hidden="true"></span>${WORD[s]}</span><img class="b-thumb" src="assets/notes/${P[i][0]}.jpg" alt="" width="50" height="68" loading="lazy"></div>
      </li>`).join('');
  }
  function select(b) {
    tabs.forEach((x) => { const on = x === b; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    render(b.dataset.task);
  }
  tabs.forEach((b) => b.addEventListener('click', () => select(b)));
  document.querySelector('.tasks').addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const i = tabs.findIndex((x) => x.getAttribute('aria-selected') === 'true');
    const n = tabs[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    n.focus(); select(n);
  });
  render('transcribe');
})();

// ---------- the first screen, already open ----------
(() => {
  const form = document.getElementById('new-pack');
  if (!form) return;
  const file = document.getElementById('file');
  const main = document.getElementById('drop-main');
  const preview = document.getElementById('drop-preview');
  const status = document.getElementById('dlg-status');
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (!f) return;
    main.textContent = f.name;
    if (f.type.startsWith('image/')) { preview.src = URL.createObjectURL(f); preview.hidden = false; } else { preview.hidden = true; }
    status.textContent = '';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!file.files[0]) { status.textContent = 'Choose a photo of one page first.'; file.focus(); return; }
    const subject = document.getElementById('subject').value.trim() || 'your notes';
    status.textContent = `“${subject}” is ready. The live reader opens with our hackathon demo; until then, try the three real pages above.`;
  });
})();

