// Markdown-lite: **bold**, *italic*, `code`, # headings, - lists, - [ ] tasks.
// Input is HTML-escaped first, so note text can never inject markup.
export function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function inline(s) {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
}
export function renderMarkdownLite(text) {
  const lines = escapeHtml(text).split('\n');
  const out = []; let list = null;
  const closeList = () => { if (list) { out.push('</ul>'); list = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const task = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (task) {
      if (!list) { out.push('<ul class="md-list">'); list = true; }
      const done = task[1].toLowerCase() === 'x';
      out.push(`<li class="md-task${done ? ' done' : ''}"><span aria-hidden="true">${done ? '☑' : '☐'}</span> ${inline(task[2])}</li>`);
    } else if (item) {
      if (!list) { out.push('<ul class="md-list">'); list = true; }
      out.push(`<li>${inline(item[1])}</li>`);
    } else if (heading) {
      closeList();
      const level = heading[1].length + 2; // h3..h5 inside cards
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    } else if (line.trim() === '') {
      closeList();
    } else {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join('');
}
export function plainExcerpt(text, max = 220) {
  const plain = String(text || '').replace(/[#>*`\-]/g, '').replace(/\s+/g, ' ').trim();
  return plain.length > max ? `${plain.slice(0, max)}…` : plain;
}
