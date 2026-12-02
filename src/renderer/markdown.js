// Minimal, safe Markdown for model output: paragraphs, "- " and "1." lists,
// **bold**, *italic* and `code`. Everything is HTML-escaped first, so model
// output can never inject markup.
(function () {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');

  function render(text) {
    const out = [];
    let list = null;
    const close = () => {
      if (list) out.push(`</${list}>`);
      list = null;
    };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      const bullet = line.match(/^[-*•]\s+(.*)$/);
      const numbered = line.match(/^\d+[.)]\s+(.*)$/);
      if (bullet || numbered) {
        const type = bullet ? 'ul' : 'ol';
        if (list !== type) {
          close();
          out.push(`<${type}>`);
          list = type;
        }
        out.push(`<li>${inline((bullet || numbered)[1])}</li>`);
      } else if (line) {
        close();
        out.push(`<p>${inline(line.replace(/^#+\s*/, ''))}</p>`);
      } else {
        close();
      }
    }
    close();
    return out.join('');
  }

  window.Markdown = { render };
})();
