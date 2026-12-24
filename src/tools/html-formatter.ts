import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link',
  'meta', 'param', 'source', 'track', 'wbr',
]);

export const BLOCK_ELEMENTS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'dd', 'div', 'dl',
  'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2',
  'h3', 'h4', 'h5', 'h6', 'header', 'html', 'head', 'li', 'main', 'nav',
  'ol', 'p', 'pre', 'section', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'title', 'tr', 'ul',
]);

export type HtmlToken =
  | { kind: 'open'; raw: string; name: string }
  | { kind: 'close'; raw: string; name: string }
  | { kind: 'void'; raw: string; name: string }
  | { kind: 'text'; raw: string }
  | { kind: 'markup'; raw: string };

function findTagEnd(input: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

export function tokenizeHtml(input: string): HtmlToken[] | TransformResult {
  const tokens: HtmlToken[] = [];
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      tokens.push({ kind: 'text', raw: input.slice(i) });
      break;
    }
    if (lt > i) tokens.push({ kind: 'text', raw: input.slice(i, lt) });
    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      if (end === -1) return fail('Unterminated comment');
      tokens.push({ kind: 'markup', raw: input.slice(lt, end + 3) });
      i = end + 3;
      continue;
    }
    const end = findTagEnd(input, lt + 1);
    if (end === -1) return fail('Unterminated tag');
    const raw = input.slice(lt, end + 1);
    if (raw.startsWith('<!') || raw.startsWith('<?')) {
      tokens.push({ kind: 'markup', raw });
    } else if (raw.startsWith('</')) {
      const name = (/^<\/\s*([^\s/>]+)/.exec(raw)?.[1] ?? '').toLowerCase();
      tokens.push({ kind: 'close', raw, name });
    } else {
      const name = (/^<\s*([^\s/>]+)/.exec(raw)?.[1] ?? '').toLowerCase();
      const selfClosing = /\/>$/.test(raw);
      if (VOID_ELEMENTS.has(name) || selfClosing) {
        tokens.push({ kind: 'void', raw, name });
      } else {
        tokens.push({ kind: 'open', raw, name });
        if (name === 'script' || name === 'style') {
          const closeRe = name === 'script' ? /<\/script(?=[\s/>])/gi : /<\/style(?=[\s/>])/gi;
          closeRe.lastIndex = end + 1;
          const closeMatch = closeRe.exec(input);
          if (!closeMatch) {
            return fail(`Unclosed element <${name}>`);
          }
          const closeLt = closeMatch.index;
          const closeEnd = findTagEnd(input, closeLt + 2);
          if (closeEnd === -1) {
            return fail(`Unclosed element <${name}>`);
          }
          if (closeLt > end + 1) {
            tokens.push({ kind: 'text', raw: input.slice(end + 1, closeLt) });
          }
          tokens.push({ kind: 'close', raw: input.slice(closeLt, closeEnd + 1), name });
          i = closeEnd + 1;
          continue;
        }
      }
    }
    i = end + 1;
  }
  return tokens;
}

export function formatHtml(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const tokens = tokenizeHtml(input);
  if (!Array.isArray(tokens)) return tokens;

  const stack: string[] = [];
  for (const token of tokens) {
    if (token.kind === 'open') stack.push(token.name);
    else if (token.kind === 'close') {
      const expected = stack.pop();
      if (expected === undefined) {
        return fail(`Unexpected closing tag </${token.name}>`);
      }
      if (expected !== token.name) {
        return fail(`Mismatched closing tag </${token.name}>; expected </${expected}>`);
      }
    }
  }
  if (stack.length > 0) {
    return fail(`Unclosed element <${stack[stack.length - 1]}> at end of input`);
  }

  const indentSize = Math.max(0, Math.min(8, Number(options.indent ?? 2) || 0));
  const pad = ' '.repeat(indentSize);
  const significant = tokens.filter(
    (t) => !(t.kind === 'text' && t.raw.trim() === ''),
  );

  const lines: string[] = [];
  let depth = 0;
  const isBlock = (t: HtmlToken): boolean =>
    (t.kind === 'open' || t.kind === 'close') && BLOCK_ELEMENTS.has(t.name);

  for (let idx = 0; idx < significant.length; idx += 1) {
    const token = significant[idx];
    const prev = significant[idx - 1];

    if (token.kind === 'close' && isBlock(token)) {
      depth = Math.max(0, depth - 1);
      const prevWasInline =
        prev &&
        (prev.kind === 'text' ||
          prev.kind === 'void' ||
          (prev.kind === 'open' && !BLOCK_ELEMENTS.has(prev.name)) ||
          (prev.kind === 'open' && prev.name === token.name));
      if (prevWasInline && lines.length > 0) {
        lines[lines.length - 1] += token.raw;
      } else {
        lines.push(pad.repeat(depth) + token.raw);
      }
      continue;
    }
    if (token.kind === 'open' && isBlock(token)) {
      lines.push(pad.repeat(depth) + token.raw);
      depth += 1;
      continue;
    }
    if (token.kind === 'text') {
      const text = token.raw.trim();
      const leadSpace = /^\s/.test(token.raw) ? ' ' : '';
      if (
        prev &&
        (prev.kind === 'text' ||
          prev.kind === 'void' ||
          (prev.kind === 'open' && !BLOCK_ELEMENTS.has(prev.name)) ||
          (prev.kind === 'close' && !BLOCK_ELEMENTS.has(prev.name)))
      ) {
        const line = lines[lines.length - 1];
        const spacer = /^\s/.test(token.raw) && !line.endsWith(' ') ? leadSpace : prev.kind === 'text' && !line.endsWith(' ') ? ' ' : '';
        lines[lines.length - 1] += `${spacer}${text}`;
      } else if (lines.length > 0 && prev && prev.kind === 'open') {
        // Text directly inside an element: append to its line (trimmed).
        lines[lines.length - 1] += text;
      } else {
        lines.push(pad.repeat(depth) + text);
      }
      continue;
    }
    // inline open / close / void / markup: append to current line if any.
    if (lines.length > 0 && prev && prev.kind !== 'close') {
      const spacer =
        prev.kind === 'text' && /\s$/.test(prev.raw) && !lines[lines.length - 1].endsWith(' ')
          ? ' '
          : '';
      lines[lines.length - 1] += spacer + token.raw;
    } else if (lines.length > 0 && token.kind === 'void') {
      lines[lines.length - 1] += token.raw;
    } else {
      lines.push(pad.repeat(depth) + token.raw);
    }
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'html-formatter',
  name: 'HTML Formatter',
  category: 'Format & convert',
  description: 'Beautify HTML with consistent indentation.',
  keywords: ['html', 'format', 'formatter', 'pretty', 'beautify'],
  sample: '<div><p>hello</p><p>world</p></div>',
  outputExtension: '.html',
  options: [{ key: 'indent', label: 'Indent', kind: 'number', default: 2 }],
  transform: formatHtml,
};

export default tool;
