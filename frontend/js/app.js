// SnapStudy: the app. Five screens, chosen by the address after the #:
//   #/                      your notes            #/page/<id>/<notes|cards|quiz|read>[/<c|q><n>], or /notes/edit
//   #/learn/<id>            a lesson on one note
//   #/review[/<scope>]      flashcards due today (js/review.js decides the days)
//   #/cards[/<scope>]       flashcards            #/quiz[/<scope>]        scope: s:<subject> or p:<page id>
// The server (backend/snapstudy/server.py) reads pages one at a time: POST /api/jobs, then poll GET /api/jobs/<id>.
(() => {
  const { esc, block, inline, trace, quote, markLine } = window.Render;
  const $ = (s, el = document) => el.querySelector(s);
  const view = $('#view'), input = $('#file'), toast = $('#toast'), dropping = $('#dropping');
  const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  const MAX_MB = 25, UNSORTED = 'Unsorted';
  const PHOTOS = 'https://github.com/rohanmishra2011/snapstudy/tree/main/photos-to-try';
  const SAMPLES = [['03_cs_cpu_diagram', 'Inside the CPU', 'Computer Science'], ['06_history_vietnam_timeline', 'Vietnam War timeline', 'History'],
    ['26_geography_antarctica_climate', 'Antarctica’s climate', 'Geography']];
  const STEPS = { uploading: 'Uploading', queued: 'Waiting its turn', straightening: 'Straightening the page', reading: 'Patram is reading',
    'reading diagram': 'Reading the diagram', 'writing revision notes': 'Writing revision notes', 'drawing diagrams': 'Drawing diagrams', 'making flashcards': 'Making flashcards', 'writing quiz': 'Writing the quiz' };

  const me = window.Account?.id || '';   // whose notes these are: '' for anyone who hasn't signed in
  const stepOf = (p) => (hosted ? 'Loading' : STEPS[p.step] || 'Reading');
  let pages = [];        // every page the student has, newest first
  let guests = [];       // notes added on this browser before signing in, until the student says they are theirs
  let notice = null;     // { text, bad, link } about the reading server
  let session = null;    // the flashcard or quiz run in progress
  let show = '';         // which notes the list shows: '' for all, 'b' for bookmarked, or s:<subject>
  let find = '';         // what is typed in the search box
  let menu = null;       // id of the note whose menu is open
  let writing = null;    // { id, before, editor, dirty } while a note's text is being changed
  let editing = null;    // { id, what: 'title' | 'subject', value } while a name is being changed
  const SORTS = { oldest: 'In the order added', newest: 'Newest first', title: 'Title, A to Z', mine: 'My own order' };
  let order = 'oldest';
  try { if (SORTS[localStorage.getItem('snapstudy-order')]) order = localStorage.getItem('snapstudy-order'); } catch { /* private window */ }
  const thumbs = {};     // object URLs for pages still being read

  // ---- small helpers ----
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const page = (id) => pages.find((p) => p.id === id);
  const subjects = () => [...new Set(pages.map((p) => p.subject))].sort((a, b) => (a === UNSORTED) - (b === UNSORTED) || a.localeCompare(b));
  const tint = (s) => (s === UNSORTED ? 'none' : ['pink', 'yellow', 'teal', 'blue'][subjects().filter((x) => x !== UNSORTED).indexOf(s) % 4]);
  const done = () => pages.filter((p) => p.status === 'done');
  const toLearn = (list) => list.flatMap((p) => p.flashcards || []).filter((c) => !c.known).length;
  const dueNow = (list) => list.flatMap((p) => p.flashcards || []).filter((c) => Review.isDue(c));
  const save = (p) => Store.put(p).then(() => { if (Store.failed) $('#saved').textContent = 'Can’t save in this browser'; });
  let toastTimer;
  function tell(text) { toast.textContent = text; toast.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('on'), 3000); }

  // ---- reading server ----
  let hosted = false;    // the website without a GPU behind it: only the test pages, from their saved results
  async function health() {
    let again = 0;
    try {
      const h = await (await fetch('/api/health')).json();
      hosted = !!h.hosted;
      if (hosted) { notice = { text: 'Only our test photos work on this website. You’ll see what Patram read from them earlier, not a live reading.', link: [PHOTOS, 'Get the test photos'] }; $('#loading-title').textContent = 'Opening Patram’s saved result'; }
      else if (h.error) notice = { bad: true, text: 'Patram failed to load on the server, so new pages can’t be read right now.' };
      else if (h.demo) notice = { text: 'Demo mode: Patram isn’t running here, so only the nine test pages can be read.' };
      else if (!h.ready) { notice = { text: 'Patram is still loading. Pages you add will wait in line.' }; again = 3000; }
      else notice = null;
    } catch { notice = { bad: true, text: 'Can’t reach the reading server. You can still study the pages you have.' }; again = 10000; }
    const el = $('#notice');
    if (el) el.outerHTML = noticeHTML();
    if (again) setTimeout(health, again);
  }
  const guestsHTML = () => (guests.length ? `<div class="stale"><p>${plural(guests.length, 'note')} ${guests.length === 1 ? 'was' : 'were'} added on this browser before you signed in.</p><button class="btn" type="button" data-act="claim">${guests.length === 1 ? 'It’s mine' : 'They’re mine'}</button></div>` : '');
  const noticeHTML = () => `<p id="notice" class="notice${notice?.bad ? ' bad' : ''}" role="status"${notice ? '' : ' hidden'}>${esc(notice?.text)}${notice?.link ? ` <a href="${notice.link[0]}" target="_blank" rel="noopener">${esc(notice.link[1])}</a>` : ''}</p>`;

  // ---- adding pages ----
  let addTo = UNSORTED;
  input.addEventListener('change', () => { add([...input.files], addTo); input.value = ''; });
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  let depth = 0;
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; dropping.hidden = false; } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; dropping.hidden = true; } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; dropping.hidden = true; add([...e.dataTransfer.files]); });
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) add(f); });

  function add(files, subject = UNSORTED) {
    const ok = [], refused = [];
    for (const f of files) {
      if (!TYPES.includes(f.type) && !/\.pdf$/i.test(f.name)) refused.push(`${f.name} isn’t a JPG, PNG, WebP or PDF.`);
      else if (f.size > MAX_MB * 1e6) refused.push(`${f.name} is over ${MAX_MB} MB.`);
      else ok.push({ file: f, subject });
    }
    if (!ok.length) { if (refused.length) tell(refused.join(' ')); return; }
    held = refused;   // the loading screen would cover this message, so it is shown when that closes
    show = subject === UNSORTED ? '' : `s:${subject}`; find = '';   // so the new pages are in view
    location.hash = '#/'; send(ok);
  }

  async function addSamples(btn) {
    btn.disabled = true;
    try {
      send(await Promise.all(SAMPLES.map(async ([name, title, subject]) => {
        const r = await fetch(`assets/notes/${name}.jpg`);
        if (!r.ok) throw new Error();
        return { file: new File([await r.blob()], `${name}.jpg`, { type: 'image/jpeg' }), title, subject };
      })));
    } catch { tell('Couldn’t load the sample pages.'); btn.disabled = false; }
  }

  // one job per file, so a PDF's pages never get mixed up with another file's
  let held = [];
  let batch = null;      // the pages the loading screen is following
  function send(items) {
    const t = Date.now(), fresh = !batch;
    batch = batch || crypto.randomUUID();
    for (const [i, it] of items.entries()) {
      const p = { id: crypto.randomUUID(), added: t - i, sent: t, name: it.file.name, title: it.title || tidy(it.file.name), named: !!it.title,
        subject: it.subject, status: 'working', step: 'uploading', batch, owner: me };
      if (it.file.type.startsWith('image/')) thumbs[p.id] = URL.createObjectURL(it.file);
      pages.push(p);
      upload(p, it.file);
    }
    sort(); changed();
    if (!fresh) return;
    const id = batch, mine = () => pages.filter((p) => p.batch === id);
    Loading.start({ pages: mine, label: (p) => stepOf(p), done: () => {
      batch = null;
      const list = mine();
      const news = [...held, ...(list.length && list.every((p) => p.status === 'error') ? [list[0].error] : [])];
      held = [];
      if (news.length) tell(news.join(' '));
      if (route()[0] === 'library' && list[0]) $(`[data-row="${list[0].id}"]`, view)?.scrollIntoView({ block: 'nearest' });
    } });
  }
  const sort = () => pages.sort((a, b) => b.added - a.added);
  const tidy = (name) => name.replace(/\.(jpe?g|png|webp|pdf)(?= p\d+$|$)/i, '').replace(/^\d\d_/, '').replace(/_/g, ' ').replace(/ p(\d+)$/, ', page $1');

  async function upload(p, file) {
    const body = new FormData();
    body.append('files', file, file.name);
    try {
      await checked;
      if (hosted) return await fromSaved(p, file);
      const r = await fetch('/api/jobs', { method: 'POST', body });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || `The server said ${r.status}.`);
      const job = await r.json();
      Object.assign(p, { job: job.id, index: 0, step: 'queued' });
      const group = [p];
      for (let i = 1; i < job.pages; i++) {
        const more = { ...p, id: crypto.randomUUID(), index: i, added: p.added - i / 1000 };
        pages.push(more); group.push(more);
      }
      sort(); group.forEach(save); changed();
      follow(job.id);
    } catch (e) { fail(p, e instanceof TypeError ? 'Can’t reach the reading server. Add the page again when it’s back.' : e.message); }
  }

  async function fromSaved(p, file) {
    const sum = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    const id = [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
    const copies = await fetch('saved/copies.json').then((x) => x.json()).catch(() => ({}));   // the same photos, saved by another program
    const r = await fetch(`saved/${copies[id] || id}.json`);
    if (!r.ok) return fail(p, 'This website can only open the photos in our “photos-to-try” folder, and only as the exact files you download from it. Patram needs a GPU to read a new photo, and this free website doesn’t have one.');
    const got = await r.json();
    for (const step of ['reading', 'writing quiz']) { p.step = step; changed(p.id); await wait(500); }
    take(p, got);
  }

  function fail(p, message) { Object.assign(p, { status: 'error', error: message }); save(p); changed(p.id); }

  async function follow(id) {
    const mine = () => pages.filter((p) => p.job === id && p.status === 'working');
    while (mine().length) {
      let job;
      try {
        const r = await fetch(`/api/jobs/${id}`);
        if (r.status === 404) { mine().forEach((p) => fail(p, 'The server restarted before this page was read. Add it again.')); return; }
        if (!r.ok) throw new Error();
        job = await r.json();
      } catch { await wait(2500); continue; }
      for (const p of mine()) take(p, job.pages[p.index]);
      await wait(job.status === 'queued' ? 1200 : 700);
    }
  }

  function take(p, got) {
    if (!got) return fail(p, 'The server lost this page. Add it again.');
    if (got.status === 'error') return fail(p, got.error || 'Something went wrong while reading this page.');
    if (got.status !== 'done') { if (p.step !== got.step) { p.step = got.step; changed(p.id); } return; }
    if (got.read === false) return fail(p, got.transcription);
    const { name, status, step, ...result } = got;
    Object.assign(p, result, { status: 'done', name });
    if (!p.named) p.title = heading(p.notes) || tidy(name);
    if (thumbs[p.id] && p.preview) { URL.revokeObjectURL(thumbs[p.id]); delete thumbs[p.id]; }
    save(p); changed(p.id);
  }
  const plain = (md) => String(md || '').replace(/ ?\{\{(check|diagram)\}\}/g, '');
  const heading = (md) => (/^#{1,3}\s+(.{3,70})$/m.exec(plain(md))?.[1] || '').replace(/[*_$#]|\[[^\]]*\]/g, '').replace(/[\s:\-]+$/, '').trim();

  // redraw only when the screen on show depends on what changed: never under a study session
  function changed(id) {
    const [name, arg] = route();
    if (name === 'library' || (name === 'page' && arg === id && !writing)) draw(false);
  }

  // ---- routes ----
  function route() {
    const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    return [name || 'library', ...rest];
  }
  let arriving;
  function draw(moved = true) {
    keep(); writing?.editor?.close();
    const [name, ...args] = route();
    if (!(name === 'page' && args[1] === 'notes' && args[2] === 'edit')) writing = null;
    const at = document.activeElement, focus = !moved && at?.dataset?.key;
    const caret = focus && at.matches('input[type="text"], input[type="search"]') ? [at.selectionStart, at.selectionEnd] : null;
    const typed = $('[data-editor] input', view);
    if (editing && typed) editing.value = typed.value;   // a page finishing must not wipe a half-typed name
    const screens = { library, page: pageView, cards: cardsView, review: reviewView, quiz: quizView, learn: learnView };
    document.body.dataset.screen = screens[name] ? name : 'library';
    (screens[name] || library)(...args);
    const heap = $('[data-pile]', view);
    if (heap) { if (window.Fx) Fx.pile(heap, +heap.dataset.pile); else heap.hidden = true; }
    clearTimeout(arriving); view.classList.toggle('arrive', moved);
    if (moved) { document.querySelectorAll('.go, .row-note').forEach((el, i) => el.style.setProperty('--n', i)); arriving = setTimeout(() => view.classList.remove('arrive'), 900); }
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === (name === 'page' || name === 'learn' ? 'library' : name === 'review' ? 'cards' : name)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${$('h1', view)?.textContent || 'Your notes'} · SnapStudy`;
    if (focus) {
      const el = $(`[data-key="${CSS.escape(focus)}"]`, view);
      el?.focus({ preventScroll: true });
      if (el && caret) el.setSelectionRange(...caret);
    }
    if (moved) { const m = $('mark', view); if (m) m.scrollIntoView({ block: 'center' }); else scrollTo(0, 0); }
  }
  addEventListener('hashchange', () => { session = menu = editing = null; draw(); view.focus({ preventScroll: true }); });

  // ---- your notes ----
  const picture = (p, alt = '') => (p.preview || thumbs[p.id] ? `<img src="${esc(p.preview || thumbs[p.id])}" alt="${esc(alt)}">` : '<span class="blank" aria-hidden="true"></span>');

  function library() {
    if (!pages.length) {
      view.innerHTML = `
        <header class="top"><div><h1>Your notes</h1><p class="sub">Photograph a page of class notes. The Patram vision model reads it, and you get revision notes, flashcards and a quiz.</p></div></header>
        <button class="drop" type="button" data-act="add"><span class="plus" aria-hidden="true"></span><strong>Add your first pages</strong><span>JPG, PNG, WebP or PDF. You can also drop or paste them.</span></button>
        <p class="after-drop">No notes to hand? <button class="text-btn" type="button" data-act="samples">Try three sample pages</button></p>
        ${guestsHTML()}${noticeHTML()}`;
      return;
    }
    if (show.startsWith('s:') && !subjects().includes(show.slice(2))) show = '';
    const ready = scoped(show), left = toLearn(ready), cards = ready.flatMap((p) => p.flashcards || []).length;
    const all = ready.flatMap((p) => p.flashcards || []), due = dueNow(ready).length, soon = Review.next(all);
    const qs = ready.flatMap((p) => p.quiz || []), right = qs.filter((q) => q.last === true).length, tried = qs.filter((q) => q.last !== undefined).length;
    const to = (kind) => `#/${kind}${show ? `/${encodeURIComponent(show)}` : ''}`;
    const chip = (v, label, n, colour) => `<button class="chip" type="button" data-act="show" data-show="${esc(v)}" data-key="show-${esc(v)}" aria-pressed="${v === show}"${colour ? ` data-tint="${colour}"` : ''}>${esc(label)} <span class="count">${n}</span></button>`;
    view.innerHTML = `
      <header class="top">
        <div><h1>Your notes</h1><p class="sub">${plural(pages.length, 'note')} in ${plural(subjects().length, 'subject')}</p></div>
        <button class="btn bubble" type="button" data-act="add"${show.startsWith('s:') ? ` data-subject="${esc(show.slice(2))}"` : ''} data-key="add">Add pages</button>
      </header>
      ${guestsHTML()}${noticeHTML()}
      ${cards || qs.length ? `<div class="next">
        ${due || soon ? `<a class="go" href="${to('review')}" data-key="go-review"><span class="big">${due ? `${plural(due, 'card')} due today` : 'Nothing due today'}</span><span class="quiet">${due ? 'A quick look now keeps them in your head' : `${plural(soon.count, 'card')} ${soon.count === 1 ? 'comes' : 'come'} back ${Review.when(soon.due)}`}</span><span class="cta">${due ? 'Start today’s review' : 'See your review'}</span></a>` : ''}
        ${cards ? `<a class="go" href="${to('cards')}" data-key="go-cards"><span class="big">${left ? `${plural(left, 'card')} to learn` : 'Every card learnt'}</span><span class="meter" aria-hidden="true"><i style="width:${Math.round((1 - left / cards) * 100)}%"></i></span><span class="quiet">${cards - left} of ${cards} learnt</span><span class="cta">${left ? 'Study flashcards' : 'Go through them again'}</span></a>` : ''}
        ${qs.length ? `<a class="go" href="${to('quiz')}" data-key="go-quiz"><span class="big">${plural(qs.length, 'quiz question')}</span><span class="meter" aria-hidden="true"><i style="width:${Math.round(right / qs.length * 100)}%"></i></span><span class="quiet">${tried ? `${right} of ${tried} answered right last time` : 'Not tried yet'}</span><span class="cta">${tried ? 'Take it again' : 'Start the quiz'}</span></a>` : ''}
      </div>` : ''}
      <div class="tools">
        <div class="chips" role="group" aria-label="Show">${chip('', 'All', pages.length)}${chip('b', 'Bookmarked', pages.filter((p) => p.bookmarked).length)}${subjects().map((x) => chip(`s:${x}`, x, pages.filter((p) => p.subject === x).length, tint(x))).join('')}</div>
        <input class="find" type="search" data-find data-key="find" aria-label="Search your notes" placeholder="Search your notes" value="${esc(find)}">
        <label class="scope"><span class="quiet">Order</span><select data-order data-key="order">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${k === order ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <div id="list">${listHTML()}</div>`;
  }

  // ---- the numbered list ----
  const sent = (p) => p.sent ?? Math.ceil(p.added);
  const byAge = (a, b) => sent(a) - sent(b) || b.added - a.added;   // pages of one upload keep their page order
  const BY = {
    oldest: byAge,
    newest: (a, b) => sent(b) - sent(a) || b.added - a.added,
    title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }) || byAge(a, b),
    mine: (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || byAge(a, b),
  };
  const inShow = (p) => !show || (show === 'b' ? p.bookmarked : p.subject === show.slice(2));
  const matches = (p) => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    const text = words.length ? `${p.title} ${p.subject} ${plain(p.notes)} ${p.transcription || ''}`.toLowerCase() : '';
    return words.every((w) => text.includes(w));
  };
  function groups() {
    const list = pages.filter((p) => inShow(p) && matches(p)).sort(BY[order]);
    return [list.filter((p) => p.pinned), list.filter((p) => !p.pinned)];
  }
  function listHTML() {
    const [pinned, rest] = groups();
    if (!pinned.length && !rest.length) {
      return find.trim() ? empty('Nothing matches that', 'Try a different word, or choose All above.')
        : empty('No bookmarks yet', 'Press the bookmark beside any note to keep it here.');
    }
    const ol = (list, from) => `<ol class="rows" role="list" start="${from}">${list.map((p, i) => row(p, from + i, i > 0, i < list.length - 1)).join('')}</ol>`;
    return `${pinned.length ? `<h2>Pinned</h2>${ol(pinned, 1)}` : ''}${rest.length ? `${pinned.length ? '<h2>Other notes</h2>' : ''}${ol(rest, pinned.length + 1)}` : ''}`;
  }

  const ICONS = {
    pin: '<path d="M7 3h6l-.7 5.200 2.700 2.800H5l2.700-2.800zM10 11v6"/>',
    bookmark: '<path d="M5.500 3h9v14L10 13.600 5.500 17z"/>',
    more: '<path d="M4.500 10h.01M10 10h.01M15.500 10h.01"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[name]}</svg>`;
  const marks = (p) => ['bookmark', 'pin'].map((k) => {
    const on = !!p[k === 'pin' ? 'pinned' : 'bookmarked'], word = k === 'pin' ? 'Pin' : 'Bookmark';
    return `<button class="icon ${k}" type="button" data-act="${k}" data-id="${p.id}" data-key="${k}-${p.id}" aria-pressed="${on}" aria-label="${word} ${esc(p.title)}" title="${on ? (k === 'pin' ? 'Unpin' : 'Remove bookmark') : word}">${icon(k)}</button>`;
  }).join('');
  const editor = (p) => {
    const title = editing.what === 'title';
    return `<form class="editor" data-editor><label>${title ? 'Title' : 'Subject'}<input type="text" data-key="editor" maxlength="${title ? 80 : 40}" autocomplete="off"${title ? '' : ' list="edit-subjects" placeholder="Such as Physics"'} value="${esc(editing.value)}"></label>
      ${title ? '' : `<datalist id="edit-subjects">${subjects().filter((x) => x !== UNSORTED).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`}
      <button class="btn" type="submit">Save</button><button class="btn plain" type="button" data-act="edit-cancel">Cancel</button></form>`;
  };
  const isEditing = (p, what) => editing?.id === p.id && (!what || editing.what === what);

  function row(p, n, up, down) {
    const c = p.flashcards?.length || 0, q = p.quiz?.length || 0, open = menu === p.id;
    const line = p.status === 'working' ? `<span class="busy">${esc(stepOf(p))}</span>`
      : p.status === 'error' ? '<span class="bad-text">Not read</span>'
      : `${esc(p.subject)}, added ${new Date(p.added).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
    const item = (act, label, extra = '') => `<button type="button" data-act="${act}" data-id="${p.id}" data-key="${act}${extra.match(/data-\w+="(\w+)"/)?.[1] || ''}-${p.id}" ${extra}>${label}</button>`;
    const scope = encodeURIComponent(`p:${p.id}`);
    return `<li class="row-note" data-row="${p.id}" data-tint="${tint(p.subject)}" data-status="${p.status}">
      <span class="num" aria-hidden="true">${n}</span><span class="shot">${picture(p)}</span>
      <div class="what">${isEditing(p) ? editor(p) : `<a class="sheet" href="#/page/${p.id}" data-key="${p.id}" data-status="${p.status}">${esc(p.title)}</a><p class="quiet">${line}</p>`}</div>
      <div class="study-links">${p.status === 'done' ? `<a class="learn" href="#/learn/${p.id}" data-key="learn-${p.id}" aria-label="Learn ${esc(p.title)}">Learn</a>` : ''}${c ? `<a href="#/cards/${scope}" data-key="cards-${p.id}" aria-label="Flashcards for ${esc(p.title)}, ${c}">Flashcards <span class="count">${c}</span></a>` : ''}${q ? `<a href="#/quiz/${scope}" data-key="quiz-${p.id}" aria-label="Quiz for ${esc(p.title)}, ${plural(q, 'question')}">Quiz <span class="count">${q}</span></a>` : ''}</div>
      <div class="icons">${marks(p)}<button class="icon more" type="button" data-act="more" data-id="${p.id}" data-key="more-${p.id}" aria-expanded="${open}" aria-label="More for ${esc(p.title)}" title="More">${icon('more')}</button>
        ${open ? `<div class="menu" role="group" aria-label="${esc(p.title)}">${p.status === 'done' ? `<a href="#/page/${p.id}/notes/edit">Edit notes</a>` : ''}${item('edit', 'Rename', 'data-what="title"')}${item('edit', 'Change subject', 'data-what="subject"')}${item('move', 'Move up', `data-by="up"${up ? '' : ' disabled'}`)}${item('move', 'Move down', `data-by="down"${down ? '' : ' disabled'}`)}${item('delete', 'Delete')}</div>` : ''}</div>
    </li>`;
  }

  // ---- one page ----
  const TABS = { notes: 'Notes', cards: 'Flashcards', quiz: 'Quiz', read: 'What Patram read' };
  const source = (p, claim, ref) => {
    const t = trace(p, claim);
    // a diagram line is Patram's wording, not the student's, and run 1 caught it expanding a label wrongly: say so
    const drawn = t?.part === 'diagram';
    return t ? `<a class="source${drawn ? ' drawn' : ''}" href="#/page/${p.id}/${t.part === 'notes' ? 'notes' : 'read'}/${ref}"><span class="quiet">${drawn ? 'How Patram described your diagram, so check it:' : t.part === 'notes' ? 'From your notes' : 'From your page'}</span> <q>${inline(quote(t.line))}</q></a>`
      : '<p class="source none">No single line of your page matches this. Check it before you learn it.</p>';
  };
  const check = (item) => (item.grounding?.status === 'check' ? '<p class="check">Check this one: only part of it is in your notes.</p>' : '');
  const cardClaim = (c) => `${c.front} ${c.back}`;
  const quizClaim = (q) => `${q.question} ${q.options[q.answer]}`;

  function pageView(id, tab = 'notes', ref = '') {
    const p = page(id);
    if (!p) { view.innerHTML = '<header class="top"><div><h1>Page not found</h1><p class="sub">It may have been deleted, or added in another browser.</p></div></header><a class="btn" href="#/">Back to your notes</a>'; return; }
    if (!TABS[tab]) tab = 'notes';
    const count = { cards: p.flashcards?.length, quiz: p.quiz?.length };
    let body;
    if (p.status === 'working') body = `<div class="waiting"><p class="busy">${esc(stepOf(p))}</p><p class="quiet">A page usually takes under a minute. You can leave this screen; it keeps going.</p><span class="line"></span><span class="line"></span><span class="line short"></span></div>`;
    else if (p.status === 'error') body = `<div class="empty"><h2>This page wasn’t read</h2><p>${esc(p.error)}</p></div>`;
    else body = `<nav class="tabs" aria-label="This page">${Object.entries(TABS).map(([k, v]) => `<a href="#/page/${p.id}/${k}" data-key="tab-${k}"${k === tab ? ' aria-current="page"' : ''}>${v}${count[k] ? ` <span class="count">${count[k]}</span>` : ''}</a>`).join('')}</nav>
      <div class="pane">${stale(p)}${panes[tab](p, ref)}</div>`;
    view.innerHTML = `
      <a class="back" href="#/">Your notes</a>
      <header class="top">${isEditing(p, 'title') ? `<h1 class="unseen">${esc(p.title)}</h1>${editor(p)}` : `<h1>${esc(p.title)}</h1>`}
        <div class="icons">${p.status === 'done' && !isEditing(p) ? `<a class="btn" href="#/learn/${p.id}" data-key="learn">${p.lesson?.at ? 'Carry on learning' : p.lesson?.finished ? 'Learn it again' : 'Learn this'}</a>` : ''}${isEditing(p) ? '' : `<button class="btn plain" type="button" data-act="edit" data-what="title" data-id="${p.id}" data-key="more-${p.id}">Rename</button>`}${marks(p)}</div></header>
      <div class="split" data-tint="${tint(p.subject)}">
        <div class="photo"><div class="shot">${picture(p, `Photo of your page: ${p.title}`)}</div>
          <label class="field">Subject<input type="text" data-edit="subject" data-key="subject" maxlength="40" list="subjects" placeholder="Such as Physics" value="${p.subject === UNSORTED ? '' : esc(p.subject)}"></label>
          <datalist id="subjects">${subjects().filter((s) => s !== UNSORTED).map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
          <button class="text-btn danger" type="button" data-act="delete" data-id="${p.id}">Delete note</button>
        </div>
        <div class="study">${body}</div>
      </div>`;
    if (tab === 'notes') drawn(p);
    if ($('#editor', view)) startWriting(p);
  }

  const drawn = (p) => { if (p?.drawings?.length) Drawings.fill(view, p.drawings); };
  const empty = (title, text) => `<div class="empty"><h2>${title}</h2><p>${text}</p></div>`;
  const dropped = (r, what) => (r?.dropped ? `<p class="quiet dropped">${plural(r.dropped, what)} left out because ${r.dropped === 1 ? 'it wasn’t' : 'they weren’t'} usable or backed by your notes.</p>` : '');
  // the page's own title is already at the top of the screen
  const untitled = (p, md = p.notes) => (heading(md) === p.title ? md.replace(/^\s*#{1,3}\s+.*\n/, '') : md);
  // new until answered once, then learning until "Got it"
  function stages(cards) {
    const n = [cards.filter((c) => c.known === undefined).length, cards.filter((c) => c.known === false).length, cards.filter((c) => c.known).length];
    if (n[2] === cards.length) return 'You’ve learnt all of these';
    return ['new', 'still learning', 'learnt'].map((word, i) => n[i] && `${n[i]} ${word}`).filter(Boolean).join(', ');
  }
  const panes = {
    notes: (p, ref) => {
      if (ref === 'edit') {
        return `<div class="pane-head"><p class="quiet">Changes save as you type.</p><div class="row"><button class="btn plain" type="button" data-act="write-cancel" data-id="${p.id}">Undo my changes</button><a class="btn" href="#/page/${p.id}/notes">Done</a></div></div>
          <div id="editor"></div>${p.first !== undefined && p.first !== p.notes ? `<p><button class="text-btn" type="button" data-act="write-first" data-id="${p.id}">Go back to the notes SnapStudy first made</button></p>` : ''}`;
      }
      const item = ref && (ref[0] === 'c' ? p.flashcards : p.quiz)?.[+ref.slice(1)], t = item && trace(p, ref[0] === 'c' ? cardClaim(item) : quizClaim(item));
      return `${p.writer_error ? '<p class="check">The notes writer wasn’t available, so this is the plain text Patram read.</p>' : ''}
        <div class="row"><a class="btn plain" href="#/page/${p.id}/notes/edit" data-key="write">Edit notes</a><button class="btn plain" type="button" data-act="copy" data-id="${p.id}" data-what="notes">Copy notes</button></div>
        <div class="text">${block(untitled(p, t?.part === 'notes' ? markLine(p.notes, t.at) : p.notes)) || '<p class="quiet">These notes are empty.</p>'}</div>${Drawings.html(p.drawings)}`;
    },
    cards: (p) => (!p.flashcards?.length ? empty('No flashcards from this page', 'Nothing here made a clear question and answer. The revision notes are still there.') + dropped(p.flashcard_report, 'card')
      : `<div class="pane-head"><p>${stages(p.flashcards)}</p><a class="btn" href="#/cards/${encodeURIComponent(`p:${p.id}`)}">Study these</a></div>
        <ul class="pairs">${p.flashcards.map((c, i) => `<li><h3>${inline(c.front)}</h3><p>${inline(c.back)}</p>${check(c)}${source(p, cardClaim(c), `c${i}`)}</li>`).join('')}</ul>${dropped(p.flashcard_report, 'card')}`),
    quiz: (p) => (!p.quiz?.length ? empty('No quiz from this page', 'There weren’t enough separate facts here for fair wrong answers.') + dropped(p.quiz_report, 'question')
      : `<div class="pane-head"><p>${plural(p.quiz.length, 'question')}</p><a class="btn" href="#/quiz/${encodeURIComponent(`p:${p.id}`)}">Start the quiz</a></div>
        <ul class="pairs">${p.quiz.map((q) => `<li><h3>${inline(q.question)}</h3><p class="quiet">${q.last === undefined ? 'Not tried yet' : q.last ? 'Right last time' : 'Wrong last time'}</p></li>`).join('')}</ul>${dropped(p.quiz_report, 'question')}`),
    read: (p, ref) => {
      const item = ref && (ref[0] === 'c' ? p.flashcards : p.quiz)?.[+ref.slice(1)];
      const t = item && trace(p, ref[0] === 'c' ? cardClaim(item) : quizClaim(item));
      const md = (part) => (t?.part === part ? markLine(p[part], t.at) : p[part]);
      return `${(p.flags || []).length ? `<ul class="flags">${p.flags.map((f) => `<li>${esc(f.message)}</li>`).join('')}</ul>` : ''}
        <div class="text">${block(md('transcription'))}</div>
        ${p.diagram ? `<h2 class="part">The diagram</h2><div class="text">${block(md('diagram'))}</div>` : ''}
        <p><button class="text-btn" type="button" data-act="copy" data-id="${p.id}" data-what="read">Copy text</button></p>`;
    },
  };

  // ---- changing a note's text ----
  function startWriting(p) {
    if (writing?.id !== p.id) writing = { id: p.id, before: { notes: p.notes, basis: p.basis, first: p.first, lesson: p.lesson } };
    const shown = untitled(p);
    writing.top = p.notes.slice(0, p.notes.length - shown.length);   // the title line, which is changed with Rename instead
    writing.dirty = false;
    let timer;
    writing.editor = Editor.open($('#editor', view), shown, () => { writing.dirty = true; clearTimeout(timer); timer = setTimeout(keep, 500); });
  }
  function keep() {
    const p = writing?.dirty && page(writing.id);
    if (!p) return;
    writing.dirty = false;
    setNotes(p, writing.top + writing.editor.read());
  }
  function setNotes(p, md) {
    if (md === p.notes) return;
    p.first ??= p.notes;    // what SnapStudy made
    p.basis ??= p.notes;    // what the cards and quiz were made from
    p.notes = md;
    if (p.lesson) p.lesson = { ...p.lesson, at: 0 };   // its steps have moved
    save(p);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', keep);

  // ---- new cards and quiz from changed notes ----
  function stale(p) {
    if (route()[3] === 'edit') return '';
    if (p.remake) return `<p class="stale busy" role="status">Making new flashcards and a new quiz. You can carry on using SnapStudy.</p>`;
    if (p.basis === undefined || p.basis === p.notes) return '';
    return `<div class="stale"><p>${p.remake_error ? esc(p.remake_error) : 'You’ve changed these notes since the flashcards and quiz were made.'}</p><button class="btn" type="button" data-act="remake" data-id="${p.id}">${p.remake_error ? 'Try again' : 'Make new ones'}</button></div>`;
  }
  async function remake(p) {
    if (hosted) { p.remake_error = 'New flashcards can’t be made on this website yet, because no writer is connected to it.'; changed(p.id); return; }
    p.remake = 'sending'; p.remake_from = p.notes; delete p.remake_error; changed(p.id);
    try {
      const r = await fetch('/api/remake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes: plain(p.notes) }) });
      if (!r.ok) throw new Error(r.status === 422 ? 'These notes are too long, or empty, so new cards can’t be made from them.' : 'The server couldn’t make new ones.');
      p.remake = (await r.json()).id; save(p);
      await followRemake(p);
    } catch (e) { remade(p, null, e instanceof TypeError ? 'Can’t reach the server, so your old flashcards and quiz are still here.' : e.message); }
  }
  async function followRemake(p) {
    for (;;) {
      let job;
      try {
        const r = await fetch(`/api/jobs/${p.remake}`);
        if (r.status === 404) return remade(p, null, 'The server restarted before the new ones were ready.');
        if (!r.ok) throw new Error();
        job = await r.json();
      } catch { await wait(2500); continue; }
      const got = job.pages[0];
      if (got.status === 'error') return remade(p, null, 'Something went wrong, so your old flashcards and quiz are still here.');
      if (got.status === 'done') return remade(p, got);
      await wait(900);
    }
  }
  function remade(p, got, error) {
    if (got) {
      // a card or question that came out the same keeps what the student had learnt
      for (const c of got.flashcards) { const old = p.flashcards?.find((o) => o.front === c.front && o.back === c.back); if (old?.known !== undefined) for (const k of ['known', 'step', 'due', 'on']) if (old[k] !== undefined) c[k] = old[k]; }
      for (const q of got.quiz) { const old = p.quiz?.find((o) => o.question === q.question && o.options[o.answer] === q.options[q.answer]); if (old?.last !== undefined) q.last = old.last; }
      const { flashcards, flashcard_report, quiz, quiz_report } = got;
      Object.assign(p, { flashcards, flashcard_report, quiz, quiz_report, basis: p.remake_from });
      // a drawing of the student's own diagram can't be redrawn from the notes alone, so it stays
      if (got.drawings && (got.drawings.length || !p.diagram)) p.drawings = got.drawings;
      if (p.lesson) p.lesson = { ...p.lesson, at: 0 };
      tell('Your new flashcards and quiz are ready');
    } else p.remake_error = error;
    delete p.remake; delete p.remake_from;
    if (page(p.id)) { save(p); changed(p.id); }
  }

  // ---- studying: which pages a run covers ----
  function scoped(scope = '') {
    if (scope.startsWith('p:')) { const p = page(scope.slice(2)); return p?.status === 'done' ? [p] : []; }
    if (scope === 'b') return done().filter((p) => p.bookmarked);
    if (scope.startsWith('s:')) return done().filter((p) => p.subject === scope.slice(2));
    return done();
  }
  function picker(kind, scope, field) {
    const opt = (v, label, n) => `<option value="${esc(v)}"${v === scope ? ' selected' : ''}>${esc(label)} (${n})</option>`;
    const n = (list) => list.reduce((a, p) => a + (p[field]?.length || 0), 0);
    const withAny = done().filter((p) => p[field]?.length);
    return `<label class="scope"><span class="quiet">From</span><select data-scope="${kind}" data-key="scope">${opt('', 'All your notes', n(withAny))}${scope === 'b' || withAny.some((p) => p.bookmarked) ? opt('b', 'Bookmarked notes', n(withAny.filter((p) => p.bookmarked))) : ''}
      <optgroup label="Subjects">${[...new Set(withAny.map((p) => p.subject))].map((s) => opt(`s:${s}`, s, n(withAny.filter((p) => p.subject === s)))).join('')}</optgroup>
      <optgroup label="Notes">${withAny.map((p) => opt(`p:${p.id}`, p.title, n([p]))).join('')}</optgroup></select></label>`;
  }
  const nothing = (title, kind) => {
    view.innerHTML = `<header class="top"><div><h1>${title}</h1></div></header>${empty(`No ${kind} here yet`, 'They’re made from the pages you add.')}<p><a class="btn" href="#/">Go to your notes</a></p>`;
  };
  const progress = (n, total) => `<div class="meter wide" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}"><i style="width:${(n / total) * 100}%"></i></div>`;

  // ---- flashcards ----
  const reviewView = (scope = '') => cardsView(scope, true);
  function cardsView(scope = '', daily = false) {
    const title = daily ? 'Today’s review' : 'Flashcards';
    const all = scoped(scope).flatMap((p) => (p.flashcards || []).map((c, i) => ({ p, c, i })));
    if (!all.length) return nothing(title, 'flashcards');
    if (session?.kind !== 'cards') {
      const left = all.filter((x) => (daily ? Review.isDue(x.c) : !x.c.known));
      const queue = left.length || daily ? left : all;
      session = { kind: 'cards', queue, open: false, learnt: 0, total: queue.length, again: 0 };
    }
    const s = session, x = s.queue[0];
    const head = `<header class="top"><div><h1>${title}</h1>${daily ? '<p class="sub">Cards you know come back after 1, 3, 7 and 16 days. A card you miss comes back tomorrow.</p>' : ''}</div>${picker(daily ? 'review' : 'cards', scope, 'flashcards')}</header>`;
    if (!x && daily) {
      const soon = Review.next(all.map((y) => y.c)), fresh = all.filter((y) => y.c.known === undefined).length;
      view.innerHTML = `${head}<div class="finish">${s.total ? `<div class="pile" data-pile="${s.total}" aria-hidden="true"></div>` : ''}<h2>${s.total ? `That’s today’s review done` : 'Nothing is due today'}</h2><p>${s.total ? `You went through ${plural(s.total, 'card')}. ` : ''}${soon ? `${plural(soon.count, 'card')} ${soon.count === 1 ? 'comes' : 'come'} back ${Review.when(soon.due)}.` : 'Study some flashcards first, and they’ll come back here on the right day.'}</p><div class="row"><a class="btn" href="#/cards${scope ? `/${encodeURIComponent(scope)}` : ''}" data-key="main">${fresh ? `Learn ${plural(fresh, 'new card')}` : 'Go to flashcards'}</a></div></div>`;
      return;
    }
    if (!x) {
      view.innerHTML = `${head}<div class="finish"><div class="pile" data-pile="${s.total}" aria-hidden="true"></div><h2>${plural(s.total, 'card')} learnt</h2><p>${s.again ? `You sent ${plural(s.again, 'card')} round again before getting there.` : 'All of them first time.'}</p><div class="row"><button class="btn" type="button" data-act="cards-restart" data-key="main">Go through them again</button><a class="btn plain" href="#/quiz${scope ? `/${encodeURIComponent(scope)}` : ''}">Try the quiz</a></div></div>`;
      return;
    }
    view.innerHTML = `${head}${progress(s.learnt, s.total)}
      <div class="stage" data-tint="${tint(x.p.subject)}">
        <button class="card${s.open ? ' open' : ''}" type="button" data-act="flip" data-key="main" aria-label="${s.open ? 'Show the question' : 'Show the answer'}" aria-describedby="face">
          <span class="face" id="face" aria-live="polite">${inline(s.open ? x.c.back : x.c.front)}</span>
          <span class="card-foot">${s.open ? esc(x.p.title) : 'Show the answer'}</span>
        </button>
        ${s.open ? `${check(x.c)}${source(x.p, cardClaim(x.c), `c${x.i}`)}
          <div class="row answers"><button class="btn plain" type="button" data-act="again">Again <kbd>1</kbd></button><button class="btn" type="button" data-act="got">Got it <kbd>2</kbd></button></div>` : ''}
      </div>
      <p class="quiet left">${plural(s.queue.length, 'card')} left</p>`;
  }
  function answerCard(known) {
    const s = session, x = s.queue.shift();
    Review.mark(x.c, known); save(x.p);
    if (known) s.learnt++; else { s.again++; s.queue.push(x); }
    s.open = false; redraw();
  }
  function redraw() { draw(false); $('[data-key="main"]', view)?.focus({ preventScroll: true }); }

  // ---- quiz ----
  function quizView(scope = '') {
    const all = scoped(scope).flatMap((p) => (p.quiz || []).map((q, i) => ({ p, q, i })));
    if (!all.length) return nothing('Quiz', 'quiz questions');
    if (session?.kind !== 'quiz') session = { kind: 'quiz', list: all, at: 0, picked: null, missed: [] };
    const s = session, x = s.list[s.at];
    const head = `<header class="top"><div><h1>Quiz</h1></div>${picker('quiz', scope, 'quiz')}</header>`;
    if (!x) {
      const right = s.list.length - s.missed.length;
      view.innerHTML = `${head}<div class="finish"><div class="pile" data-pile="${right}" aria-hidden="true"></div><h2>${right} of ${s.list.length} right</h2>
        ${s.missed.length ? `<p>Worth another look:</p><ul class="pairs">${s.missed.map(({ p, q, i }) => `<li><h3>${inline(q.question)}</h3><p>${inline(q.options[q.answer])}</p>${source(p, quizClaim(q), `q${i}`)}</li>`).join('')}</ul>` : '<p>Nothing to go back over.</p>'}
        <div class="row">${s.missed.length ? '<button class="btn" type="button" data-act="quiz-missed" data-key="main">Retry the ones you missed</button>' : ''}<button class="btn${s.missed.length ? ' plain' : ''}" type="button" data-act="quiz-restart"${s.missed.length ? '' : ' data-key="main"'}>Take it again</button></div></div>`;
      return;
    }
    const { p, q } = x, answered = s.picked !== null;
    view.innerHTML = `${head}${progress(s.at + (answered ? 1 : 0), s.list.length)}
      <div class="ask"><p class="quiet">Question ${s.at + 1} of ${s.list.length}, from ${esc(p.title)}</p>
        <h2 id="question">${inline(q.question)}</h2>
        <div class="options" role="group" aria-labelledby="question">${q.options.map((o, k) => {
          const state = !answered ? '' : k === q.answer ? ' right' : k === s.picked ? ' wrong' : ' rest';
          return `<button class="option${state}" type="button" data-act="pick" data-k="${k}"${answered ? ' disabled' : ''}><kbd>${k + 1}</kbd><span>${inline(o)}</span>${state === ' right' ? '<em>Right answer</em>' : state === ' wrong' ? '<em>Your answer</em>' : ''}</button>`;
        }).join('')}</div>
        ${answered ? `<div class="verdict" role="status"><p><strong>${s.picked === q.answer ? 'That’s right.' : 'Not quite.'}</strong></p>${check(q)}${source(p, quizClaim(q), `q${x.i}`)}</div>
          <button class="btn" type="button" data-act="quiz-next" data-key="main">${s.at + 1 < s.list.length ? 'Next question' : 'See your score'}</button>` : ''}
      </div>`;
  }
  function pick(k) {
    const s = session, x = s.list[s.at];
    if (s.picked !== null || !x || k >= x.q.options.length) return;
    s.picked = k; x.q.last = k === x.q.answer; save(x.p);
    if (!x.q.last) s.missed.push(x);
    redraw();
  }

  // ---- a lesson on one note: the steps come from js/lesson.js ----
  function learnView(id) {
    const p = page(id);
    if (p?.status !== 'done') { pageView(id); return; }
    if (session?.kind !== 'learn') {
      const steps = Lesson.build(p), at = p.lesson?.at < steps.length ? p.lesson.at : 0;
      session = { kind: 'learn', p, steps, first: steps.length, at, picked: [], shown: false, right: 0, asked: 0, missed: [] };
    }
    const s = session, x = s.steps[s.at];
    const head = `<a class="back" href="#/page/${p.id}">Back to the note</a><header class="top"><h1>${esc(p.title)}</h1></header>`;
    if (!x) {
      const say = (m) => (m.type === 'recall' ? [m.item.front, m.item.back] : [m.stem || m.ask, m.answers.map((k) => m.options[k]).join(', ')]);
      view.innerHTML = `${head}<div class="finish"><div class="pile" data-pile="${s.right}" aria-hidden="true"></div><h2>${s.asked ? `${s.right} of ${s.asked} right first time` : 'You’ve read the whole note'}</h2>
        ${s.missed.length ? `<p>Go over these before you stop:</p><ul class="pairs">${s.missed.map((m) => { const [q, a] = say(m); return `<li><h3>${inline(q)}</h3><p>${inline(a)}</p></li>`; }).join('')}</ul>` : s.asked ? '<p>Nothing to go back over.</p>' : ''}
        <div class="row">${p.quiz?.length ? `<a class="btn" href="#/quiz/${encodeURIComponent(`p:${p.id}`)}">Take the quiz</a>` : ''}<button class="btn plain" type="button" data-act="learn-restart" data-key="main">Learn it again</button></div></div>`;
      return;
    }
    const next = `<button class="btn" type="button" data-act="learn-next" data-key="main">${s.at + 1 < s.steps.length ? 'Continue' : 'Finish'}</button>`;
    let body;
    if (x.type === 'read') body = `<div class="pane"><h2>${inline(x.title)}</h2><div class="text">${block(x.md)}</div></div>${next}`;
    else if (x.type === 'draw') body = `<div class="pane"><h2>See it drawn</h2>${Drawings.html(p.drawings)}</div>${next}`;
    else {
      const back = x.part ? `<details class="look"><summary>Look back at your notes</summary><div class="text">${block(x.part.md)}</div></details>` : '';
      const from = x.ref ? source(p, x.type === 'recall' ? cardClaim(x.item) : quizClaim(x.item), x.ref) : x.line ? `<p class="source"><span class="quiet">In your notes</span> <q>${inline(x.line)}</q></p>` : '';
      const label = `<p class="quiet">${x.again ? 'Once more, you missed this one' : x.last ? 'Before you finish' : 'Quick check'}</p>`;
      if (x.type === 'recall') {
        body = `<div class="ask">${label}<h2 id="question">${inline(x.item.front)}</h2>${s.shown ? `<p class="told" role="status">${inline(x.item.back)}</p>${from}
          <div class="row answers"><button class="btn plain" type="button" data-act="recall" data-known="">Not yet <kbd>1</kbd></button><button class="btn" type="button" data-act="recall" data-known="1" data-key="main">I knew it <kbd>2</kbd></button></div>`
          : `<button class="btn" type="button" data-act="recall-show" data-key="main">Show the answer</button>${back}`}</div>`;
      } else {
        const many = x.answers.length > 1, good = s.shown && gotIt(x, s.picked);
        body = `<div class="ask">${label}<h2 id="question">${inline(x.ask)}</h2>${x.stem ? `<p class="stem">${inline(x.stem)}</p>` : ''}${many ? `<p class="quiet pick-n">Pick ${x.answers.length}</p>` : ''}
          <div class="options" role="group" aria-labelledby="question">${x.options.map((o, k) => {
            const on = s.picked.includes(k), ok = x.answers.includes(k), state = !s.shown ? (on ? ' on' : '') : ok ? ' right' : on ? ' wrong' : ' rest';
            return `<button class="option${state}" type="button" data-act="learn-pick" data-k="${k}" data-key="opt-${k}"${many ? ` aria-pressed="${on}"` : ''}${s.shown ? ' disabled' : ''}><kbd>${k + 1}</kbd><span>${inline(o)}</span>${s.shown && ok ? `<em>${on ? 'Right' : 'Right answer'}</em>` : s.shown && on ? '<em>Your answer</em>' : ''}</button>`;
          }).join('')}</div>
          ${s.shown ? `<div class="verdict" role="status"><p><strong>${good ? 'That’s right.' : 'Not quite. This one comes back at the end.'}</strong></p>${from}</div>${next}` : back}</div>`;
        if (s.shown && !good && x.again) body = body.replace(' This one comes back at the end.', '');
      }
    }
    view.innerHTML = `${head}${progress(s.at, s.steps.length)}<div class="lesson" data-tint="${tint(p.subject)}">${body}</div>`;
    if (x.type === 'draw') drawn(p);
  }
  const gotIt = (x, picked) => picked.length === x.answers.length && picked.every((k) => x.answers.includes(k));
  function answered(x, good) {   // the first try is what counts; a miss comes round once more at the end
    const s = session;
    if (!x.again) { s.asked++; if (good) s.right++; else { s.missed.push(x); s.steps.push({ ...x, again: true }); } }
    if (x.item) { if (x.type === 'recall') Review.mark(x.item, good); else x.item.last = good; save(s.p); }
  }
  function learnPick(k) {
    const s = session, x = s.steps[s.at];
    if (s.shown || x?.type !== 'pick' || k >= x.options.length) return;
    s.picked = s.picked.includes(k) ? s.picked.filter((o) => o !== k) : [...s.picked, k];
    s.shown = s.picked.length === x.answers.length;
    if (s.shown) { answered(x, gotIt(x, s.picked)); redraw(); } else { draw(false); $(`[data-key="opt-${k}"]`, view)?.focus({ preventScroll: true }); }
  }
  function learnNext() {
    const s = session;
    s.at++; s.picked = []; s.shown = false;
    s.p.lesson = s.at >= s.first ? { at: 0, finished: true } : { ...s.p.lesson, at: s.at };
    save(s.p); redraw(); scrollTo(0, 0);
    if (!$('[data-key="main"]', view)) $('.option', view)?.focus({ preventScroll: true });
  }

  // ---- controls ----
  function setOrder(v) { order = v; try { localStorage.setItem('snapstudy-order', v); } catch { /* private window */ } }
  function mark(b, field, on, off) {
    const p = page(b.dataset.id);
    p[field] = !p[field]; save(p); draw(false); tell(p[field] ? on : off);
  }
  function stopEditing() {
    const id = editing?.id;
    editing = null; draw(false); $(`[data-key="more-${id}"]`, view)?.focus({ preventScroll: true });
  }
  view.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-editor]') || !editing) return;
    e.preventDefault();
    const p = page(editing.id), v = $('input', e.target).value.trim();
    if (editing.what === 'subject') p.subject = v || UNSORTED;
    else if (v) { p.title = v; p.named = true; }
    save(p); stopEditing();
  });
  view.addEventListener('input', (e) => {
    if (!e.target.matches('[data-find]')) return;
    find = e.target.value; menu = editing = null; $('#list').innerHTML = listHTML();
  });
  const closeMenu = () => { menu = null; $('.menu', view)?.remove(); $('[aria-expanded="true"]', view)?.setAttribute('aria-expanded', 'false'); };
  document.addEventListener('click', (e) => { if (menu && !e.target.closest('.menu, [data-act="more"]')) closeMenu(); });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (menu) { const id = menu; closeMenu(); $(`[data-key="more-${id}"]`, view)?.focus(); } else if (editing) stopEditing();
  });
  const acts = {
    add: (b) => { addTo = b.dataset.subject || UNSORTED; input.click(); },
    samples: addSamples,
    claim: () => { guests.forEach((p) => { p.owner = me; save(p); }); pages.push(...guests); guests = []; sort(); draw(false); tell('Added to your notes'); },
    flip: () => { session.open = !session.open; redraw(); },
    again: () => answerCard(false),
    got: () => answerCard(true),
    'cards-restart': () => { session = null; redraw(); },
    pick: (b) => pick(+b.dataset.k),
    'quiz-next': () => { session.at++; session.picked = null; redraw(); if (!$('[data-key="main"]', view)) $('.option', view)?.focus(); },
    'quiz-missed': () => { session = { kind: 'quiz', list: session.missed, at: 0, picked: null, missed: [] }; redraw(); $('.option', view)?.focus(); },
    'quiz-restart': () => { session = null; redraw(); $('.option', view)?.focus(); },
    'learn-next': learnNext,
    'learn-pick': (b) => learnPick(+b.dataset.k),
    'learn-restart': () => { session = null; redraw(); scrollTo(0, 0); },
    'recall-show': () => { session.shown = true; redraw(); },
    recall: (b) => { answered(session.steps[session.at], !!b.dataset.known); learnNext(); },
    copy: async (b) => {
      const p = page(b.dataset.id), text = b.dataset.what === 'notes' ? plain(p.notes) : p.transcription + (p.diagram ? `\n\n${p.diagram}` : '');
      try { await navigator.clipboard.writeText(text); tell('Copied'); } catch { tell('Couldn’t copy. Select the text instead.'); }
    },
    delete: async (b) => {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Delete it and its cards for good?'; return; }
      const { id } = b.dataset;
      pages = pages.filter((p) => p.id !== id);
      await Store.remove(id);
      menu = null; tell('Note deleted');
      if (route()[0] === 'library') { draw(false); view.focus({ preventScroll: true }); } else location.hash = '#/';
    },
    show: (b) => { show = b.dataset.show; menu = editing = null; draw(false); },
    pin: (b) => mark(b, 'pinned', 'Pinned to the top', 'Unpinned'),
    bookmark: (b) => mark(b, 'bookmarked', 'Bookmarked', 'Bookmark removed'),
    more: (b) => {
      menu = menu === b.dataset.id ? null : b.dataset.id; draw(false);
      const m = $('.menu', view), box = m?.getBoundingClientRect(), foot = matchMedia('(max-width: 860px)').matches ? 90 : 0;
      if (box && box.bottom > innerHeight - foot && box.top - 60 > box.height) m.classList.add('up');
      m?.scrollIntoView({ block: 'nearest' });
    },
    edit: (b) => {
      const p = page(b.dataset.id), { what } = b.dataset;
      menu = null; editing = null; draw(false);
      editing = { id: p.id, what, value: what === 'subject' && p.subject === UNSORTED ? '' : p[what] };
      draw(false); $('[data-editor] input', view)?.select();
    },
    'edit-cancel': stopEditing,
    'write-cancel': () => {
      const p = page(writing.id);
      Object.assign(p, writing.before); writing.dirty = false; save(p);
      location.hash = `#/page/${p.id}/notes`; tell('Your changes were undone');
    },
    'write-first': (b) => {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Replace everything with the first version?'; return; }
      const p = page(b.dataset.id);
      keep(); setNotes(p, p.first); draw(false);
    },
    remake: (b) => remake(page(b.dataset.id)),
    move: (b) => {
      const { id, by } = b.dataset, near = groups().find((g) => g.some((p) => p.id === id)), i = near.findIndex((p) => p.id === id);
      const other = near[i + (by === 'up' ? -1 : 1)];
      if (!other) return;
      // every note gets a place, then this one goes to the other side of its neighbour
      const all = [...pages].sort(BY[order]).filter((p) => p.id !== id);
      all.splice(all.indexOf(other) + (by === 'up' ? 0 : 1), 0, page(id));
      all.forEach((p, k) => { if (p.order !== k) { p.order = k; save(p); } });
      if (order !== 'mine') { setOrder('mine'); tell('Now showing your own order'); }
      draw(false);
      const again = $(`[data-key="move${by}-${id}"]`, view);
      (again && !again.disabled ? again : $(`[data-key="more-${id}"]`, view))?.focus();
    },
  };
  view.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) acts[b.dataset.act](b); });
  view.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.scope) { location.hash = `#/${el.dataset.scope}${el.value ? `/${encodeURIComponent(el.value)}` : ''}`; return; }
    if ('order' in el.dataset) { setOrder(el.value); draw(false); return; }
    const p = el.dataset.edit && page(route()[1]);
    if (!p) return;
    const v = el.value.trim();
    p.subject = v || UNSORTED;
    save(p);
    // let a click or tab that ended the edit land before the screen is redrawn
    setTimeout(() => { if (route()[0] === 'page' && route()[1] === p.id) draw(false); }, 150);
  });
  addEventListener('keydown', (e) => {
    if (!session || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea')) return;
    const n = +e.key;
    if (session.kind === 'cards' && session.open && (n === 1 || n === 2)) answerCard(n === 2);
    else if (session.kind === 'learn' && n >= 1) {
      const x = session.steps[session.at];
      if (x?.type === 'pick') learnPick(n - 1);
      else if (x?.type === 'recall' && session.shown && n <= 2) { answered(x, n === 2); learnNext(); }
    } else if (session.kind === 'quiz' && n >= 1 && n <= 4) pick(n - 1);
  });

  // ---- start ----
  const checked = health();
  (async () => {
    const all = await Store.all();
    pages = all.filter((p) => (p.owner || '') === me);
    guests = me ? all.filter((p) => !p.owner) : [];
    sort();
    if (Store.failed) $('#saved').textContent = 'Can’t save in this browser';
    pages.filter((p) => p.status === 'working' && !p.job).forEach((p) => fail(p, 'The upload was interrupted. Add this page again.'));
    new Set(pages.filter((p) => p.status === 'working').map((p) => p.job)).forEach(follow);
    pages.filter((p) => p.remake).forEach((p) => (p.remake === 'sending' ? remade(p, null, 'That was interrupted.') : followRemake(p)));
    draw();
  })();
})();
