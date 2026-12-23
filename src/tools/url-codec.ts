import type { ToolModule, ToolOptions, TransformResult } from './types';

function decodePart(value: string): string {
  return decodeURIComponent(value.replace(/\+/g, ' '));
}

export function parseQuery(input: string): TransformResult {
  const raw = input.trim().replace(/^\?/, '');
  if (raw === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  try {
    const entries = raw.split('&').map((pair) => {
      const separator = pair.indexOf('=');
      const key = separator === -1 ? pair : pair.slice(0, separator);
      const value = separator === -1 ? '' : pair.slice(separator + 1);
      return { key: decodePart(key), value: decodePart(value) };
    });
    return { status: 'ok', output: JSON.stringify(entries, null, 2) };
  } catch {
    return {
      status: 'error',
      error: { message: 'Malformed percent-encoding in query string' },
    };
  }
}

export function convertUrl(input: string, options: ToolOptions): TransformResult {
  const direction = String(options.direction ?? 'encode');
  const component = options.component !== false;
  if (direction === 'query') return parseQuery(input);
  if (direction === 'decode') {
    try {
      return {
        status: 'ok',
        output: component ? decodeURIComponent(input) : decodeURI(input),
      };
    } catch {
      return {
        status: 'error',
        error: { message: 'Malformed percent-encoding' },
      };
    }
  }
  return encodeComponent(input, component);
}

function encodeComponent(input: string, component: boolean): TransformResult {
  try {
    return {
      status: 'ok',
      output: component ? encodeURIComponent(input) : encodeURI(input),
    };
  } catch {
    return {
      status: 'error',
      error: {
        message:
          'Input contains an unpaired surrogate and cannot be URL-encoded',
      },
    };
  }
}

const tool: ToolModule = {
  id: 'url-codec',
  name: 'URL Encoder/Decoder',
  category: 'Encode & inspect',
  description: 'Percent-encode or decode URLs and parse query strings.',
  keywords: ['url', 'uri', 'percent', 'encode', 'decode', 'query'],
  sample: 'https://example.com/a b?x=1&y=two words',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'encode', label: 'Encode' },
        { value: 'decode', label: 'Decode' },
        { value: 'query', label: 'Parse query string' },
      ],
      default: 'encode',
    },
    {
      key: 'component',
      label: 'Component encoding (encodeURIComponent)',
      kind: 'checkbox',
      default: true,
    },
  ],
  transform: convertUrl,
};

export default tool;
