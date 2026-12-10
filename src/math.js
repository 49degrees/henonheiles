import katex from 'katex';

// One place for KaTeX settings, shared by the page and the paper reader.
// throwOnError is false so a malformed expression shows its source instead of
// breaking the page; the paper itself is checked to typeset cleanly.
export function mathHtml(tex, displayMode = false) {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    output: 'htmlAndMathml',
    strict: false,
  });
}
