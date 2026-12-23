import type { ToolModule, ToolOptions, TransformResult } from './types';
import { BLOCK_ELEMENTS, tokenizeHtml, type HtmlToken } from './html-formatter';

const RAW_TEXT_ELEMENTS = new Set(['pre', 'textarea', 'script', 'style']);

function isInline(token: HtmlToken): boolean {
  if (token.kind === 'text' || token.kind === 'void') return true;
  if (token.kind === 'open' || token.kind === 'close') {
    return !BLOCK_ELEMENTS.has(token.name);
  }
  return false;
}

export function minifyHtml(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const tokens = tokenizeHtml(input);
  if (!Array.isArray(tokens)) return tokens;

  let out = '';
  const rawStack: string[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const token = tokens[idx];
    if (token.kind === 'markup' && token.raw.startsWith('<!--')) continue;
    if (rawStack.length > 0) {
      out += token.raw;
      if (token.kind === 'close' && token.name === rawStack[rawStack.length - 1]) {
        rawStack.pop();
      }
      continue;
    }
    if (token.kind === 'open' && RAW_TEXT_ELEMENTS.has(token.name)) {
      rawStack.push(token.name);
      out += token.raw;
      continue;
    }
    if (token.kind === 'text') {
      const collapsed = token.raw.replace(/\s+/g, ' ').trim();
      if (collapsed === '') continue;
      const prev = tokens[idx - 1];
      const next = tokens[idx + 1];
      const lead =
        /^\s/.test(token.raw) && prev && isInline(prev) && !out.endsWith(' ')
          ? ' '
          : '';
      const trail =
        /\s$/.test(token.raw) && next && isInline(next) ? ' ' : '';
      out += `${lead}${collapsed}${trail}`;
      continue;
    }
    out += token.raw;
  }
  return { status: 'ok', output: out.trim() };
}

const tool: ToolModule = {
  id: 'html-minifier',
  name: 'HTML Minifier',
  category: 'Format & convert',
  description: 'Remove whitespace and comments from HTML.',
  keywords: ['html', 'minify', 'minifier', 'compress'],
  sample: '<div>\n  <!-- note -->\n  <p> hello </p>\n</div>',
  outputExtension: '.html',
  options: [],
  transform: minifyHtml,
};

export default tool;
