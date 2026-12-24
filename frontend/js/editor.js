// SnapStudy: editing the notes on the page itself. The notes are kept as Markdown; here they are shown as they will look,
// changed in place, and read back into Markdown. Formulas and "check this" flags are single pieces inside the text:
// press a formula to change it, press a flag once the line has been checked.
window.Editor = (() => {
  const { esc, editable, formula } = window.Render;
  const TOOLS = [['bold', 'Bold'], ['heading', 'Heading'], ['list', 'List'], ['formula', 'Formula'], ['undo', 'Undo']];
  const PARTS = [['x²', '^{', '}', 'Power'], ['x₂', '_{', '}', 'Small number below'], ['a/b', '\\frac{', '}{}', 'Fraction'], ['√', '\\sqrt{', '}', 'Square root'], ['×', '\\times ', '', 'Times'], ['→', '\\rightarrow ', '', 'Arrow'], ['≈', '\\approx ', '', 'About equal']];

  // ---- the page back into Markdown ----
  const BLOCK = /^(P|DIV|UL|OL|LI|TABLE|H[1-6]|BLOCKQUOTE|PRE|HR|SECTION|FIGURE)$/;
  const isBlock = (n) => n.nodeType === 1 && BLOCK.test(n.tagName);
  function text(s) {
    s = s.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ');
    if (!s.trim()) return s;
    // escape only when Markdown would otherwise read what was typed as formatting
    const probe = document.createElement('template');
    probe.innerHTML = marked.parseInline(s, { gfm: true });
    if (probe.content.textContent !== s || /~|`/.test(s)) s = s.replace(/&/g, '&amp;').replace(/[\\`*_[\]<>~]/g, '\\$&');
    return (s.match(/\$/g) || []).length > 1 ? s.replace(/\$/g, '&#36;') : s;
  }
  function wrap(inner, sign) {   // the signs must touch the words, or Markdown shows them as they are
    const [, a, mid, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
    return mid ? `${a}${sign}${mid}${sign}${z}` : inner;
  }
  function inline(node, br = '\n') {
    let out = '';
    for (const n of node.childNodes) {
      if (n.nodeType === 3) out += text(n.data);
      else if (n.nodeType !== 1) continue;
      else if (n.dataset.tex !== undefined) out += n.dataset.display ? `$$${n.dataset.tex}$$` : `$${n.dataset.tex}$`;
      else if (n.dataset.flag) out += `${/\s$/.test(out) ? '' : ' '}{{${n.dataset.flag}}}`;
      else if (n.tagName === 'BR') out += br;
      else if (/^(B|STRONG)$/.test(n.tagName)) out += n.closest('h1,h2,h3,h4,h5,h6') && n.dataset.auto ? inline(n, br) : wrap(inline(n, br), '**');
      else if (/^(I|EM)$/.test(n.tagName)) out += wrap(inline(n, br), '*');
      else if (n.tagName === 'CODE') out += `\`${n.textContent}\``;
      else if (n.tagName === 'A' && n.getAttribute('href') && n.getAttribute('href') !== n.textContent) out += `[${inline(n, br)}](${n.getAttribute('href')})`;
      else out += inline(n, br);
    }
    return out.replace(/\*\*\*\*/g, '').replace(/([^\s\p{L}\p{N}*]\*\*)(?=[\p{L}\p{N}])/gu, (m, p, at, all) => ((all.slice(0, at + m.length).match(/\*\*/g) || []).length % 2 ? m : `${m} `));
  }
  const line = (node, br) => inline(node, br).replace(/[ \t]+/g, ' ').replace(/(\s*\n)+\s*$/, '').trim();

  function list(el, pad = '') {
    let n = +el.getAttribute('start') || 1, out = [];
    for (const li of el.children) {
      if (/^(UL|OL)$/.test(li.tagName)) { out.push(...list(li, `${pad}  `)); continue; }
      const inner = document.createElement('div'), nested = [];
      for (const c of [...li.childNodes]) {
        if (/^(UL|OL)$/.test(c.tagName)) nested.push(c);
        else { if (isBlock(c) && inner.childNodes.length) inner.append(document.createElement('br')); inner.append(c.cloneNode(true)); }
      }
      const mark = el.tagName === 'OL' ? `${n++}. ` : '- ';
      const body = line(inner, `\n${pad}${' '.repeat(mark.length)}`).replace(/^([-+#>]+)(?=\s)/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');
      if (body) out.push(`${pad}${mark}${body}`);
      nested.forEach((c) => out.push(...list(c, `${pad}${' '.repeat(mark.length)}`)));
    }
    return out;
  }
  function table(el) {
    const rows = [...el.rows].map((r) => [...r.cells].map((c) => line(c, ' ').replace(/(?<!\\)\|/g, '\\|')));
    const [head, ...rest] = rows;
    if (!head) return '';
    return [head, head.map(() => '---'), ...rest.filter((r) => r.some(Boolean))].map((r) => `| ${r.join(' | ')} |`).join('\n').replace(/\| --- /g, '|---').replace(/\|--- \|/g, '|---|').replace(/---\s*\|$/gm, '---|');
  }
  function blocks(root) {
    const out = [];
    let loose = null;
    const add = (kind, md) => { if (md) out.push({ kind, md }); };
    const flush = () => { if (loose) { add('p', line(loose)); loose = null; } };
    for (const n of root.childNodes) {
      if (!isBlock(n)) { loose ||= document.createElement('div'); loose.append(n.cloneNode(true)); continue; }
      flush();
      const h = /^H([1-6])$/.exec(n.tagName);
      if (h) { const t = line(n, ' '); add('h', t && `${'#'.repeat(Math.max(1, h[1] - 2))} ${t}`); }
      else if (/^(UL|OL)$/.test(n.tagName)) add('list', list(n).join('\n'));
      else if (n.tagName === 'TABLE') add('table', table(n));
      else if (n.tagName === 'HR') add('p', '---');
      else if (n.tagName === 'PRE') add('p', `\`\`\`\n${n.textContent.replace(/\n$/, '')}\n\`\`\``);
      else if (n.tagName === 'BLOCKQUOTE') add('p', blocks(n).replace(/^/gm, '> '));
      else if ([...n.children].some(isBlock)) add('p', blocks(n));
      else add('p', line(n));
    }
    flush();
    return out.map((b, i) => (i ? (out[i - 1].kind === 'h' && b.kind === 'list' ? '\n' : '\n\n') : '') + b.md).join('');
  }

  // ---- the editor ----
  function open(host, md, onChange) {
    host.innerHTML = `
      <div class="ed-bar"><div class="ed-tools" role="toolbar" aria-label="Formatting">${TOOLS.map(([k, v]) => `<button type="button" data-tool="${k}">${v}</button>`).join('')}<span class="ed-table" hidden><button type="button" data-tool="row">Add row</button><button type="button" data-tool="unrow">Delete row</button></span></div>
        <form class="ed-formula" hidden><label>Formula<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          <div class="ed-parts">${PARTS.map((p, i) => `<button type="button" data-part="${i}" aria-label="${p[3]}" title="${p[3]}">${p[0]}</button>`).join('')}</div>
          <p class="ed-preview" aria-live="polite"></p>
          <div class="row"><button class="btn" type="submit">Use this formula</button><button class="btn plain" type="button" data-tool="unformula">Remove</button><button class="btn plain" type="button" data-tool="close">Cancel</button></div></form></div>
      <div class="text ed-page" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Your notes">${editable(md) || '<p><br></p>'}</div>`;
    const $ = (s) => host.querySelector(s), pageEl = $('.ed-page'), form = $('.ed-formula'), input = $('.ed-formula input');
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, 'false'); } catch { /* old browser */ }
    let place = null, chip = null;   // where the caret was, and the formula being changed
    const near = (sel) => { const n = place?.startContainer; const el = n && (n.nodeType === 1 ? n : n.parentElement); return el && pageEl.contains(el) ? el.closest(sel) : null; };
    const caret = (el, end = false) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(!end); const s = getSelection(); s.removeAllRanges(); s.addRange(r); place = r.cloneRange(); };
    const back = () => { pageEl.focus({ preventScroll: true }); if (place) { const s = getSelection(); s.removeAllRanges(); s.addRange(place); } else caret(pageEl, true); };
    function moved() {
      const s = getSelection();
      if (!s.rangeCount || !pageEl.contains(s.anchorNode)) return;
      place = s.getRangeAt(0).cloneRange();
      $('.ed-table').hidden = !near('td, th');
      $('[data-tool="heading"]').setAttribute('aria-pressed', String(!!near('h1,h2,h3,h4,h5,h6')));
      $('[data-tool="list"]').setAttribute('aria-pressed', String(!!near('li')));
      $('[data-tool="bold"]').setAttribute('aria-pressed', String(!!near('b, strong')));
    }
    document.addEventListener('selectionchange', moved);

    function preview() {
      const t = input.value.trim(), shown = t && formula(t);
      $('.ed-preview').innerHTML = !t ? '' : shown || 'That formula isn’t finished yet.';
      $('.ed-formula [type="submit"]').disabled = !shown;
    }
    function ask(el) {
      chip = el; form.hidden = false; $('.ed-tools').hidden = true;
      input.value = el?.dataset.tex || ''; $('[data-tool="unformula"]').hidden = !el;
      preview(); input.focus();
    }
    function closed() { form.hidden = true; $('.ed-tools').hidden = false; chip = null; back(); }

    function addRow(cell, after = true) {
      const row = cell.closest('tr'), body = row.closest('table').tBodies[0] || row.closest('table').createTBody(), inHead = !!row.closest('thead');
      const fresh = document.createElement('tr');
      for (let i = 0; i < row.cells.length; i++) fresh.append(Object.assign(document.createElement('td'), { innerHTML: '<br>' }));
      if (inHead) body.prepend(fresh); else row[after ? 'after' : 'before'](fresh);
      pageEl.focus({ preventScroll: true }); caret(fresh.cells[0]); moved(); onChange();
    }
    const tools = {
      bold: () => document.execCommand('bold'),
      heading: () => document.execCommand('formatBlock', false, near('h1,h2,h3,h4,h5,h6') ? '<p>' : '<h5>'),
      list: () => document.execCommand('insertUnorderedList'),
      undo: () => document.execCommand('undo'),
      formula: () => ask(null),
      row: () => { const c = near('td, th'); if (c) addRow(c); },
      unrow: () => {
        const row = near('td')?.closest('tr');
        if (!row) return;
        const next = row.nextElementSibling || row.previousElementSibling;
        row.remove(); if (next) caret(next.cells[0]); moved(); onChange();
      },
      unformula: () => { chip?.remove(); closed(); onChange(); },
      close: closed,
    };
    host.addEventListener('mousedown', (e) => { if (e.target.closest('.ed-tools button, [data-part]')) e.preventDefault(); });   // keep the selection
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tool]'), part = e.target.closest('[data-part]'), flag = e.target.closest('[data-flag]'), tex = e.target.closest('[data-tex]');
      if (b) { if (/^(bold|heading|list|undo)$/.test(b.dataset.tool)) back(); tools[b.dataset.tool](); moved(); if (/^(bold|heading|list|undo)$/.test(b.dataset.tool)) onChange(); }
      else if (part) {
        const [, a, z] = PARTS[part.dataset.part], at = input.selectionStart, end = input.selectionEnd, mid = input.value.slice(at, end);
        input.value = input.value.slice(0, at) + a + mid + z + input.value.slice(end);
        input.focus(); input.setSelectionRange(at + a.length + mid.length, at + a.length + mid.length); preview();
      } else if (flag) { flag.remove(); onChange(); } else if (tex) ask(tex);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const tex = input.value.trim().replace(/\$/g, ''), shown = formula(tex, chip?.dataset.display);
      if (!shown) return;
      if (chip) { chip.dataset.tex = tex; chip.innerHTML = shown; } else {
        const el = Object.assign(document.createElement('span'), { className: 'ed-tex', contentEditable: 'false', tabIndex: 0, innerHTML: shown });
        el.dataset.tex = tex; el.setAttribute('role', 'button');
        const after = document.createTextNode('\u200b');   // somewhere for the caret to go
        if (!place) caret(pageEl.lastElementChild || pageEl, true);
        place.deleteContents(); place.insertNode(after); place.insertNode(el);
        place = document.createRange(); place.setStart(after, 1); place.collapse(true);
      }
      closed(); onChange();
    });
    input.addEventListener('input', (e) => { e.stopPropagation(); preview(); });
    pageEl.addEventListener('input', () => onChange());
    host.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (!form.hidden && e.key === 'Escape') { e.stopPropagation(); closed(); return; }
      const piece = e.target.closest('[data-tex], [data-flag]');
      if (piece && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); piece.click(); return; }
      if (e.key !== 'Enter' || !pageEl.contains(e.target)) return;
      moved();
      const cell = near('td, th');
      if (cell) { e.preventDefault(); addRow(cell); }
    });
    // only words come in from elsewhere, never another page's styling; and a pasted picture must not start an upload here
    pageEl.addEventListener('paste', (e) => {
      e.preventDefault(); e.stopPropagation();
      const t = e.clipboardData.getData('text/plain');
      if (t) document.execCommand('insertText', false, near('td, th') ? t.replace(/\s+/g, ' ') : t);
    });
    pageEl.addEventListener('drop', (e) => { if (![...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    return { read: () => blocks(pageEl), close: () => document.removeEventListener('selectionchange', moved) };
  }
  return { open, toMarkdown: blocks };
})();
