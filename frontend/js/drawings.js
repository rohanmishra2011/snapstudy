window.Drawings = (() => {
  const { esc, inline } = window.Render;
  const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js';

  function chain(d) {
    if (d.groups?.length) return null;
    const steps = [d.arrows[0].from];
    for (const a of d.arrows) { if (a.from !== steps.at(-1) || a.label || steps.includes(a.to)) return null; steps.push(a.to); }
    return steps;
  }

  function html(list) {
    return (list || []).map((d, i) => {
      const steps = chain(d);
      return `<figure class="drawing"><figcaption>${esc(d.title)}</figcaption>${steps
        ? `<ol class="chain">${steps.map((s) => `<li>${inline(s)}</li>`).join('')}</ol>`
        : `<div class="graph" data-drawing="${i}" role="img" aria-label="${esc(d.arrows.map((a) => `${a.from} to ${a.to}${a.label ? ` (${a.label})` : ''}`).join('; '))}"></div>`}</figure>`;
    }).join('');
  }

  function definition(d) {
    const ids = new Map(), text = (s) => `"${String(s).replace(/["`<>&#;\\$]/g, ' ').trim()}"`;
    const id = (n) => { if (!ids.has(n)) ids.set(n, `n${ids.size}`); return ids.get(n); };
    const out = ['flowchart TB'], groups = new Map((d.groups || []).map((g, i) => [g.name, `g${i}`]));
    for (const g of d.groups || []) {
      out.push(`subgraph ${groups.get(g.name)}[${text(g.name)}]`, 'direction LR', ...g.boxes.map((b) => `${id(b)}[${text(b)}]`), 'end');
    }
    const node = (n) => { if (groups.has(n)) return groups.get(n); const known = ids.has(n); return known ? id(n) : `${id(n)}[${text(n)}]`; };
    for (const a of d.arrows) out.push(`${node(a.from)} -->${a.label ? `|${text(a.label)}|` : ''} ${node(a.to)}`);
    return out.join('\n');
  }

  let ready;
  const load = () => (ready ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = MERMAID; s.onerror = () => { ready = null; reject(new Error('Mermaid did not load')); };
    s.onload = async () => {
      await document.fonts?.ready;
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', flowchart: { curve: 'basis', padding: 14, nodeSpacing: 40, rankSpacing: 50 },
        themeVariables: { fontFamily: getComputedStyle(document.body).fontFamily, fontSize: '16px', primaryColor: '#e4ebfa', primaryBorderColor: '#1d4fb8', primaryTextColor: '#13203f',
          lineColor: '#4a5575', clusterBkg: '#f1f4f7', clusterBorder: '#8ca2cf', edgeLabelBackground: '#ffffff' } });
      resolve();
    };
    document.head.append(s);
  }));

  let n = 0;
  async function fill(root, list) {
    for (const el of root.querySelectorAll('.graph:empty')) {
      const d = list[+el.dataset.drawing];
      try { await load(); el.innerHTML = (await mermaid.render(`drawing-${++n}`, definition(d))).svg; }
      catch { el.innerHTML = `<ul>${d.arrows.map((a) => `<li>${esc(a.from)} → ${esc(a.to)}</li>`).join('')}</ul>`; }
    }
  }
  return { html, fill };
})();
