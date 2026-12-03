'use strict';
// Run existing behavior tests sequentially; inherit output and fail on the first error.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const built = require('./build-app.cjs').main();
const suites = [
  'navigation-smoke.cjs',
  'tricks-ui-smoke.cjs',
  'trick-problem-list-ui-smoke.cjs',
  'favorites-center-ui-smoke.cjs',
  'appearance-ui-smoke.cjs',
  'repositories-ui-smoke.cjs',
  'public-local-solution-smoke.cjs',
  'public-problem-list-ui-smoke.cjs',
  'own-solutions-ui-smoke.cjs',
  'author-avatar-ui-smoke.cjs',
  'tag-picker-interaction-ui-smoke.cjs',
  'tag-picker-paint-ui-smoke.cjs',
  'search-ui-smoke.cjs',
  'ui-tag-picker.cjs',
  'daily-problem-ui-smoke.cjs',
  'daily-problem-tags-ui.cjs',
  'daily-problem-remount-ui.cjs',
  'daily-problem-context-ui.cjs',
  'daily-problem-result-ui.cjs',
  'daily-difficulty-colors-ui.cjs',
  'daily-luogu-range-ui.cjs',
  'problem-enrichment-ui-smoke.cjs',
  'library-sync-ui-smoke.cjs',
  'clist-shared-cache-ui-smoke.cjs',
  'clist-bulk-ui-smoke.cjs',
  'difficulty-backfill-ui-smoke.cjs',
  'daily-platform-tags-ui.cjs',
  'algorithm-notes-ui-smoke.cjs',
  'algorithm-interaction-ui-smoke.cjs',
  'learning-roadmap-ui-smoke.cjs',
  'algorithm-reading-ui-smoke.cjs',
  'markdown-format-ui-smoke.cjs',
  'markdown-mermaid-ui-smoke.cjs',
  'markdown-extras-ui-smoke.cjs',
  'markdown-color-ui-smoke.cjs',
  'platform-ui-smoke.cjs',
  'contests-ui-smoke.cjs',
  'update-ui-smoke.cjs',
  'startup-update-smoke.cjs'
];
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
for (const suite of suites) {
  console.log(`\nBehavior regression: ${suite}`);
  const child = spawnSync(process.execPath, [path.join(root, 'tests', suite)], {
    cwd: root, stdio: 'inherit', env: { ...process.env, QMX_APP_ROOT: built }
  });
  if (child.error) { console.error(child.error.message); process.exit(1); }
  if (child.status !== 0) process.exit(child.status || 1);
}
console.log(`PASS: ${suites.length} existing UI behavior suites`);
