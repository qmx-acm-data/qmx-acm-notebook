const alertLabels = { NOTE: '备注', TIP: '提示', IMPORTANT: '重要', WARNING: '警告', CAUTION: '注意' } as const;
type AlertKind = keyof typeof alertLabels;

/** Enhance sanitized Markdown while leaving quoted code and external-link handling intact. */
export function styleMarkdownAlerts(container: HTMLElement): void {
  for (const quote of container.querySelectorAll('blockquote')) {
    const paragraph = quote.firstElementChild;
    const first = paragraph?.firstChild;
    if (paragraph?.tagName !== 'P' || first?.nodeType !== Node.TEXT_NODE) continue;
    const text = first.textContent ?? '';
    const marker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(\r?\n|$)/i.exec(text);
    const next = first.nextSibling;
    const hardBreak = next instanceof Element && next.tagName === 'BR';
    if (!marker || (!marker[2] && next && !hardBreak)) continue;
    const kind = marker[1].toUpperCase() as AlertKind;
    first.textContent = text.slice(marker[0].length);
    if (!marker[2] && hardBreak) next.remove();
    if (!paragraph.textContent?.trim() && !paragraph.children.length) paragraph.remove();
    quote.classList.add('markdown-alert', `markdown-alert-${kind.toLowerCase()}`);
    const label = container.ownerDocument.createElement('p');
    label.className = 'markdown-alert-label';
    label.textContent = alertLabels[kind];
    quote.prepend(label);
  }
}

/** Resolve generated heading slugs within this article, without adding global IDs. */
export function markdownFragments(container: HTMLElement): Map<string, HTMLElement> {
  const fragments = new Map<string, HTMLElement>();
  for (const node of container.querySelectorAll<HTMLElement>('[id],a[name]')) {
    for (const id of [node.id, node.getAttribute('name')]) if (id && !fragments.has(id)) fragments.set(id, node);
  }
  for (const heading of container.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
    const label = heading.textContent?.trim().toLowerCase() ?? '';
    const base = label.replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');
    if (!base) continue;
    let id = base;
    for (let suffix = 1; fragments.has(id) && fragments.get(id) !== heading; suffix++) id = `${base}-${suffix}`;
    fragments.set(id, heading);
  }
  return fragments;
}
