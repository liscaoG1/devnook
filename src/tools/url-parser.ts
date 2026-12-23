import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function parseUrl(
  input: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _options: ToolOptions,
): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');

  let candidate = text;
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return fail('Input is not a valid URL');
  }

  const lines: string[] = [
    `Protocol: ${url.protocol}`,
    `Host: ${url.hostname}`,
  ];
  if (url.port !== '') lines.push(`Port: ${url.port}`);
  lines.push(`Path: ${url.pathname}`);

  const pairs = [...url.searchParams.entries()];
  if (pairs.length > 0) {
    lines.push('Query:');
    for (const [key, value] of pairs) {
      lines.push(`  ${key} = ${value}`);
    }
  }
  lines.push(`Fragment: ${url.hash.replace(/^#/, '')}`);

  return { status: 'ok', output: lines.map((l) => l.trimEnd()).join('\n') };
}

const tool: ToolModule = {
  id: 'url-parser',
  name: 'URL Parser',
  category: 'Encode & inspect',
  description:
    'Break a URL into protocol, host, port, path, decoded query pairs and fragment.',
  keywords: ['url', 'parse', 'protocol', 'host', 'query', 'fragment'],
  sample: 'https://example.com:8080/search?q=hello%20world&page=2#results',
  outputExtension: '.txt',
  options: [],
  transform: parseUrl,
};

export default tool;
