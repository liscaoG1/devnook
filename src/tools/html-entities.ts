import type { ToolModule, ToolOptions, TransformResult } from './types';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  sect: '§',
  para: '¶',
  middot: '·',
  times: '×',
  divide: '÷',
  deg: '°',
  plusmn: '±',
  micro: 'µ',
};

function encodeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtml(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g,
    (match, body: string) => {
      if (body.startsWith('#x') || body.startsWith('#X')) {
        const code = Number.parseInt(body.slice(2), 16);
        return safeFromCodePoint(code, match);
      }
      if (body.startsWith('#')) {
        const code = Number.parseInt(body.slice(1), 10);
        return safeFromCodePoint(code, match);
      }
      return NAMED_ENTITIES[body] ?? match;
    },
  );
}

function safeFromCodePoint(code: number, fallback: string): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return fallback;
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}

export function convertHtml(input: string, options: ToolOptions): TransformResult {
  const direction = String(options.direction ?? 'encode');
  return {
    status: 'ok',
    output: direction === 'decode' ? decodeHtml(input) : encodeHtml(input),
  };
}

const tool: ToolModule = {
  id: 'html-entities',
  name: 'HTML Entity Encoder/Decoder',
  category: 'Encode & inspect',
  description:
    'Encode characters as HTML entities or decode entities back to text.',
  keywords: ['html', 'entity', 'entities', 'encode', 'decode'],
  sample: '<a href="x">&copy;</a>',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'encode', label: 'Encode' },
        { value: 'decode', label: 'Decode' },
      ],
      default: 'encode',
    },
  ],
  transform: convertHtml,
};

export default tool;
