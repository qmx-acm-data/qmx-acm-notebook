'use strict';

// Run after pnpm build:app: node tests/algorithm-interaction-ui-smoke.cjs
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { appPath } = require('./app-path.cjs');
const tree = require(appPath('ui/algorithm-tree.js'));
const entries = [];
(function walk(node, ancestors = []) {
  entries.push({ node, ancestors });
  (node.children || []).forEach(child => walk(child, [...ancestors, node]));
})(tree);
const levels = { basic: '入门', beginner: '初级', intermediate: '中级', advanced: '高级', expert: '挑战' };
const topic = entries.find(({ node }) => levels[node.color] && !node.children?.length);
assert.ok(topic, 'built directory contains a graded algorithm for nested badge coverage');
const rowSelector = id => `.alg-tree-item[data-node-id="${id}"] > .alg-tree-row`;
const itemSelector = id => `.alg-tree-item[data-node-id="${id}"]`;

async function openAlgorithms(browser, errors) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  // Only the host bridge is a fixture: all markup, application code, styles and
  // curriculum data come from the actual build, with no network or remote writes.
  await page.addInitScript(() => {
    window.notebook = {
      bootstrap: async () => ({
        records: [], issues: [], algorithmNotes: [],
        account: { id: 42, login: 'interaction-fixture' },
        permissions: { repo: 'test/notebook', push: false, admin: false },
        settings: { repo: 'test/notebook', autoSync: false },
        local: { records: [], favorites: [], mastery: {}, draft: {} },
      }),
      updateLocal: async () => {},
      saveSettings: async settings => settings,
      openExternal: async () => {},
    };
  });
  await page.goto(pathToFileURL(appPath('ui/index.html')).href);
  await page.locator('.rail-nav-item[data-view="algorithms"]').click();
  await page.locator('.alg-browser').waitFor();
  await page.mouse.move(1400, 900);
  await page.waitForFunction(() => document.querySelector('.sidebar').getBoundingClientRect().width <= 73);
  for (const ancestor of topic.ancestors) {
    const item = page.locator(itemSelector(ancestor.id));
    if (await item.getAttribute('aria-expanded') === 'false') {
      await page.locator(rowSelector(ancestor.id)).locator('button.alg-disclosure').click();
    }
  }
  return page;
}

async function assertNoTreeTooltip(page, label) {
  assert.equal(await page.locator('.alg-tooltip, [role="tooltip"]:visible').count(), 0, `${label}: no floating tooltip`);
}

async function checkTreeHover(page, label) {
  const row = page.locator(rowSelector(topic.node.id));
  const parent = page.locator(rowSelector(topic.ancestors.at(-1).id));
  const badge = row.locator('.alg-badge');
  const count = row.locator('.alg-node-count');
  assert.equal(await badge.textContent(), levels[topic.node.color], `${label}: difficulty badge label`);
  assert.equal(await count.getAttribute('title'), null, `${label}: note count has no native tooltip`);
  for (const trigger of [row, row.locator('.alg-tree-label'), badge, count, parent.locator('.alg-node-kind')]) {
    await trigger.hover();
    await assertNoTreeTooltip(page, label);
  }
}

