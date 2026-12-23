import type { ToolModule, ToolOptions, TransformResult } from './types';
import { renderRequest, type HttpRequestSpec } from './http-code-generator';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Minimal shell-ish tokenizer: quotes and backslash escapes preserved. */
function tokenizeShell(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let hasCurrent = false;
  for (const ch of input) {
    if (escaped) {
      current += ch;
      escaped = false;
      hasCurrent = true;
      continue;
    }
    if (ch === '\\' && !inSingle) {
      escaped = true;
      hasCurrent = true;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      hasCurrent = true;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      hasCurrent = true;
      continue;
    }
    if (!inSingle && !inDouble && /\s/.test(ch)) {
      if (hasCurrent) tokens.push(current);
      current = '';
      hasCurrent = false;
      continue;
    }
    current += ch;
    hasCurrent = true;
  }
  if (hasCurrent) tokens.push(current);
  return tokens;
}

export function convertCurl(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const joined = input.replace(/\\\r?\n/g, ' ');
  const tokens = tokenizeShell(joined);
  if (tokens[0] !== 'curl') {
    return fail('Input must be a curl command starting with `curl`');
  }

  const warnings: string[] = [];
  const req: HttpRequestSpec = { method: 'GET', url: '', headers: [] };
  const bodyParts: string[] = [];

  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const takeValue = (flag: string): string | null => {
      if (next === undefined) {
        warnings.push(`${flag} has no value`);
        return null;
      }
      i += 1;
      return next;
    };
    if (token === '-X' || token === '--request') {
      const v = takeValue(token);
      if (v) req.method = v.toUpperCase();
    } else if (token === '-H' || token === '--header') {
      const v = takeValue(token);
      if (v) {
        const colon = v.indexOf(':');
        if (colon !== -1) {
          req.headers.push([v.slice(0, colon).trim(), v.slice(colon + 1).trim()]);
        } else {
          warnings.push(`Header without value skipped: ${v}`);
        }
      }
    } else if (
      token === '-d' || token === '--data' || token === '--data-raw' ||
      token === '--data-binary' || token === '--data-urlencode'
    ) {
      const v = takeValue(token);
      if (v !== null) bodyParts.push(v);
      if (req.method === 'GET') req.method = 'POST';
    } else if (token === '-F' || token === '--form') {
      const v = takeValue(token);
      if (v !== null) {
        bodyParts.push(v);
        if (req.method === 'GET') req.method = 'POST';
      }
    } else if (token === '--url') {
      const v = takeValue(token);
      if (v) req.url = v;
    } else if (token.startsWith('-')) {
      const eq = token.indexOf('=');
      if (eq !== -1 && /^--[\w-]+$/.test(token.slice(0, eq))) {
        const flagName = token.slice(0, eq);
        const value = token.slice(eq + 1);
        if (flagName === '--request') req.method = value.toUpperCase();
        else if (flagName === '--url') req.url = value;
        else if (flagName === '--header') {
          const colon = value.indexOf(':');
          if (colon !== -1) {
            req.headers.push([value.slice(0, colon).trim(), value.slice(colon + 1).trim()]);
          }
        } else if (flagName.startsWith('--data')) {
          bodyParts.push(value);
          if (req.method === 'GET') req.method = 'POST';
        } else {
          warnings.push(`Unsupported flag ignored: ${flagName}`);
        }
      } else {
        warnings.push(`Unsupported flag ignored: ${token}`);
      }
    } else if (req.url === '') {
      req.url = token;
    } else {
      warnings.push(`Unexpected extra argument ignored: ${token}`);
    }
  }

  if (req.url === '') return fail('No URL found in curl command');
  try {
    new URL(req.url);
  } catch {
    warnings.push('URL could not be fully parsed but was kept as-is');
  }
  if (bodyParts.length > 0) req.body = bodyParts.join('&');

  return {
    status: 'ok',
    output: renderRequest(req, String(options.format ?? 'fetch')),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'curl-converter',
  name: 'cURL Converter',
  category: 'Generate',
  description: 'Turn a cURL command into fetch, Axios, Python, Go, or PHP code.',
  keywords: ['curl', 'convert', 'fetch', 'axios', 'python', 'go', 'php'],
  sample: "curl -X POST 'https://api.example.com/items' -H 'Content-Type: application/json' --data-raw '{\"name\":\"Ada\"}'",
  outputExtension: '.txt',
  options: [
    {
      key: 'format',
      label: 'Target format',
      kind: 'select',
      choices: [
        { value: 'fetch', label: 'fetch()' },
        { value: 'axios', label: 'Axios' },
        { value: 'curl', label: 'curl' },
        { value: 'python', label: 'Python (requests)' },
        { value: 'go', label: 'Go (net/http)' },
        { value: 'php', label: 'PHP (curl)' },
      ],
      default: 'fetch',
    },
  ],
  transform: convertCurl,
};

export default tool;
