'use strict';
const { appPath } = require('./app-path.cjs');
const {test}=require('node:test'); const assert=require('node:assert/strict');
const {createPlatformService}=require(appPath('electron/platform-service.cjs'));
function harness(fetcher){let store={};return {service:createPlatformService({read:()=>structuredClone(store),save:(_n,v)=>{store=structuredClone(v);},fetcher,now:()=> '2026-11-08T08:00:00Z'}),get:()=>store};}
function cfFetch({fail=false,rating=1061}={}){return async url=>{if(fail)throw new Error('network offline');const u=String(url);return {ok:true,json:async()=>u.includes('user.info')?{status:'OK',result:[{handle:'time-lo',rating,maxRating:rating}]}:u.includes('user.rating')?{status:'OK',result:[]}:{status:'OK',result:[]}};};}
test('binding persists verified account and zero is a valid public solved count',async()=>{const h=harness(cfFetch());await h.service.bind('CF','https://codeforces.com/profile/time-lo');const entry=h.get().CF;assert.equal(entry.binding.username,'time-lo');assert.equal(entry.data.solvedCount,0);assert.equal(entry.updatedAt,'2026-11-08T08:00:00Z');assert.equal(h.service.isBusy(),false);});
test('invalid URLs and failed account verification never replace an existing binding',async()=>{const h=harness(cfFetch());await h.service.bind('CF','https://codeforces.com/profile/time-lo');const before=structuredClone(h.get());await assert.rejects(h.service.bind('CF','https://evil.example/profile/a'));assert.deepEqual(h.get(),before);const failing=createPlatformService({read:()=>structuredClone(before),save:()=>assert.fail('failed bind must not save'),fetcher:cfFetch({fail:true})});await assert.rejects(failing.bind('CF','https://codeforces.com/profile/other'));});
test('refresh keeps last successful statistics and records failed attempts',async()=>{let failed=false;const h=harness(url=>cfFetch({fail:failed})(url));await h.service.bind('CF','https://codeforces.com/profile/time-lo');const old=structuredClone(h.get().CF.data);failed=true;await h.service.refresh('CF');assert.deepEqual(h.get().CF.data,old);assert(h.get().CF.error);assert.equal(h.get().CF.updatedAt,'2026-11-08T08:00:00Z');h.service.unbind('CF');assert.deepEqual(h.get(),{});});
test('duplicate operations cannot race binding or unbinding',async()=>{let release;const gate=new Promise(resolve=>release=resolve);const h=harness(async url=>{await gate;return cfFetch()(url);});const pending=h.service.bind('CF','https://codeforces.com/profile/time-lo');await assert.rejects(h.service.bind('CF','https://codeforces.com/profile/other'));assert.throws(()=>h.service.unbind('CF'));release();await pending;h.service.unbind('CF');assert.equal(h.service.isBusy(),false);});

test('AT refresh repairs a legacy 0/7, saves changes only, and retains verified counts on partial failure', async () => {
  const profileUrl = 'https://atcoder.jp/users/alice';
  const url = 'https://atcoder.jp/contests/abc483';
  const older = { name: 'Older contest', url: 'https://atcoder.jp/contests/abc470', date: '2026-10-01T12:00:00Z', rating: 950, solvedCount: 2, problemCount: 6 };
  const recent = { name: 'ABC 483', url, date: '2026-11-07T22:40:00+09:00', rating: 820, solvedCount: 0, problemCount: 7 };
  let store = { AT: { binding: { platform: 'AT', id: 'alice', username: 'alice', url: profileUrl }, data: { profileUrl, username: 'alice', contests: [recent, older], ratingHistory: [older, recent], solvedCount: 100, submissionCount: 500 }, updatedAt: '2026-11-07T15:00:00Z' } };
  const history = [older, recent].map(row => ({ IsRated: true, ContestName: row.name, ContestScreenName: row.url.split('/').at(-1) + '.contest.atcoder.jp', EndTime: row.date, NewRating: row.rating }));
  const start = Date.parse('2026-11-07T21:00:00+09:00') / 1000;
  const tasks = 'abcdefg'.split('').map(task => `<a href="/contests/abc483/tasks/abc483_${task}">Task</a>`).join('');
  const tasksPage = `<time class="fixtime">2026-11-07 21:00:00+0900</time><time class="fixtime">2026-11-07 22:40:00+0900</time>${tasks}`;
  let mode = 'pending';
  let saves = 0;
  let clock = '2026-11-08T08:00:00Z';
  const calls = [];
  const service = createPlatformService({
    read: () => structuredClone(store),
    save: (_name, value) => { store = structuredClone(value); saves++; },
    now: () => clock,
    fetcher: async (request, options) => {
      calls.push(request);
      const text = value => ({ ok: true, text: async () => value });
      const json = value => ({ ok: true, json: async () => value });
      if (request === `${profileUrl}?lang=en`) return text('<title>alice - AtCoder</title><h3><a href="/users/alice">alice</a></h3>');
      if (request === `${profileUrl}/history/json`) {
        if (mode === 'offline history') return { ok: false, status: 503 };
        return json(history);
      }
      if (request === `${url}/tasks?lang=en`) return text(tasksPage);
      if (request.includes('/user_info?')) return json({ user_id: 'alice', accepted_count: 101 });
      assert.equal(options.cache, 'no-store');
      assert.equal(new URL(request).searchParams.get('from_second'), String(start));
      if (mode === 'offline submissions') return { ok: false, status: 503 };
      return json(mode === 'pending' ? [] : ['a', 'b', 'c'].map((task, index) => ({ id: index + 1, epoch_second: start + index, user_id: 'alice', problem_id: `abc483_${task}`, contest_id: 'abc483', result: 'AC' })));
    }
  });
  await service.refresh('AT');
  assert.equal(store.AT.data.contests[0].solvedCount, null, 'discard a legacy synthetic zero');
  assert.equal(store.AT.data.contests[0].problemCount, 7);
  assert.equal(store.AT.data.contests.length, 1);
  assert.equal(store.AT.data.ratingHistory.length, 2);
  assert.equal(store.AT.data.submissionCount, 500);
  assert.equal(store.AT.data.solvedCount, 101);
  mode = 'ready';
  await service.refresh('AT');
  assert.equal(store.AT.data.contests[0].solvedCount, 3);
  assert.equal(store.AT.data.ratingHistory.at(-1).solvedCount, 3);
  const before = saves;
  clock = '2026-11-08T09:00:00Z';
  await service.refresh('AT');
  assert.equal(saves, before);
  assert.equal(store.AT.updatedAt, '2026-11-08T08:00:00Z');
  for (mode of ['offline submissions', 'offline history']) {
    await service.refresh('AT');
    assert.equal(store.AT.data.contests[0].solvedCount, 3);
    assert.equal(store.AT.data.ratingHistory.length, 2);
    assert.equal(store.AT.data.ratingHistory.at(-1).solvedCount, 3);
  }
  assert.equal(calls.some(request => request.includes('/abc470/tasks')), false);
});
