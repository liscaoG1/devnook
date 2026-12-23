import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function decodePart(part: string): string {
  try {
    return decodeURIComponent(part.replace(/\+/g, ' '));
  } catch {
    return part;
  }
}

function parseQueryString(input: string): Array<[string, string]> {
  let qs = input.trim();
  const question = qs.indexOf('?');
  if (question !== -1 && (qs.includes('://') || qs.startsWith('?'))) {
    qs = qs.slice(question + 1);
  }
  const hash = qs.indexOf('#');
  if (hash !== -1) qs = qs.slice(0, hash);
  if (qs === '') return [];
  return qs.split('&').map((pair) => {
    const eq = pair.indexOf('=');
    if (eq === -1) return [decodePart(pair), ''] as [string, string];
    return [
      decodePart(pair.slice(0, eq)),
      decodePart(pair.slice(eq + 1)),
    ] as [string, string];
  });
}

export function convertQueryString(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const direction = String(options.direction ?? 'parse');

  if (direction === 'build') {
    const pairs: Array<[string, string]> = [];
    const trimmed = input.trim();
    if (trimmed.startsWith('{')) {
      let data: unknown;
      try {
        data = JSON.parse(trimmed);
      } catch {
        return fail('Input looks like JSON but is not valid JSON');
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        return fail('JSON input must be an object');
      }
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (Array.isArray(value)) {
          for (const item of value) pairs.push([key, String(item)]);
        } else {
          pairs.push([key, String(value)]);
        }
      }
    } else {
      for (const line of input.split('\n')) {
        const trimmedLine = line.trim();
        if (trimmedLine === '') continue;
        const eq = trimmedLine.indexOf('=');
        if (eq === -1) {
          pairs.push([trimmedLine, '']);
        } else {
          pairs.push([
            trimmedLine.slice(0, eq).trim(),
            trimmedLine.slice(eq + 1).trim(),
          ]);
        }
      }
    }
    const output = pairs
      .map(
        ([k, v]) =>
          `${encodeURIComponent(k)}=${encodeURIComponent(v)}`,
      )
      .join('&');
    return { status: 'ok', output };
  }

  const pairs = parseQueryString(input);
  if (pairs.length === 0) return fail('No query parameters found in input');
  return {
    status: 'ok',
    output: pairs.map(([k, v]) => `${k} = ${v}`).join('\n'),
  };
}

const tool: ToolModule = {
  id: 'query-string',
  name: 'Query String ⇄ JSON',
  category: 'Format & convert',
  description: 'Parse URLs/query strings into pairs, or build query strings.',
  keywords: ['query', 'string', 'url', 'params', 'build', 'parse'],
  sample: 'https://ex.com/p?q=hello+world&page=2',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'parse', label: 'Parse to pairs' },
        { value: 'build', label: 'Build query string' },
      ],
      default: 'parse',
    },
  ],
  transform: convertQueryString,
};

export default tool;
