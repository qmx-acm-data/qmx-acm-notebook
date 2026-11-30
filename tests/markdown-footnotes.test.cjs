'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const marked = require('marked');
const { appPath } = require('./app-path.cjs');
const { parse } = require(appPath('ui/markdown-math.js'));

function references(html) {
  return [...html.matchAll(/<sup class="markdown-footnote-ref" id="([^"]+)"><a href="#([^"]+)"[^>]*>(\d+)<\/a><\/sup>/g)]
    .map(([, id, target, number]) => ({ id, target, number: Number(number) }));
}

test('footnotes use first-reference order and link each occurrence back from its note', () => {
  const html = parse('正文[^第二] 再[^one] 重复[^第二] 未定义[^missing]\n[^one]: First definition\n[^第二]: Second definition\n[^unused]: Unused definition', marked);
  const refs = references(html);
  assert.deepEqual(refs.map(ref => ref.number), [1, 2, 1]);
  assert.equal(refs[0].target, refs[2].target);
  assert.equal(new Set(refs.map(ref => ref.id)).size, 3);
  for (const { id, target } of refs) {
    assert.ok(html.includes(`<li id="${target}">`));
    assert.ok(html.includes(`class="markdown-footnote-backref" href="#${id}"`));
  }
  assert.ok(html.indexOf('Second definition') < html.indexOf('First definition'));
  assert.match(html, /未定义\[\^missing\]/);
  assert.doesNotMatch(html, /Unused definition|<h[1-6]/);
});

test('multiline definitions use normal Markdown and integrate with math and GFM tables', () => {
  const source = [
    '| Meaning |', '| --- |', '| Result[^NOTE] |',
    '[^note]: First **line**', '    same paragraph', '',
    '\tSecond paragraph and $x_i$.', '', '    - List entry', '',
    '    ```md', '    [^note]', '    ```', '',
    'Normal body follows.'
  ].join('\r\n');
  const html = parse(source, marked);
  const [body, footer] = html.split('<section class="markdown-footnotes"');
  assert.equal(references(body).length, 1);
  assert.match(body, /<td>Result<sup/);
  assert.match(body, /<p>Normal body follows\.<\/p>/);
  assert.match(footer, /<p>First <strong>line<\/strong>\nsame paragraph<\/p>/);
  assert.match(footer, /<p>Second paragraph and <span class="notebook-math-source"[^>]*>x_i<\/span>\.<\/p>/);
  assert.match(footer, /<li>List entry<\/li>/);
  assert.match(footer, /<pre><code class="language-md">\[\^note\]\n<\/code><\/pre>/);
  assert.equal(references(footer).length, 0);
});

test('escaping and code protect footnote syntax and labels stay out of HTML attributes', () => {
  const label = '实"<img-src=x-onerror=alert(1)>';
  const source = [
    '`[^inline]` and \\[^escape] and [^fence] and [^indent]', '',
    '```md', '[^fence]: fenced text', '```', '', '    [^indent]: indented text', '',
    `Actual footnote [^${label}]`, '', `[^${label}]: Safe **body**.`, '',
    '[^inline]: unused', '[^escape]: unused'
  ].join('\n');
  const html = parse(source, marked);
  assert.equal(references(html).length, 1);
  assert.match(html, /<code>\[\^inline\]<\/code> and \[\^escape\] and \[\^fence\] and \[\^indent\]/);
  assert.match(html, /<pre><code class="language-md">\[\^fence\]: fenced text\n<\/code><\/pre>/);
  assert.match(html, /<pre><code>\[\^indent\]: indented text\n<\/code><\/pre>/);
  assert.match(html, /Safe <strong>body<\/strong>/);
  assert.doesNotMatch(html, /<img|onerror|unused/);
});

test('parses of the same text have disjoint fragments and independent definitions', () => {
  const source = 'Body[^same]\n\n[^same]: Definition';
  const [first] = references(parse(source, marked));
  const [second] = references(parse(source, marked));
  assert.equal(first.number, 1);
  assert.equal(second.number, 1);
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.target, second.target);
  assert.equal(parse('Body[^same]', marked), '<p>Body[^same]</p>\n');
});
