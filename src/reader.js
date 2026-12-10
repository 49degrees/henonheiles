// The paper reader: research-paper.md rendered into a native <dialog> with
// every math expression typeset by KaTeX. The markdown is imported at build
// time, so the dialog shows the same text as the downloadable source.

import { typesetMarkdown } from './markdown.js';
import paperSource from '../research-paper.md?raw';

const headingId = (text) => {
  const numbered = /^(\d+)\./.exec(text);
  if (numbered) return `source-section-${numbered[1]}`;
  if (/^Appendix/i.test(text)) return 'source-appendix';
  if (/^References/i.test(text)) return 'source-references';
  return null;
};

const contentsLabel = (text) => {
  const numbered = /^(\d+)\./.exec(text);
  if (numbered) return String(Number(numbered[1])).padStart(2, '0');
  if (/^Appendix/i.test(text)) return 'A';
  if (/^References/i.test(text)) return 'R';
  return '·';
};

function enhance(article, contents) {
  article.querySelectorAll('h2').forEach((heading) => {
    const id = headingId(heading.textContent.trim());
    if (id) heading.id = id;
  });

  article.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('table-scroll')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'table-scroll';
    table.replaceWith(wrapper);
    wrapper.append(table);
  });

  article.querySelectorAll('pre').forEach((pre) => {
    pre.tabIndex = 0;
    pre.setAttribute('role', 'region');
    pre.setAttribute('aria-label', 'Source code or original logged output, scroll to read');
  });

  article.querySelectorAll('h2').forEach((heading) => {
    if (!heading.id) return;
    const link = document.createElement('a');
    link.href = `#${heading.id}`;
    const label = document.createElement('span');
    label.className = 'mono';
    label.textContent = contentsLabel(heading.textContent.trim());
    const title = document.createElement('span');
    title.textContent = heading.textContent.trim().replace(/^\d+\.\s*/, '');
    link.append(label, title);
    link.addEventListener('click', (event) => {
      event.preventDefault();
      heading.scrollIntoView({ block: 'start' });
    });
    contents.append(link);
  });
}

export function initPaperReader({ dialog, openers = [], contents, article }) {
  let rendered = false;
  let opener = null;

  const renderOnce = () => {
    if (rendered) return;
    article.innerHTML = typesetMarkdown(paperSource);
    enhance(article, contents);
    rendered = true;
  };

  const open = (trigger = null) => {
    if (dialog.open) return;
    opener = trigger || document.activeElement;
    if (!trigger && (!opener || opener === document.body)) opener = openers[0] || null;
    renderOnce();
    dialog.showModal();
    if (window.location.hash !== '#paper') {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}#paper`);
    }
  };

  const close = () => {
    if (!dialog.open) return;
    dialog.close();
    if (window.location.hash === '#paper') {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    const target = opener;
    opener = null;
    requestAnimationFrame(() => {
      if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
    });
  };

  openers.forEach((button) => button?.addEventListener('click', () => open(button)));
  dialog.querySelectorAll('[data-close-paper]').forEach((button) => button.addEventListener('click', close));

  // Escape is delivered as the dialog's cancel event.
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  // Clicking the backdrop closes the reader; clicks inside the panel do not.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });

  // Direct links and browser Back/Forward also drive the reader.
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#paper') open(null);
    else if (dialog.open) close();
  });

  if (window.location.hash === '#paper') open(null);

  return { open, close };
}
