import type { ToolModule, ToolOptions, TransformResult } from './types';

const METACHARS = new Set([...'.*+?^${}()|[]\\']);

export function escapeRegex(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  if (options.unescape) {
    let out = '';
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (ch === '\\' && i + 1 < input.length && METACHARS.has(input[i + 1])) {
        out += input[i + 1];
        i += 1;
      } else {
        out += ch;
      }
    }
    return { status: 'ok', output: out };
  }
  let out = '';
  for (const ch of input) {
    out += METACHARS.has(ch) ? `\\${ch}` : ch;
  }
  return { status: 'ok', output: out };
}

const tool: ToolModule = {
  id: 'regex-escape',
  name: 'Regex Escape',
  category: 'Test & compare',
  description: 'Escape text so it matches literally in a regular expression.',
  keywords: ['regex', 'escape', 'metacharacters', 'literal'],
  sample: 'cost is $5.00 (net)',
  outputExtension: '.txt',
  options: [
    { key: 'unescape', label: 'Unescape instead', kind: 'checkbox', default: false },
  ],
  transform: escapeRegex,
};

export default tool;