async function checkTreeSelection(page, theme) {
  await page.locator('#theme-select').selectOption(theme);
  await page.waitForFunction(theme => document.body.dataset.theme === theme, theme);
  const target = page.locator(rowSelector(topic.node.id));
  const otherId = topic.ancestors.at(-1).id;
  const selectedBefore = await page.locator('.alg-tree-item[aria-selected="true"]').getAttribute('data-node-id');
  await checkTreeHover(page, theme);
  assert.equal(await page.locator('.alg-tree-item[aria-selected="true"]').getAttribute('data-node-id'), selectedBefore, 'hover never changes selection');
  await target.scrollIntoViewIfNeeded();

  // Keep references to all visible items and rows across an ordinary selection.
  // This detects tree reconstruction directly, without fragile time thresholds.
  await page.evaluate(() => {
    window.__interactionRows = Array.from(document.querySelectorAll('.alg-tree-item')).map(item => ({ item, row: item.querySelector(':scope > .alg-tree-row') }));
    window.__interactionScroll = document.querySelector('.alg-tree-scroll').scrollTop;
  });
  await target.locator('.alg-tree-label').click();
  assert.equal(await page.locator(itemSelector(topic.node.id)).getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.alg-tree-item[aria-selected="true"]').count(), 1);
  assert.equal(await page.locator('.alg-detail-title').textContent(), topic.node.fullLabel || topic.node.label);
  const retained = await page.evaluate(() => ({
    count: window.__interactionRows.length,
    identical: window.__interactionRows.every(({ item, row }) => item.isConnected && row.isConnected
      && item === document.querySelector(`.alg-tree-item[data-node-id="${item.dataset.nodeId}"]`)
      && row === item.querySelector(':scope > .alg-tree-row')),
    scrollDelta: document.querySelector('.alg-tree-scroll').scrollTop - window.__interactionScroll,
  }));
  assert.ok(retained.count > 2 && retained.identical, `${theme}: selecting a visible node retains existing tree DOM identity`);
  assert.ok(Math.abs(retained.scrollDelta) <= 1, `${theme}: selecting an already visible node preserves tree scroll`);

  // Real pointer hover must distinguish an unselected directory immediately,
  // while the selected algorithm retains its selected presentation.
  await page.locator(rowSelector(otherId)).scrollIntoViewIfNeeded();
  await page.mouse.move(1400, 900);
  const idle = await page.locator(rowSelector(otherId)).evaluate(row => ({ background: getComputedStyle(row).backgroundColor, border: getComputedStyle(row).borderTopColor }));
  await page.locator(rowSelector(otherId)).evaluate(row => {
    row.addEventListener('pointerover', () => {
      window.__interactionHover = { background: getComputedStyle(row).backgroundColor, border: getComputedStyle(row).borderTopColor };
    }, { once: true });
  });
  await page.locator(rowSelector(otherId)).hover();
  const hover = await page.evaluate(() => window.__interactionHover);
  assert.ok(hover && (hover.background !== idle.background || hover.border !== idle.border), `${theme}: row hover feedback appears in its pointerover task`);
  assert.equal(await page.locator(itemSelector(topic.node.id)).getAttribute('aria-selected'), 'true', 'hovering another row retains selected state');

  const topicItem = page.locator(itemSelector(topic.node.id));
  await topicItem.focus();
  await assertNoTreeTooltip(page, `${theme} focused algorithm`);
  await page.keyboard.press('ArrowUp');
  const focused = await page.evaluate(() => document.activeElement.dataset.nodeId);
  assert.ok(focused && focused !== topic.node.id, 'keyboard moves to a different visible row');
  assert.equal(await topicItem.getAttribute('aria-selected'), 'true', 'moving focus retains selection');
  await assertNoTreeTooltip(page, `${theme} after ArrowUp`);

  const parentItem = page.locator(itemSelector(otherId));
  await parentItem.focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await parentItem.getAttribute('aria-expanded'), 'false', 'ArrowLeft collapses the focused directory');
  assert.equal(await topicItem.count(), 0, 'collapsed directory hides the algorithm');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.nodeId), otherId, 'collapse retains directory focus');
  await assertNoTreeTooltip(page, `${theme} collapsed directory`);
  await page.keyboard.press('ArrowRight');
  assert.equal(await parentItem.getAttribute('aria-expanded'), 'true', 'ArrowRight expands the focused directory');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.nodeId), topic.ancestors.at(-1).children[0].id, 'ArrowRight enters the expanded directory');
  await parentItem.focus();
  await page.keyboard.press('Enter');
  assert.equal(await parentItem.getAttribute('aria-selected'), 'true', 'Enter selects the focused directory');
  await topicItem.focus();
  await page.keyboard.press('Enter');
  assert.equal(await topicItem.getAttribute('aria-selected'), 'true', 'Enter selects the focused algorithm');
  assert.equal(await page.locator('.alg-detail-title').textContent(), topic.node.fullLabel || topic.node.label);
  await assertNoTreeTooltip(page, `${theme} after Enter`);
}

