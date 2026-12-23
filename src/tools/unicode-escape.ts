import type { ToolModule, ToolOptions, TransformResult } from './types';

const SIMPLE_ESCAPES: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
  b: '\b',
  f: '\f',
  v: '\v',
  '0': '\0',
  '\\': '\\',
  "'": "'",
  '"': '"',
};

const REVERSE_ESCAPES: Record<string, string> = {
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
  '\b': '\\b',
  '\f': '\\f',
  '\v': '\\v',
  '\0': '\\0',
  '\\': '\\\\',
};

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function convertUnicodeEscape(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const mode = String(options.mode ?? 'decode');
  const asciiOnly = Boolean(options.asciiOnly);

  if (mode === 'decode') {
    let out = '';
    let i = 0;
    while (i < input.length) {
      const ch = input[i];
      if (ch !== '\\') {
        out += ch;
        i += 1;
        continue;
      }
      const next = input[i + 1];
      if (next === undefined) return fail('Trailing backslash with nothing after it');
      if (next === 'u') {
        const hex = input.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          return fail(`Malformed \\u escape at position ${i}: expected 4 hex digits`);
        }
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
      } else if (next === 'x') {
        const hex = input.slice(i + 2, i + 4);
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
          return fail(`Malformed \\x escape at position ${i}: expected 2 hex digits`);
        }
        out += String.fromCharCode(parseInt(hex, 16));
        i += 4;
      } else if (Object.prototype.hasOwnProperty.call(SIMPLE_ESCAPES, next)) {
        out += SIMPLE_ESCAPES[next];
        i += 2;
      } else {
        return fail(`Unknown escape \\${next} at position ${i}`);
      }
    }
    return { status: 'ok', output: out };
  }

  // encode
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (Object.prototype.hasOwnProperty.call(REVERSE_ESCAPES, ch)) {
      out += REVERSE_ESCAPES[ch];
    } else if (asciiOnly && (ch === '"' || ch === "'")) {
      out += `\\${ch}`;
    } else if (code < 0x20 || code === 0x7f) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else if (code > 0x7e) {
      if (code > 0xffff) {
        const pair = ch.split('');
        out += pair
          .map((half) => `\\u${half.charCodeAt(0).toString(16).padStart(4, '0')}`)
          .join('');
      } else {
        out += `\\u${code.toString(16).padStart(4, '0')}`;
      }
    } else {
      out += ch;
    }
  }
  return { status: 'ok', output: out };
}

const tool: ToolModule = {
  id: 'unicode-escape',
  name: 'Unicode Escape ⇄ Text',
  category: 'Encode & inspect',
  description: 'Encode text as \\uXXXX escapes or decode escapes back to text.',
  keywords: ['unicode', 'escape', 'unescape', '\\u', 'encode', 'decode'],
  sample: String.raw`Hello\nWorld \u2603`,
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'decode', label: 'Decode escapes' },
        { value: 'encode', label: 'Encode text' },
      ],
      default: 'decode',
    },
    {
      key: 'asciiOnly',
      label: 'ASCII-only (also escape quotes)',
      kind: 'checkbox',
      default: false,
    },
  ],
  transform: convertUnicodeEscape,
};

export default tool;
