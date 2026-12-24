// SnapStudy: turns one note into a short lesson: read a part, answer a quick check, carry on.
// No model is asked for anything here. Every check is cut from a line already in the notes, so its answer is what the
// student wrote. Lines flagged "check this" or taken from a drawing are shown to read but never asked about.
window.Lesson = (() => {
  const { words, trace } = window.Render;
  const FLAG = /\{\{(check|diagram)\}\}/, EXTRA = 'Also in your notes';
  const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const same = (s) => words(String(s).replace(/[*_]/g, '')).join(' ');
  const bare = (s) => String(s).replace(/\*\*/g, '').trim();
  const maths = (s) => /[$\\=^]/.test(s);
  const unique = (list) => { const seen = new Set(); return list.filter((x) => { const k = same(x); return k && !seen.has(k) && seen.add(k); }); };

  // ---- the parts of a note ----
  function sections(p) {
    const out = [];
    let now = { title: '', lines: [] };
    for (const line of String(p.notes || '').split('\n')) {
      const h = /^#{1,6}\s+(.*)$/.exec(line);
      if (h) { out.push(now); now = { title: h[1].trim(), lines: [] }; } else now.lines.push(line);
    }
    out.push(now);
    return out.filter((s) => s.lines.some((l) => l.trim())).flatMap((s) => {
      const flagged = FLAG.test(s.title), title = s.title || p.title;
      const table = s.lines.filter((l) => /^\s*\|/.test(l));
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const rows = table.slice(2).map(cells);
      if (table.length > 9 && table.length === s.lines.filter((l) => l.trim()).length) {   // a long table is read a few rows at a time
        const parts = Math.ceil(rows.length / 5), size = Math.ceil(rows.length / parts);
        return Array.from({ length: parts }, (_, i) => ({ title: `${title}, part ${i + 1} of ${parts}`, flagged, bullets: [],
          rows: rows.slice(i * size, (i + 1) * size), md: [...table.slice(0, 2), ...table.slice(2 + i * size, 2 + (i + 1) * size)].join('\n') }));
      }
      const bullets = s.lines.map((l) => /^\s*[-*]\s+(.*)$/.exec(l)?.[1]).filter(Boolean);
      return [{ title, flagged, rows, bullets, md: s.lines.join('\n').trim() }];
    });
  }

  const pick = (ask, stem, right, wrong, line) => {
    const no = unique(wrong).filter((w) => !right.some((r) => same(r) === same(w)));
    if (!right.length || no.length < 2) return null;
    const options = shuffle([...right, ...shuffle(no).slice(0, 3)]);
    return { type: 'pick', ask, stem, options, answers: right.map((r) => options.indexOf(r)), line };
  };

  // ---- checks cut from the notes ----
  // years a date covers, so "1965" is never offered as a wrong answer to "February 1965"
  const years = (d) => { const y = (d.match(/\b\d{4}\b/g) || []).map(Number); return y.length ? [Math.min(...y), Math.max(...y)] : null; };
  function dates(s, all) {
    const rows = all.flatMap((x) => x.rows).filter((r) => r.length === 2 && years(r[0]));
    return shuffle(s.rows.filter((r) => r.length === 2 && years(r[0]) && !FLAG.test(r.join(' ')))).map(([date, event]) => {
      const me = years(date);
      if (rows.filter((r) => same(r[1]) === same(event)).length > 1) return null;
      return pick('When was this?', event, [date], rows.map((r) => r[0]).filter((d) => { const o = years(d); return o[1] < me[0] || o[0] > me[1]; }), `${date}: ${event}`);
    }).filter(Boolean);
  }

  const chainOf = (b) => { const steps = bare(b).replace(/^[^:→]*:\s*/, '').split('→').map((x) => x.trim()); return !maths(b) && !FLAG.test(b) && steps.length > 2 && steps.every(Boolean) ? steps : null; };
  function chains(s, all) {
    const every = all.flatMap((x) => x.bullets).map(chainOf).filter(Boolean);
    return s.bullets.map((b) => {
      const steps = chainOf(b);
      if (!steps) return null;
      const mine = steps.map(same), rest = every.flat().filter((x) => !mine.includes(same(x)));
      // ask for a step only this chain has, when there is one
      const own = steps.map((x, i) => i).filter((i) => i > 0 && every.filter((c) => c.map(same).includes(mine[i])).length === 1);
      const at = own.length ? own[Math.floor(Math.random() * own.length)] : steps.length - 1;
      const name = /^([^:→]*):/.exec(bare(b))?.[1];
      return pick('Which step is missing?', `${name ? `${name}: ` : ''}${steps.map((x, i) => (i === at ? '____' : x)).join(' → ')}`, [steps[at]], rest, b);
    }).filter(Boolean);
  }

  const itemOf = (b) => (!maths(b) && !FLAG.test(b) && /^\*\*[^*]+\*\*$/.test(b.trim()) && !/^detail \d/i.test(bare(b)) ? bare(b) : null);
  function sorting(s, all) {
    if (s.flagged || s.title === EXTRA) return [];
    const mine = unique(s.bullets.map(itemOf).filter(Boolean));
    if (mine.length < 2) return [];
    const taken = mine.map(same), others = all.filter((x) => x !== s && x.title !== EXTRA && !x.flagged).flatMap((x) => x.bullets.map(itemOf).filter(Boolean))
      .filter((x) => !taken.some((t) => t.includes(same(x)) || same(x).includes(t)));
    const q = pick(`Which of these come under “${bare(s.title)}”?`, '', shuffle(mine).slice(0, 2), others, '');
    return q ? [{ ...q, line: mine.length > 6 ? '' : mine.join(', ') }] : [];
  }

  const termOf = (b) => { const m = /^\*\*([^*]+)\*\*:\s+(.+)$/.exec(b.trim()); return m && !maths(b) && !FLAG.test(b) && !b.includes('→') ? m : null; };
  function terms(s, all) {
    if (s.flagged) return [];
    const names = all.filter((x) => !x.flagged).flatMap((x) => x.bullets).map((b) => termOf(b)?.[1]).filter(Boolean);
    const spare = all.filter((x) => !x.flagged).flatMap((x) => x.bullets).map(itemOf).filter(Boolean);
    return shuffle(s.bullets.map(termOf).filter(Boolean)).map((m) => pick('Which term is this?', m[2], [m[1]], names.length > 2 ? names : [...names, ...spare], m[0])).filter(Boolean);
  }

  const boldIn = (b) => (!maths(b) && !FLAG.test(b) && !termOf(b) && !b.includes('→') ? /\*\*([^*]+)\*\*/.exec(b)?.[1] : null);
  function blanks(s, all) {
    if (s.flagged) return [];
    const bold = all.filter((x) => !x.flagged).flatMap((x) => x.bullets).map(boldIn).filter(Boolean);
    return s.bullets.map((b) => {
      const term = boldIn(b), rest = term && b.replace(`**${term}**`, ' ____ ').replace(/\s+/g, ' ').trim();
      if (!term || words(bare(rest)).filter((w) => !/^_+$/.test(w)).length < 3 || same(rest).includes(same(term))) return null;
      return pick('Fill the gap', bare(rest), [term], bold, b);
    }).filter(Boolean);
  }

  // ---- questions and cards already made for this page ----
  function made(p, list, claim, turn) {
    return (list || []).map((item, i) => ({ item, i, claim: claim(item) }))
      .filter((x) => x.item.grounding?.status !== 'check' && ['transcription', 'notes'].includes(trace(p, x.claim)?.part)).map((x) => ({ claim: x.claim, step: turn(x.item, x.i) }));
  }
  const fits = (s, claim) => { const have = new Set(words(s.md)), want = [...new Set(words(claim))]; return want.filter((w) => have.has(w)).length / (want.length || 1); };

  // two checks on the same fact back to back teach nothing the second time
  const fact = (x) => new Set(words(x.type === 'recall' ? `${x.item.front} ${x.item.back}` : `${x.ref ? x.ask : x.stem} ${x.answers.map((k) => x.options[k]).join(' ')}`));
  const alike = (a, b) => { const [m, n] = [fact(a), fact(b)].sort((x, y) => x.size - y.size); return [...m].filter((w) => n.has(w)).length / (m.size || 1) >= 0.6; };

  function build(p) {
    const parts = sections(p), home = parts.map(() => ({ quiz: [], cards: [] })), spare = [];
    const place = (kind, x) => {
      const scores = parts.map((s) => fits(s, x.claim)), best = scores.indexOf(Math.max(...scores));
      if (scores[best] >= 0.4) home[best][kind].push(x.step); else if (kind === 'quiz') spare.push(x.step);
    };
    made(p, p.quiz, (q) => `${q.question} ${q.options[q.answer]}`, (q, i) => ({ type: 'pick', ask: q.question, stem: '', options: q.options, answers: [q.answer], ref: `q${i}`, item: q })).forEach((x) => place('quiz', x));
    made(p, p.flashcards, (c) => `${c.front} ${c.back}`, (c, i) => ({ type: 'recall', ref: `c${i}`, item: c })).forEach((x) => place('cards', x));
    const steps = [];
    parts.forEach((s, i) => {
      steps.push({ type: 'read', title: s.title, md: s.md });
      const kinds = [dates, chains, sorting, terms, blanks].map((make) => make(s, parts)).filter((l) => l.length);
      kinds.push(...[home[i].quiz, home[i].cards].filter((l) => l.length));
      const chosen = [];
      for (let n = 0; chosen.length < 2 && kinds.some((l) => l[n]); n++) {
        for (const l of kinds) if (l[n] && chosen.length < 2 && !chosen.some((c) => alike(c, l[n]))) chosen.push(l[n]);
      }
      steps.push(...chosen.map((c) => ({ ...c, part: s })));
      spare.push(...home[i].quiz.filter((q) => !chosen.includes(q)));
    });
    if (p.drawings?.length) steps.push({ type: 'draw' });
    return [...steps, ...spare.slice(0, 4).map((q) => ({ ...q, last: true }))];
  }
  return { build };
})();