async function nativeWheelChaining(page, selector, label) {
  const scroller = page.locator(selector);
  const geometry = await scroller.evaluate(element => {
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
    element.scrollTop = 0;
    return { client: element.clientHeight, content: element.scrollHeight };
  });
  assert.ok(geometry.content > geometry.client + 100, `${label}: fixture genuinely overflows internally`);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  let box = await scroller.boundingBox();
  assert.ok(box && box.y >= 0 && box.y + box.height <= 845, `${label}: wheel target is inside the 390px viewport`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const outerBefore = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 180);
  await page.waitForFunction(selector => document.querySelector(selector).scrollTop > 30, selector);
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - outerBefore) <= 1, `${label}: interior wheel scrolls the inner panel first`);

  await scroller.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const boundary = await page.evaluate(selector => ({
    outer: scrollY, remaining: document.documentElement.scrollHeight - innerHeight - scrollY,
    inner: document.querySelector(selector).scrollTop,
  }), selector);
  assert.ok(boundary.remaining > 100, `${label}: outer page has room beyond inner bottom boundary`);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(before => scrollY > before + 30, boundary.outer);
  assert.ok(Math.abs((await scroller.evaluate(element => element.scrollTop)) - boundary.inner) <= 1, `${label}: inner remains at bottom while wheel chains to outer page`);

  await scroller.evaluate(element => {
    element.scrollIntoView({ block: 'center', behavior: 'instant' });
    element.scrollTop = 0;
  });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  box = await scroller.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const topOuter = await page.evaluate(() => scrollY);
  assert.ok(topOuter > 100, `${label}: outer page can scroll above inner top boundary`);
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(before => scrollY < before - 30, topOuter);
  assert.equal(await scroller.evaluate(element => element.scrollTop), 0, `${label}: top boundary chains wheel upward`);
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  try {
    const page = await openAlgorithms(browser, errors);
    for (const theme of ['light', 'dark']) await checkTreeSelection(page, theme);
    await page.setViewportSize({ width: 390, height: 844 });
    for (const theme of ['light', 'dark']) {
      await page.locator('#theme-select').selectOption(theme);
      await checkTreeHover(page, `${theme} 390px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${theme}: no 390px document overflow`);
    }
    await nativeWheelChaining(page, '.alg-tree-scroll', '390px knowledge tree');

    await page.locator('[data-mode="path"]').click();
    await page.locator('.arm').waitFor();
    await page.locator('.arm-actual-button').click();
    // The approved roadmap uses outer-page vertical scrolling and native inner
    // horizontal panning at 100%; retain real wheel coverage for this layout.
    const graph = page.locator('.arm-graph-scroll');
    await graph.evaluate(element => { element.scrollIntoView({ block: 'start', behavior: 'instant' }); element.scrollLeft = 0; });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const graphGeometry = await graph.evaluate(element => ({ client: element.clientWidth, content: element.scrollWidth, vertical: element.scrollHeight - element.clientHeight }));
    assert.ok(graphGeometry.content > graphGeometry.client + 100, `390px actual-size roadmap genuinely overflows horizontally: ${JSON.stringify(graphGeometry)}`);
    assert.ok(graphGeometry.vertical <= 1, 'approved roadmap leaves vertical scrolling to the page');
    const graphBox = await graph.boundingBox();
    await page.mouse.move(graphBox.x + graphBox.width / 2, Math.max(40, graphBox.y + 120));
    await page.mouse.wheel(220, 0);
    await page.waitForFunction(() => document.querySelector('.arm-graph-scroll').scrollLeft > 30);
    const graphOuter = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 240);
    await page.waitForFunction(before => scrollY > before + 30, graphOuter);
    assert.equal(await graph.evaluate(element => element.scrollTop), 0, 'vertical wheel scrolls the page while graph keeps native horizontal position');
    await page.locator('[data-mode="tree"]').click();
    await page.locator('.alg-browser').waitFor();
    const rootItem = page.locator(itemSelector(tree.id));
    assert.equal(await rootItem.getAttribute('aria-selected'), 'true', 'fresh unfiltered tree render resets selection to root');
    assert.equal(await page.locator('.alg-tree-item[data-depth="2"]').count(), 0, 'fresh unfiltered tree collapses nested paths');
    await rootItem.focus();
    await assertNoTreeTooltip(page, 'focused tree root after returning from the roadmap');
    assert.deepEqual(errors, [], 'no renderer exceptions');
    console.log('PASS algorithm interactions: tooltip-free tree hover and focus, selection, retained tree DOM, keyboard collapse and expansion, mode switching, light/dark, 390px layout, native tree wheel chaining, roadmap horizontal pan and page scrolling');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
