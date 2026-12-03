// Generated from src/renderer/reading/mermaid-frame.ts; run pnpm modules:build.
"use strict";
const diagramEngine = window.mermaid;
let renderQueue = Promise.resolve();
window.addEventListener('message', event => {
    if (event.source !== window.parent || window.parent === window)
        return;
    const data = event.data;
    if (typeof data?.id !== 'number' || typeof data.source !== 'string' || (data.theme !== 'light' && data.theme !== 'dark'))
        return;
    const { id, source, theme } = data;
    // Initialization changes Mermaid's global config. Keep it and rendering in the same queue.
    renderQueue = renderQueue.then(() => renderDiagram(id, source, theme));
});
async function renderDiagram(id, source, theme) {
    const reply = (result) => window.parent.postMessage({ id, result }, '*');
    // Keep document-wide configuration under app control. Ordinary Mermaid comments remain valid.
    if (!diagramEngine || !source.trim() || source.length > 20000 || /^\s*---\s*(?:\r?\n|$)/.test(source) || /%%\s*\{/.test(source)) {
        reply(null);
        return;
    }
    try {
        diagramEngine.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, theme: theme === 'dark' ? 'dark' : 'neutral',
            look: 'classic', layout: 'dagre', maxTextSize: 20000, maxEdges: 200, suppressErrorRendering: true });
        const { svg } = await diagramEngine.render(`qmx-diagram-${id}`, source);
        const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const image = parsed.documentElement;
        if (image.localName !== 'svg' || image.namespaceURI !== 'http://www.w3.org/2000/svg')
            throw new Error('Invalid diagram');
        const [, , width, height] = (image.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
        if (!(width > 0 && height > 0 && width <= 12000 && height <= 12000))
            throw new Error('Invalid diagram dimensions');
        image.setAttribute('width', String(Math.ceil(width)));
        image.setAttribute('height', String(Math.ceil(height)));
        const title = image.querySelector('title')?.textContent?.trim() || 'Mermaid 图';
        reply({ svg: new XMLSerializer().serializeToString(image), title });
    }
    catch {
        reply(null);
    }
}
