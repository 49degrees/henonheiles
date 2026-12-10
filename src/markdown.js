// Markdown plus KaTeX, without a browser: used by the paper reader and
// checkable from Node. Math is extracted before markdown runs so TeX
// underscores and asterisks are never read as markdown emphasis.

import { marked } from 'marked';
import { mathHtml } from './math.js';

const CODE_FENCE = /(```[\s\S]*?```)/g;
const PLACEHOLDER = /@@MATH(\d+)@@/g;

export function typesetMarkdown(text) {
  const store = [];
  const parts = text.split(CODE_FENCE).map((chunk, index) => {
    if (index % 2 === 1) return chunk; // fenced code is left untouched
    return chunk
      .split('\n')
      .map((line) => {
        let out = line;
        out = out.replace(/\$\$([^$\n]+?)\$\$/g, (_match, tex) => {
          store.push({ tex, display: true });
          return `@@MATH${store.length - 1}@@`;
        });
        out = out.replace(/\$([^$\n]+?)\$/g, (_match, tex) => {
          store.push({ tex, display: false });
          return `@@MATH${store.length - 1}@@`;
        });
        return out;
      })
      .join('\n');
  });

  const html = marked.parse(parts.join(''), { gfm: true, breaks: false, async: false });
  return html.replace(PLACEHOLDER, (match, index) => {
    const entry = store[Number(index)];
    return entry ? mathHtml(entry.tex, entry.display) : match;
  });
}
