import type { ToolModule, ToolOptions, TransformResult } from './types';
import { BLOCK_ELEMENTS } from './html-formatter';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = parseInt(body.slice(2), 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    if (body.startsWith('#')) {
      const code = parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function findTagEnd(input: string, start: number): number {
  let quote = '';
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (quote !== '') {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

export function stripHtmlTags(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const lineBreaks = Boolean(options.lineBreaks);
  let out = '';
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      out += decodeEntities(input.slice(i));
      break;
    }
    out += decodeEntities(input.slice(i, lt));
    const next = input[lt + 1];
    if (next === undefined || !/[a-zA-Z/!?]/.test(next)) {
      out += '<';
      i = lt + 1;
      continue;
    }
    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      if (end === -1) return { status: 'error', error: { message: 'Unterminated comment' } };
      i = end + 3;
      continue;
    }
    const end = findTagEnd(input, lt);
    if (end === -1) return { status: 'error', error: { message: 'Unterminated tag' } };
    const raw = input.slice(lt, end + 1);
    const nameMatch = /^<\/?\s*([a-zA-Z][a-zA-Z0-9-]*)/.exec(raw);
    const name = (nameMatch?.[1] ?? '').toLowerCase();
    const isClose = raw.startsWith('</');
    const isScriptStyle = name === 'script' || name === 'style';
    if (isScriptStyle && !isClose) {
      const closeTag = `</${name}>`;
      const closeAt = input.toLowerCase().indexOf(closeTag, end + 1);
      if (closeAt === -1) {
        i = input.length;
        continue;
      }
      i = closeAt + closeTag.length;
      continue;
    }
    if (lineBreaks && BLOCK_ELEMENTS.has(name)) {
      if (isClose) out += '\n';
      else if (name === 'br') out += '\n';
      else if (out !== '' && !out.endsWith('\n')) out += '\n';
    }
    i = end + 1;
  }
  const output = lineBreaks
    ? out.replace(/\n{3,}/g, '\n\n').split('\n').map((l) => l.trim()).filter((l, idx, arr) => !(l === '' && (idx === 0 || idx === arr.length - 1))).join('\n')
    : out;
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'strip-html',
  name: 'Strip HTML Tags',
  category: 'Text',
  description: 'Extract plain text from HTML markup, decoding entities.',
  keywords: ['html', 'strip', 'tags', 'plain text', 'extract'],
  sample: '<p>Hello <b>world</b> &amp; friends</p>',
  outputExtension: '.txt',
  options: [
    { key: 'lineBreaks', label: 'Line breaks at block elements', kind: 'checkbox', default: false },
  ],
  transform: stripHtmlTags,
};

export default tool;
