// SnapStudy: turning what Patram wrote into safe HTML, and tracing an answer back to its line in the notes.
window.Render = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // lift the maths out, let marked do the rest, put the maths back typeset
  function convert(md, parse, edit = false) {
    md = String(md ?? '');
    if (!window.marked || !window.DOMPurify) return `<p class="plain">${esc(md)}</p>`;
    const maths = [];
    const keep = (tex, display) => `@@M${maths.push({ tex, display }) - 1}@@`;
    md = md
      .replace(/^DATE[ _/]*$/gm, '') // the notebook's printed date box, left blank
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => keep(t, true))
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => keep(t, true))
      .replace(/\\\(([\s\S]+?)\\\)/g, (_, t) => keep(t, false))
      .replace(/\$([^$\n]+?)\$/g, (_, t) => keep(t, false));
    let html = DOMPurify.sanitize(parse(md), { FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'], FORBID_ATTR: ['style', 'id', 'class'] });
    if (!edit) html = html.replace(/<img[^>]*>/g, '<span class="figure">Diagram</span>')
      .replace(/\[Figure[^\]]*\]/g, '<span class="figure">Diagram</span>');
    html = html.replace(/<(\/?)h([1-6])/g, (_, slash, n) => `<${slash}h${Math.min(6, +n + 2)}`); // the page has its own h1 and h2
    html = html.replace(/\s*\{\{(check|diagram)\}\}/g, (_, f) => (edit
      ? ` <span class="flag" contenteditable="false" role="button" tabindex="0" data-flag="${f}" title="Press once you’ve checked this" aria-label="${f === 'check' ? 'Check this' : 'From your drawing'}. Press once you’ve checked it">${f === 'check' ? 'check this' : 'from your drawing'} ✓</span>`
      : ` <span class="flag">${f === 'check' ? 'check this' : 'from your drawing, check it'}</span>`));
    return html.replace(/@@M(\d+)@@/g, (_, i) => {
      const m = maths[+i];
      if (!m) return '';
      if (edit) return `<span class="ed-tex" contenteditable="false" role="button" tabindex="0" title="Change this formula" data-tex="${esc(m.tex)}"${m.display ? ' data-display="1"' : ''}>${formula(m.tex, m.display) || esc(m.tex)}</span>`;
      try { return katex.renderToString(m.tex, { displayMode: m.display, throwOnError: false }); } catch { return esc(m.tex); }
    });
  }
  const block = (md) => convert(md, (s) => marked.parse(s, { gfm: true, breaks: true }));
  const inline = (md) => convert(md, (s) => marked.parseInline(s, { gfm: true }));

  const editable = (md) => convert(md, (s) => marked.parse(s, { gfm: true, breaks: true }), true);
  // a formula typeset, or '' when it can't be
  function formula(tex, display) { try { return katex.renderToString(tex, { displayMode: !!display, throwOnError: true }); } catch { return ''; } }

  // ---- tracing ----
  const STOP = new Set('a an the and or of to in on for is are was were be by with as at from that this these it its which what who when where how matches your notes'.split(' '));
  const words = (s) => String(s).toLowerCase().replace(/\\[a-z]+/g, ' ').replace(/[^\p{L}\p{M}\p{N}.]+/gu, ' ').split(' ')
    .map((w) => w.replace(/^\.+|\.+$/g, '')).filter((w) => w && !STOP.has(w));

  // the line of the notes that shares most with the claim; null when nothing is close enough to show
  function trace(page, claim) {
    const want = [...new Set(words(claim))];
    if (!want.length) return null;
    let best = null;
    // the student's own corrections count too, but only when what Patram read doesn't already say it as well
    for (const part of page.first === undefined ? ['transcription', 'diagram'] : ['transcription', 'diagram', 'notes']) {
      String(page[part] || '').split('\n').forEach((line, at) => {
        if (!line.trim() || line.trim().startsWith('[Figure')) return;
        const have = new Set(words(line));
        const hits = want.filter((w) => have.has(w)).length;
        const score = hits / want.length;
        if (!best || score > best.score) best = { part, at, line: line.trim(), score };
      });
    }
    return best && best.score >= 0.4 ? best : null;
  }

  // the same markdown with the traced line marked (tables and display maths are left alone)
  function marked_(md, at) {
    const lines = String(md).split('\n');
    if (lines[at] && !/\||\$\$/.test(lines[at])) lines[at] = lines[at].replace(/^(\s*(?:[-*]\s+|\d+[.)]\s+|#+\s+)?)(.*)$/, '$1<mark>$2</mark>');
    return lines.join('\n');
  }
  const quote = (line) => {
    const clean = line.replace(/^\s*(?:[-*]\s+|\d+[.)]\s+|#+\s+)/, '');
    return clean.length > 170 && !clean.includes('$') ? `${clean.slice(0, 165).replace(/\*\*/g, '')}…` : clean;
  };
  return { esc, block, inline, editable, formula, words, trace, quote, markLine: marked_ };
})();
