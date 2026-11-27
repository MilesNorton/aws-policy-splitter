/**
 * Lightweight, XSS-safe JSON syntax highlighter for policy previews.
 */

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function highlightJson(jsonString) {
  const escaped = escapeHtml(jsonString);
  return escaped.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      if (match.startsWith('"')) {
        if (match.endsWith(':')) {
          return `<span class="tok-key">${match.slice(0, -1)}</span><span class="tok-punct">:</span>`;
        }
        if (match === '"Allow"') {
          return `<span class="tok-allow">${match}</span>`;
        }
        if (match === '"Deny"') {
          return `<span class="tok-deny">${match}</span>`;
        }
        return `<span class="tok-str">${match}</span>`;
      }
      if (/true|false/.test(match)) {
        return `<span class="tok-bool">${match}</span>`;
      }
      if (/null/.test(match)) {
        return `<span class="tok-null">${match}</span>`;
      }
      return `<span class="tok-num">${match}</span>`;
    }
  );
}
