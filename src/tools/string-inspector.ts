import type { ToolModule, ToolOptions, TransformResult } from './types';

const MAX_CHARS = 500;

const WHITESPACE_GLYPHS: Record<string, string> = {
  ' ': '\u2423',
  '\t': '\u2409',
  '\n': '\u23ce',
  '\r': '\u240d',
  '\u00a0': '\u2422',
};

function visualizeChar(ch: string): string {
  if (WHITESPACE_GLYPHS[ch] !== undefined) return WHITESPACE_GLYPHS[ch];
  const code = ch.codePointAt(0) ?? 0;
  if (code < 0x20) return String.fromCodePoint(0x2400 + code);
  if (code === 0x7f) return '\u2421';
  return ch;
}

export function inspectString(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }

  if (options.visualize) {
    const output = [...input].map(visualizeChar).join('');
    return { status: 'ok', output };
  }

  const chars = [...input];
  const warnings: string[] = [];
  let truncated = chars;
  if (chars.length > MAX_CHARS) {
    truncated = chars.slice(0, MAX_CHARS);
    warnings.push(`Showing first ${MAX_CHARS} of ${chars.length} characters`);
  }
  const encoder = new TextEncoder();
  const lines = truncated.map((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    const utf8 = [...encoder.encode(ch)]
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ');
    const utf16Units: string[] = [];
    for (let i = 0; i < ch.length; i += 1) {
      utf16Units.push(ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'));
    }
    const label = JSON.stringify(ch);
    return `${label} U+${code.toString(16).toUpperCase().padStart(4, '0')} UTF-8 ${utf8} UTF-16 ${utf16Units.join(' ')}`;
  });
  return {
    status: 'ok',
    output: lines.join('\n'),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'string-inspector',
  name: 'String Inspector',
  category: 'Text',
  description: 'Inspect code points and UTF-8/UTF-16 bytes per character, or visualize whitespace.',
  keywords: ['unicode', 'inspector', 'code point', 'utf-8', 'whitespace'],
  sample: 'Aé😀',
  outputExtension: '.txt',
  options: [
    { key: 'visualize', label: 'Visualize whitespace only', kind: 'checkbox', default: false },
  ],
  transform: inspectString,
};

export default tool;
