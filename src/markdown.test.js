import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdownLite, escapeHtml, plainExcerpt } from './markdown.js';

test('renders bold, italic and code', () => {
  const html = renderMarkdownLite('**bold** and *soft* and `code`');
  assert.match(html, /<strong>bold<\/strong>/); assert.match(html, /<em>soft<\/em>/); assert.match(html, /<code>code<\/code>/);
});
test('renders headings and bullet lists', () => {
  const html = renderMarkdownLite('# Title\n- one\n- two\n\npara');
  assert.match(html, /<h3>Title<\/h3>/); assert.match(html, /<ul class="md-list"><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<p>para<\/p>/);
});
test('renders task items with done state', () => {
  const html = renderMarkdownLite('- [ ] todo\n- [x] done');
  assert.match(html, /md-task">.*☐.*todo/); assert.match(html, /md-task done">.*☑.*done/);
});
test('escapes HTML so notes cannot inject markup', () => {
  const html = renderMarkdownLite('<script>alert(1)</script> <img src=x onerror=alert(2)>');
  assert.doesNotMatch(html, /<script>/); assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;script&gt;/);
});
test('escapeHtml and plainExcerpt behave', () => {
  assert.equal(escapeHtml('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
  assert.equal(plainExcerpt('**hello**   world'), 'hello world');
  assert.ok(plainExcerpt('x'.repeat(300)).endsWith('…'));
});
