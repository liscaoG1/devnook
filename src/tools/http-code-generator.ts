import type { ToolModule, ToolOptions, TransformResult } from './types';

export interface HttpRequestSpec {
  method: string;
  url: string;
  headers: Array<[string, string]>;
  body?: string;
}

const sq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function renderCurl(req: HttpRequestSpec): string {
  const parts = ['curl'];
  if (req.method !== 'GET') parts.push('-X', req.method);
  parts.push(sq(req.url));
  for (const [k, v] of req.headers) parts.push('-H', sq(`${k}: ${v}`));
  if (req.body !== undefined && req.body !== '') {
    parts.push('--data-raw', sq(req.body));
  }
  return parts.join(' ');
}

export function renderFetch(req: HttpRequestSpec): string {
  const lines: string[] = [`fetch(${JSON.stringify(req.url)}, {`];
  lines.push(`  method: ${JSON.stringify(req.method.toUpperCase())},`);
  if (req.headers.length > 0) {
    lines.push('  headers: {');
    for (const [k, v] of req.headers) {
      lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    lines.push('  },');
  }
  if (req.body !== undefined && req.body !== '') {
    lines.push(`  body: ${JSON.stringify(req.body)},`);
  }
  lines.push('});');
  return lines.join('\n');
}

export function renderAxios(req: HttpRequestSpec): string {
  const lines: string[] = [
    'axios({',
    `  method: ${JSON.stringify(req.method.toLowerCase())},`,
    `  url: ${JSON.stringify(req.url)},`,
  ];
  if (req.headers.length > 0) {
    lines.push('  headers: {');
    for (const [k, v] of req.headers) {
      lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    lines.push('  },');
  }
  if (req.body !== undefined && req.body !== '') {
    const parsed = tryParseJson(req.body);
    lines.push(
      `  data: ${parsed !== undefined ? JSON.stringify(parsed, null, 2).replace(/\n/g, '\n  ') : JSON.stringify(req.body)},`,
    );
  }
  lines.push('});');
  return lines.join('\n');
}

export function renderHttpie(req: HttpRequestSpec): string {
  const parts = ['http'];
  if (req.body !== undefined && req.body !== '') parts.push('--raw', sq(req.body));
  parts.push(req.method.toUpperCase());
  parts.push(req.url);
  for (const [k, v] of req.headers) parts.push(`${k}:${v}`);
  return parts.join(' ');
}

export function renderPython(req: HttpRequestSpec): string {
  const lines: string[] = [
    'import requests',
    '',
    `response = requests.request(`,
    `    ${JSON.stringify(req.method.toUpperCase())},`,
    `    ${JSON.stringify(req.url)},`,
  ];
  if (req.headers.length > 0) {
    lines.push('    headers={');
    for (const [k, v] of req.headers) {
      lines.push(`        ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    lines.push('    },');
  }
  if (req.body !== undefined && req.body !== '') {
    const parsed = tryParseJson(req.body);
    lines.push(
      parsed !== undefined
        ? `    json=${JSON.stringify(parsed)},`
        : `    data=${JSON.stringify(req.body)},`,
    );
  }
  lines.push(')');
  return lines.join('\n');
}

export function renderGo(req: HttpRequestSpec): string {
  const lines: string[] = [
    'package main',
    '',
    'import (',
    '  "bytes"',
    '  "net/http"',
    ')',
    '',
    'func main() {',
    `  req, _ := http.NewRequest(${JSON.stringify(req.method.toUpperCase())}, ${JSON.stringify(req.url)}, bytes.NewBufferString(${JSON.stringify(req.body ?? '')}))`,
  ];
  for (const [k, v] of req.headers) {
    lines.push(`  req.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`);
  }
  lines.push('  http.DefaultClient.Do(req)');
  lines.push('}');
  return lines.join('\n');
}

export function renderPhp(req: HttpRequestSpec): string {
  const lines: string[] = [
    '<?php',
    '$ch = curl_init();',
    `curl_setopt($ch, CURLOPT_URL, ${JSON.stringify(req.url)});`,
    `curl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${JSON.stringify(req.method.toUpperCase())});`,
  ];
  if (req.headers.length > 0) {
    lines.push('curl_setopt($ch, CURLOPT_HTTPHEADER, [');
    for (const [k, v] of req.headers) {
      lines.push(`  ${JSON.stringify(`${k}: ${v}`)},`);
    }
    lines.push(']);');
  }
  if (req.body !== undefined && req.body !== '') {
    lines.push(`curl_setopt($ch, CURLOPT_POSTFIELDS, ${JSON.stringify(req.body)});`);
  }
  lines.push('curl_exec($ch);');
  lines.push('?>');
  return lines.join('\n');
}

const RENDERERS: Record<string, (req: HttpRequestSpec) => string> = {
  curl: renderCurl,
  fetch: renderFetch,
  axios: renderAxios,
  httpie: renderHttpie,
  python: renderPython,
  go: renderGo,
  php: renderPhp,
};

export function renderRequest(req: HttpRequestSpec, format: string): string {
  const renderer = RENDERERS[format] ?? renderFetch;
  return renderer(req);
}

export function generateHttpCode(
  input: string,
  options: ToolOptions,
): TransformResult {
  const urlText = input.trim();
  if (urlText === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  try {
    new URL(urlText);
  } catch {
    return { status: 'error', error: { message: 'Input is not a valid URL' } };
  }
  const headers: Array<[string, string]> = [];
  for (const line of String(options.headers ?? '').split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    const colon = trimmed.indexOf(':');
    if (colon === -1) continue;
    headers.push([trimmed.slice(0, colon).trim(), trimmed.slice(colon + 1).trim()]);
  }
  const body = String(options.body ?? '');
  const req: HttpRequestSpec = {
    method: String(options.method ?? 'GET'),
    url: urlText,
    headers,
    body: body === '' ? undefined : body,
  };
  return {
    status: 'ok',
    output: renderRequest(req, String(options.format ?? 'fetch')),
  };
}

const tool: ToolModule = {
  id: 'http-code-generator',
  name: 'HTTP Request Code Generator',
  category: 'Generate',
  description: 'Generate curl, fetch, Axios, or HTTPie code from a request.',
  keywords: ['http', 'curl', 'fetch', 'axios', 'httpie', 'code generator'],
  sample: 'https://api.example.com/items',
  outputExtension: '.txt',
  options: [
    {
      key: 'format',
      label: 'Format',
      kind: 'select',
      choices: [
        { value: 'curl', label: 'curl' },
        { value: 'fetch', label: 'fetch()' },
        { value: 'axios', label: 'Axios' },
        { value: 'httpie', label: 'HTTPie' },
      ],
      default: 'fetch',
    },
    {
      key: 'method',
      label: 'Method',
      kind: 'select',
      choices: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((m) => ({ value: m, label: m })),
      default: 'POST',
    },
    { key: 'headers', label: 'Headers (Name: value per line)', kind: 'text', default: 'Content-Type: application/json' },
    { key: 'body', label: 'Body', kind: 'text', default: '{"name":"Ada"}' },
  ],
  transform: generateHttpCode,
};

export default tool;
