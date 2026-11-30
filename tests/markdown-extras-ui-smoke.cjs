'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { appPath } = require('./app-path.cjs');
const { createServer } = require('../server.js');

const source = [
  '# 阅读示例', '', '[跳到中文标题](#%E4%B8%AD%E6%96%87%E6%A0%87%E9%A2%98) · [跳到第二个标题](#中文标题-1)', '',
  '正文中的 ==重点 **加粗**==、~~过时做法~~、`==代码原文==` 和脚注[^note]，重复引用[^note]。', '',
  '> [!TIP]', '> 推荐用 **前缀和**。', '', '> [!WARNING]', '> 记得检查边界。', '',
  '> [!NOTE] 这是行内示例。', '', '> 普通引文。', '',
  '## 中文标题', '', '任务清单', '', '- [x] 已完成', '- [ ] 未完成', '',
  '<details>', '<summary>查看说明</summary>', '', '折叠区中的 **Markdown**。', '', '</details>', '',
  '## 中文标题', '', '[引用链接][docs]', '', '[docs]: https://example.com/help', '',
  '![点阵示例](data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)', '',
  '```math', 'a_i = \\frac{1}{2}', '```', '',
  '```ts', 'const total: number = 1;', '```', '',
  '```sh', 'echo "$HOME"', '```', '',
  '```html', '<b>example</b>', '```', '',
  '[^note]: 脚注含公式 $x_i$ 和 **加粗**。', '', '    第二段。', '',
  '<script>window.__markdownInjected = true</script>',
].join('\n');

async function check(browser, url, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(body => {
      const repo = 'test/markdown';
      const records = [{ id: 'document:reader.md', kind: 'document', repo, path: 'reader.md', title: '格式验收', body }];
      const payload = { records, issues: [], account: null, permissions: { repo }, settings: { repo, autoSync: false }, local: { records: [], favorites: [], mastery: {}, draft: {} } };
      window.notebook = { bootstrap: async () => structuredClone(payload), sync: async () => structuredClone(payload), openExternal: async () => {} };
    }, source);
    await page.goto(url);
    await page.locator('.rail-nav-item[data-view="public"]').click();
    await page.locator('.record-card .card-title').click();
    const reader = page.locator('#detail-panel .markdown-body');
    assert.equal(await reader.locator('mark strong').innerText(), '加粗');
    assert.equal(await reader.locator('del').innerText(), '过时做法');
    assert.equal(await reader.locator('p code').first().textContent(), '==代码原文==');
    const tip = reader.locator('.markdown-alert-tip');
    assert.equal(await tip.locator('.markdown-alert-label').innerText(), '提示');
    assert.equal(await tip.locator('strong').innerText(), '前缀和');
    assert.equal(await reader.locator('.markdown-alert-warning').count(), 1);
    assert.equal(await reader.locator('blockquote:not(.markdown-alert)').count(), 2);
    assert.equal(await reader.locator('.markdown-task-marker').count(), 2);
    const fold = reader.locator('details').filter({ has: page.getByText('查看说明', { exact: true }) });
    assert.equal(await fold.getAttribute('open'), null);
    await fold.locator('summary').click();
    assert.equal(await fold.locator('strong').innerText(), 'Markdown');
    for (const [name, index] of [['跳到中文标题', 0], ['跳到第二个标题', 1]]) {
      await reader.getByRole('link', { name, exact: true }).click();
      assert.equal(await reader.getByRole('heading', { name: '中文标题', exact: true }).nth(index).evaluate(node => node === document.activeElement), true);
    }
    const references = reader.locator('.markdown-footnote-ref a');
    const footnote = reader.locator('.markdown-footnotes li');
    assert.deepEqual(await references.allTextContents(), ['1', '1']);
    assert.equal(await footnote.locator('.katex').count(), 1);
    assert.equal(await footnote.locator('strong').innerText(), '加粗');
    assert.match(await footnote.innerText(), /第二段/);
    await references.last().click();
    assert.equal(await footnote.evaluate(node => node === document.activeElement), true);
    await footnote.locator('.markdown-footnote-backref').last().click();
    assert.equal(await reader.locator('.markdown-footnote-ref').last().evaluate(node => node === document.activeElement), true);
    for (const lang of ['typescript', 'bash', 'markup']) assert.ok(await reader.locator(`pre code.language-${lang} .token`).count(), lang);
    const math = reader.locator('.katex-display');
    assert.equal(await math.count(), 1);
    const image = reader.getByRole('img', { name: '点阵示例' });
    await image.evaluate(node => node.decode());
    assert.equal(await reader.getByRole('link', { name: '引用链接' }).getAttribute('href'), 'https://example.com/help');
    assert.equal(await reader.locator('script,[onerror]').count(), 0);
    assert.equal(await page.evaluate(() => window.__markdownInjected), undefined);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.deepEqual(errors, []);
    if (width > 390 && process.env.QMX_MARKDOWN_SCREENSHOT) await reader.screenshot({ path: process.env.QMX_MARKDOWN_SCREENSHOT });
  } finally { await page.close(); }
}

module.exports = { source };

if (require.main === module) (async () => {
  const server = createServer({ baseDir: appPath('.') });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    await check(browser, pathToFileURL(appPath('ui/index.html')).href, 1220);
    await check(browser, `http://127.0.0.1:${server.address().port}/ui/`, 390);
    console.log('PASS Markdown extras: alerts, footnotes and backlinks, heading slugs, mark, math fences, details, images and Prism, file and HTTP');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
