'use strict';
const { appPath } = require('./app-path.cjs');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { createServer } = require('../server.js');

const diagram = `flowchart TD
    A["f(4) = 5"] --> B["f(3) = 3"]
    A --> C["f(2) = 2"]
    B --> D["f(2) = 2"]
    B --> E["f(1) = 1"]
    D --> F["f(1) = 1"]
    D --> G["f(0) = 1"]
    C --> H["f(1) = 1"]
    C --> I["f(0) = 1"]`;
const invalid = 'unrecognized diagram syntax';
const body = [
  '## 递归调用树', '```mermaid', diagram, '```', '',
  '```mermaid', invalid, '```', '',
  '```cpp', 'int main() {}', '```',
].join('\n');

async function check(browser, url, width) {
  const page = await browser.newPage({ viewport: { width, height: 920 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(body => {
      const repo = 'test/math';
      const records = [{ id: 'document:graph.md', kind: 'document', repo, path: 'graph.md', title: '递归调用树', body, author: 'test' }];
      const data = { records, issues: [], account: null, permissions: { repo }, settings: { repo, autoSync: false }, local: { records: [], favorites: [], mastery: {}, draft: {} } };
      window.notebook = { bootstrap: async () => structuredClone(data), sync: async () => structuredClone(data) };
    }, body);
    await page.goto(url);
    await page.locator('.rail-nav-item[data-view="public"]').click();
    assert.equal(await page.locator('iframe.markdown-mermaid-renderer').count(), 0, 'Load the engine only when opening a diagram');
    await page.locator('.record-card .card-title').click();
    const reader = page.locator('#detail-panel .markdown-body');
    const figure = reader.locator('figure.markdown-mermaid');
    const image = figure.getByRole('img');
    await image.waitFor({ timeout: 20000 });
    const rendered = await image.evaluate(img => {
      if (img.naturalWidth <= 0) throw new Error('Diagram image did not decode');
      const svg = decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1));
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      return {
        labels: [...doc.querySelectorAll('.nodes .node')].map(node => node.textContent.replace(/\s+/g, ' ').trim()),
        edges: doc.querySelectorAll('[data-edge="true"]').length,
      };
    });
    assert.deepEqual(rendered, { labels: ['f(4) = 5', 'f(3) = 3', 'f(2) = 2', 'f(2) = 2', 'f(1) = 1', 'f(1) = 1', 'f(0) = 1', 'f(1) = 1', 'f(0) = 1'], edges: 8 });
    assert.equal(await page.locator('iframe.markdown-mermaid-renderer').getAttribute('sandbox'), 'allow-scripts');
    assert.equal(await figure.locator('details').getAttribute('open'), null);
    await figure.locator('summary').click();
    assert.equal((await figure.locator('pre code').textContent()).trim(), diagram);
    await reader.locator('.markdown-mermaid-error').waitFor();
    const preview = figure.locator('.markdown-mermaid-preview');
    assert.equal(await preview.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
    const lightSource = await image.getAttribute('src');
    await page.evaluate(() => { document.body.dataset.theme = 'dark'; });
    const darkImage = figure.locator('img[data-diagram-theme="dark"]');
    await darkImage.waitFor();
    const darkSource = await darkImage.getAttribute('src');
    const normalizeSvg = src => decodeURIComponent(src).replace(/qmx-diagram-\d+/g, 'qmx-diagram');
    assert.notEqual(normalizeSvg(darkSource), normalizeSvg(lightSource), 'dark SVG uses a different palette');
    assert.equal(await preview.evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.notEqual(await figure.locator('details').getAttribute('open'), null, 'expanded source stays open');
    if (width > 390 && process.env.QMX_MERMAID_DARK_SCREENSHOT) {
      await figure.locator('summary').click();
      await figure.screenshot({ path: process.env.QMX_MERMAID_DARK_SCREENSHOT });
      await figure.locator('summary').click();
    }
    await page.evaluate(() => { document.body.dataset.theme = 'light'; });
    const lightImage = figure.locator('img[data-diagram-theme="light"]');
    await lightImage.waitFor();
    assert.equal(normalizeSvg(await lightImage.getAttribute('src')), normalizeSvg(lightSource));
    assert.equal((await reader.locator('pre code.language-mermaid').last().textContent()).trim(), invalid);
    assert.match(await reader.locator('pre code.language-cpp').textContent(), /int main/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    if (width > 390 && process.env.QMX_MERMAID_SCREENSHOT) {
      await figure.locator('summary').click();
      await figure.screenshot({ path: process.env.QMX_MERMAID_SCREENSHOT });
    }
  } finally { await page.close(); }
}

(async () => {
  const server = createServer({ baseDir: appPath('.') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    await check(browser, pathToFileURL(appPath('ui/index.html')).href, 1220);
    await check(browser, `http://127.0.0.1:${server.address().port}/ui/`, 390);
    console.log('PASS Mermaid: original recursion tree, offline file and HTTP, source fallback, sandbox and 390px layout');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
