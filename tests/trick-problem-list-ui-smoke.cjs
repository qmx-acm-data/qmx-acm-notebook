'use strict';
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { appPath } = require('./app-path.cjs');

const first = { url: 'https://www.luogu.com.cn/problem/P1873', title: '砍树' };
const second = { url: 'https://codeforces.com/contest/4/problem/A', title: 'Watermelon' };
const third = { url: 'https://atcoder.jp/contests/dp/tasks/dp_a', title: 'Frog 1' };

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, timezoneId: 'Asia/Shanghai' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ first }) => {
      const repo = 'test/markdown', sourceKey = 'https://api.github.com|' + repo;
      const scope = { repo, sourceKey, serverUrl: '' };
      const fixtures = {
        records: [{ ...scope, id: 'document:sample', kind: 'document', title: '砍树题解', pid: 'P1873', platform: 'LG', difficulty: '普及/提高−', tags: ['二分'], author: '公开作者', updatedAt: '2026-11-11T17:00:00Z' }],
        local: { records: [
          { id:'local:visible', kind:'local', title:'私有题解', clientId:'local-id', ownerId:42, problemUrl:'https://atcoder.jp/contests/dp/tasks/dp_a', tags:['私有标签'], difficulty:'100', updatedAt:'2026-01-02' },
          { id:'local:secret', kind:'local', title:'私有记录', clientId:'secret-id', ownerId:42, problemUrl:'https://codeforces.com/problemset/problem/4/A', tags:['不可出现在公开题单'], updatedAt:'2025-01-01' },
        ], favorites: [], mastery: {}, draft: {} },
        tricks: [{ ...scope, id: 'trick:sample', clientId: '00000000-0000-4000-8000-000000000001', kind:'trick', path:'tricks/00000000-0000-4000-8000-000000000001.md', sha:'trick-sha', authorId:42, author:{id:42,login:'alice'}, title:'练习题单验收', introduction:'简介', body:'## 正文\n二分答案', updatedAt:'2026-11-01', problemList:{sha:'list-1',problems:[first]} }],
        issues: [], settings:{repo,autoSync:false}, permissions:{repo,push:true,admin:false}, account:{id:42,login:'alice'},
      };
      window.listFixture = fixtures;
      window.listWrites = [];
      window.listLinks = [];
      window.failList = false;
      window.notebook = {
        bootstrap: async () => structuredClone(fixtures), sync: async () => structuredClone(fixtures),
        updateLocal: async value => { fixtures.local = structuredClone(value); return value; },
        saveTrickProblemList: async value => {
          window.listWrites.push(value);
          if (window.failList) throw Error('题单SHA冲突');
          const trick = fixtures.tricks[0];
          if (value.sha !== trick.problemList.sha || value.trickSha !== trick.sha || value.path !== trick.path) throw Error('Unexpected revision');
          trick.problemList = { sha: 'list-' + (window.listWrites.length + 1), problems: value.problems };
          return structuredClone(trick);
        },
        getProblemEnrichment: async url => {
          if (url === 'https://codeforces.com/contest/4/problem/A') return { platform:'CF', officialTags:['数学'], officialDifficulty:'800' };
          throw Error('题目未收录');
        },
        openExternal: async url => window.listLinks.push(url),
      };
    }, { first });
    await page.goto(pathToFileURL(appPath('ui/index.html')).href);
    await page.locator('.rail-nav-item[data-view=public]').click();
    assert.equal(await page.locator('.problem-list-row .problem-updated').innerText(), '2026/11/12');
    await page.locator('.problem-list-row').click();
    await page.locator('#detail-panel').getByText('更新于 2026/11/12', { exact:true }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.rail-nav-item[data-view=tricks]').click();
    const open = () => page.locator('.trick-row').click();
    await open();
    const section = page.getByRole('region', {name:'练习题单'});
    const publicTab = section.getByRole('tab', {name:'公开题单'});
    const localTab = section.getByRole('tab', {name:'本地题单'});
    const panel = () => section.getByRole('tabpanel');
    const rows = () => panel().locator('.problem-list-row');
    assert.equal(await section.evaluate(node => node.previousElementSibling.matches('.trick-content')), true);
    assert.deepEqual(await panel().getByRole('columnheader').allTextContents(), ['平台','题号','算法标签','题目','难度','作者','更新']);
    assert.match(await rows().innerText(), /P1873[\s\S]*二分[\s\S]*砍树[\s\S]*普及[\s\S]*公开作者[\s\S]*2026\/11\/12/);
    assert.equal(await rows().locator('time').getAttribute('datetime'), '2026-11-11T17:00:00.000Z');
    await rows().getByRole('link', {name:'砍树',exact:true}).click();
    assert.deepEqual(await page.evaluate(() => window.listLinks), [first.url]);
    await page.setViewportSize({width:390,height:844});
    const scroll = panel().getByRole('region', {name:'公开题单列表'});
    assert.ok(await scroll.evaluate(node => node.scrollWidth > node.clientWidth && document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:1440,height:940});
    async function add({url,title}) {
      await panel().getByRole('button', {name:'添加题目',exact:true}).click();
      await panel().getByLabel('新题目链接').fill(url);
      await panel().getByLabel('新题目名称（可选）').fill(title);
    }
    const save = () => panel().getByRole('button', {name:'保存题单'}).click();
    const confirmation = () => panel().getByRole('status').getByText('题单已保存。', {exact:true}).waitFor();
    await add(second);
    await page.evaluate(() => { window.failList = true; });
    await save();
    await panel().getByText('保存失败：题单SHA冲突').waitFor();
    assert.equal(await panel().getByLabel('新题目链接').inputValue(), second.url);
    await page.evaluate(() => { window.failList = false; });
    await save(); await confirmation();
    assert.equal(await rows().count(), 2);
    const indexedRow = rows().filter({ hasText: 'Watermelon' });
    await indexedRow.getByText('数学', { exact: true }).waitFor();
    assert.equal(await indexedRow.locator('.problem-difficulty').innerText(), 'CF 800');
    assert.equal(await indexedRow.locator('.problem-author').innerText(), '—');
    assert.equal(await indexedRow.locator('.problem-updated').innerText(), '—');
    assert.doesNotMatch(await indexedRow.innerText(), /不可出现在公开题单/);
    const publicInputs = await page.evaluate(() => window.listWrites);
    assert.equal(publicInputs.length, 2);
    assert.equal(publicInputs[1].sha, 'list-1');
    assert.deepEqual(publicInputs[1].problems, [first, second]);
    assert.equal(await page.evaluate(() => window.listFixture.local.trickProblemLists), undefined);

    await localTab.click();
    await add(third); await save(); await confirmation();
    assert.match(await rows().innerText(), /私有标签[\s\S]*Frog 1[\s\S]*100[\s\S]*alice[\s\S]*2026\/01\/02/);
    const stored = await page.evaluate(() => window.listFixture.local.trickProblemLists);
    assert.deepEqual(Object.values(stored), [[third]]);
    assert.equal(await page.evaluate(() => window.listWrites.length), 2);
    await page.locator('.trick-back').click(); await open(); await localTab.click();
    assert.equal(await rows().getByRole('link', {name:'Frog 1',exact:true}).count(), 1);
    await panel().getByRole('button', {name:'编辑题单'}).click();
    await panel().getByRole('button', {name:'移除第 1 题'}).click();
    await save(); await confirmation();
    assert.equal(await rows().count(), 0);
    await add(third); await save(); await confirmation();

    await page.evaluate(() => { window.listFixture.account = {id:43,login:'bob'}; });
    await page.locator('#sync-button').click();
    await page.locator('.trick-row').waitFor(); await open();
    assert.equal(await publicTab.getAttribute('aria-selected'), 'true');
    assert.equal(await rows().count(), 2);
    assert.equal(await panel().getByRole('button', {name:'添加题目',exact:true}).count(), 0);
    await localTab.click();
    assert.equal(await rows().count(), 0);
    assert.equal(await panel().getByRole('button', {name:'添加题目',exact:true}).count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS Trick lists: reader footer, compact columns, link opening, mobile scroll, public CAS retry, local save/delete, account and permission isolation');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
