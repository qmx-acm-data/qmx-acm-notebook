const maxSourceLength = 20000;
const maxSvgLength = 2000000;
let framePromise: Promise<HTMLIFrameElement> | undefined;
let sequence = 0;

function renderer(document: Document): Promise<HTMLIFrameElement> {
  if (framePromise) return framePromise;
  framePromise = new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.className = 'markdown-mermaid-renderer';
    frame.title = 'Mermaid 渲染器';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.src = new URL('./mermaid-frame.html', document.URL).href;
    const timeout = window.setTimeout(() => {
      frame.remove(); framePromise = undefined;
      reject(new Error('Mermaid renderer did not load'));
    }, 8000);
    frame.addEventListener('load', () => { window.clearTimeout(timeout); resolve(frame); }, { once: true });
    document.body.append(frame);
  });
  return framePromise;
}

async function render(document: Document, source: string): Promise<{ svg: string; title: string }> {
  const frame = await renderer(document);
  const target = frame.contentWindow;
  if (!target) throw new Error('Mermaid renderer unavailable');
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => { cleanup(); reject(new Error('Mermaid rendering timed out')); }, 10000);
    function cleanup() { window.clearTimeout(timeout); window.removeEventListener('message', receive); }
    function receive(event: MessageEvent) {
      const data = event.data as { id?: unknown; result?: { svg?: unknown; title?: unknown } | null } | null;
      if (event.source !== target || event.origin !== 'null' || data?.id !== id) return;
      cleanup();
      const { svg, title } = data.result ?? {};
      if (typeof svg === 'string' && svg.length <= maxSvgLength && typeof title === 'string') resolve({ svg, title });
      else reject(new Error('Invalid Mermaid diagram'));
    }
    window.addEventListener('message', receive);
    target.postMessage({ id, source }, '*');
  });
}

export function renderMarkdownMermaid(container: HTMLElement): void {
  // Capture text before code controls or syntax highlighting can insert helper nodes.
  const blocks = [...container.querySelectorAll<HTMLElement>('pre > code.language-mermaid')].map(code => ({ code, source: code.textContent ?? '' }));
  if (!blocks.length) return;
  void (async () => {
    // Readers assemble the article before mounting it.
    await Promise.resolve();
    for (const [index, { code, source }] of blocks.entries()) {
      if (!code.isConnected || !container.contains(code)) continue;
      const pre = code.parentElement;
      const block = pre?.closest('.code-block') ?? pre;
      if (!block) continue;
      try {
        if (index >= 20 || source.length > maxSourceLength) throw new Error('Diagram limit');
        const { svg, title } = await render(container.ownerDocument, source);
        if (!container.contains(block) || !block.isConnected) continue;
        const document = container.ownerDocument;
        const image = document.createElement('img');
        image.className = 'markdown-mermaid-image';
        image.alt = title;
        // SVG in image context is inert and cannot run scripts or load external resources.
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await image.decode();
        if (!container.contains(block) || !block.isConnected) continue;
        const figure = document.createElement('figure');
        figure.className = 'markdown-mermaid';
        const preview = document.createElement('div');
        preview.className = 'markdown-mermaid-preview';
        preview.append(image);
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Mermaid 源码';
        block.replaceWith(figure);
        details.append(summary, block);
        figure.append(preview, details);
      } catch {
        if (!container.contains(block) || !block.isConnected) continue;
        const message = container.ownerDocument.createElement('p');
        message.className = 'markdown-mermaid-error';
        message.textContent = 'Mermaid 图未能渲染，已保留源码。';
        block.before(message);
      }
    }
  })();
}
