import type { ToolModule, ToolOptions, TransformResult } from './types';

function hasUnpairedSurrogate(input: string): boolean {
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = input.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        index += 1;
      } else {
        return true;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

const BASE64_CHUNK_SIZE = 0x8000;

function encodeBase64(input: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(input);
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + BASE64_CHUNK_SIZE);
    chunks.push(String.fromCharCode(...chunk));
  }
  const standard = btoa(chunks.join(''));
  if (!urlSafe) return standard;
  return standard.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64(input: string): string {
  const cleaned = input.replace(/\s+/g, '');
  let normalized = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  normalized = normalized.replace(/=+$/, '');
  if (normalized === '') return '';
  if (!/^[A-Za-z0-9+/]*$/.test(normalized)) {
    throw new Error('Invalid Base64: unexpected characters');
  }
  const remainder = normalized.length % 4;
  if (remainder === 1) {
    throw new Error('Invalid Base64 length');
  }
  normalized += '='.repeat((4 - remainder) % 4);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return decoder.decode(bytes);
}

export function convertBase64(
  input: string,
  options: ToolOptions,
): TransformResult {
  const direction = String(options.direction ?? 'encode');
  const urlSafe = options.urlSafe === true;
  if (direction === 'decode') {
    try {
      return { status: 'ok', output: decodeBase64(input) };
    } catch (error) {
      return {
        status: 'error',
        error: {
          message:
            error instanceof Error
              ? `Could not decode Base64: ${error.message}`
              : 'Could not decode Base64',
        },
      };
    }
  }
  return encodeChecked(input, urlSafe);
}

// TextEncoder silently replaces unpaired surrogates with U+FFFD. Reject them
// so malformed Unicode never round-trips as mojibake.
function encodeChecked(input: string, urlSafe: boolean): TransformResult {
  if (hasUnpairedSurrogate(input)) {
    return {
      status: 'error',
      error: {
        message:
          'Input contains an unpaired surrogate and cannot be encoded as UTF-8',
      },
    };
  }
  return { status: 'ok', output: encodeBase64(input, urlSafe) };
}

const tool: ToolModule = {
  id: 'base64',
  name: 'Base64 Encoder/Decoder',
  category: 'Encode & inspect',
  description:
    'Encode text to Base64 or decode Base64 back to text, Unicode-safe.',
  keywords: ['base64', 'b64', 'encode', 'decode'],
  sample: 'hello',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'encode', label: 'Text → Base64' },
        { value: 'decode', label: 'Base64 → Text' },
      ],
      default: 'encode',
    },
    {
      key: 'urlSafe',
      label: 'URL-safe alphabet',
      kind: 'checkbox',
      default: false,
    },
  ],
  transform: convertBase64,
};

export default tool;
