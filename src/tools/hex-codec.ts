import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function convertHex(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const mode = String(options.mode ?? 'encode');

  if (mode === 'encode') {
    const bytes = new TextEncoder().encode(input);
    const parts = [...bytes].map((b) => b.toString(16).padStart(2, '0'));
    const cased = parts.map((p) => (options.uppercase ? p.toUpperCase() : p));
    const output = options.spaced === false ? cased.join('') : cased.join(' ');
    return { status: 'ok', output };
  }

  const cleaned = input.replace(/[\s:,-]/g, '');
  if (cleaned === '') return fail('Input is empty');
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) {
    return fail('Input contains non-hex characters');
  }
  if (cleaned.length % 2 !== 0) {
    return fail('Hex input has an odd number of digits');
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16);
  }
  try {
    const output = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { status: 'ok', output };
  } catch {
    return fail('Hex bytes are not valid UTF-8 text');
  }
}

const tool: ToolModule = {
  id: 'hex-codec',
  name: 'Hex ⇄ Text',
  category: 'Encode & inspect',
  description: 'Encode text as hex bytes or decode hex back to UTF-8 text.',
  keywords: ['hex', 'bytes', 'encode', 'decode', 'utf8'],
  sample: 'Hello, hex!',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'encode', label: 'Text → Hex' },
        { value: 'decode', label: 'Hex → Text' },
      ],
      default: 'encode',
    },
    { key: 'spaced', label: 'Space-separated bytes', kind: 'checkbox', default: true },
    { key: 'uppercase', label: 'Uppercase', kind: 'checkbox', default: false },
  ],
  transform: convertHex,
};

export default tool;
