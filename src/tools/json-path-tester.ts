import type { ToolModule, ToolOptions, TransformResult } from './types';

type Segment =
  | { kind: 'child'; key: string }
  | { kind: 'index'; index: number }
  | { kind: 'wildcard' }
  | { kind: 'recursive'; segment: Segment };

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const IDENT = /^[A-Za-z0-9_$][A-Za-z0-9_$-]*/;

function parseBracket(
  path: string,
  start: number,
): { segment: Segment; next: number } | { error: string } {
  // path[start] === '['
  let i = start + 1;
  const skipWs = (): void => {
    while (path[i] === ' ') i += 1;
  };
  skipWs();
  if (path[i] === '*') {
    i += 1;
    skipWs();
    if (path[i] !== ']') return { error: `Expected ] after * in path` };
    return { segment: { kind: 'wildcard' }, next: i + 1 };
  }
  if (path[i] === "'" || path[i] === '"') {
    const quote = path[i];
    const end = path.indexOf(quote, i + 1);
    if (end === -1) return { error: 'Unterminated quoted key in path' };
    const key = path.slice(i + 1, end);
    i = end + 1;
    skipWs();
    if (path[i] !== ']') return { error: 'Expected ] after quoted key in path' };
    return { segment: { kind: 'child', key }, next: i + 1 };
  }
  const num = /^-?\d+/.exec(path.slice(i));
  if (num) {
    i += num[0].length;
    skipWs();
    if (path[i] !== ']') return { error: 'Expected ] after index in path' };
    return { segment: { kind: 'index', index: Number(num[0]) }, next: i + 1 };
  }
  return { error: 'Invalid bracket segment in path' };
}

function parseSegment(
  path: string,
  start: number,
  recursive: boolean,
): { segment: Segment; next: number } | { error: string } {
  if (path[start] === '[') {
    const parsed = parseBracket(path, start);
    if ('error' in parsed) return parsed;
    return recursive
      ? { segment: { kind: 'recursive', segment: parsed.segment }, next: parsed.next }
      : parsed;
  }
  const match = IDENT.exec(path.slice(start));
  if (!match) return { error: `Expected a name at position ${start} in path` };
  const seg: Segment = { kind: 'child', key: match[0] };
  return {
    segment: recursive ? { kind: 'recursive', segment: seg } : seg,
    next: start + match[0].length,
  };
}

function parsePath(path: string): Segment[] | { error: string } {
  const segments: Segment[] = [];
  let i = 0;
  if (path[0] !== '$') return { error: 'Path must start with $' };
  i = 1;
  while (i < path.length) {
    if (path.startsWith('..', i)) {
      const parsed = parseSegment(path, i + 2, true);
      if ('error' in parsed) return parsed;
      segments.push(parsed.segment);
      i = parsed.next;
    } else if (path[i] === '.') {
      const parsed = parseSegment(path, i + 1, false);
      if ('error' in parsed) return parsed;
      segments.push(parsed.segment);
      i = parsed.next;
    } else if (path[i] === '[') {
      const parsed = parseBracket(path, i);
      if ('error' in parsed) return parsed;
      segments.push(parsed.segment);
      i = parsed.next;
    } else {
      return { error: `Unexpected character at position ${i} in path` };
    }
  }
  return segments;
}

function applySegment(value: unknown, segment: Segment, out: unknown[]): void {
  switch (segment.kind) {
    case 'child': {
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        if (Object.prototype.hasOwnProperty.call(value, segment.key)) {
          out.push((value as Record<string, unknown>)[segment.key]);
        }
      }
      return;
    }
    case 'index': {
      if (Array.isArray(value)) {
        const idx = segment.index < 0 ? value.length + segment.index : segment.index;
        if (idx >= 0 && idx < value.length) out.push(value[idx]);
      }
      return;
    }
    case 'wildcard': {
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i += 1) out.push(value[i]);
      } else if (value !== null && typeof value === 'object') {
        const vals = Object.values(value as Record<string, unknown>);
        for (let i = 0; i < vals.length; i += 1) out.push(vals[i]);
      }
      return;
    }
    case 'recursive': {
      // Apply the inner segment here too, then descend.
      applySegment(value, segment.segment, out);
      const children = Array.isArray(value)
        ? value
        : value !== null && typeof value === 'object'
          ? Object.values(value as Record<string, unknown>)
          : [];
      for (const child of children) applySegment(child, segment, out);
      return;
    }
  }
}

export function evaluateJsonPath(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  let doc: unknown;
  try {
    doc = JSON.parse(input);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid JSON');
  }
  const path = String(options.path ?? '$').trim();
  if (path === '') return fail('Path is empty');
  const parsed = parsePath(path);
  if (!Array.isArray(parsed)) return fail(parsed.error);

  let current: unknown[] = [doc];
  for (const segment of parsed) {
    const next: unknown[] = [];
    for (const value of current) applySegment(value, segment, next);
    current = next;
  }
  const output =
    current.length === 0
      ? '[]'
      : current.length === 1
        ? JSON.stringify(current[0], null, 2)
        : JSON.stringify(current, null, 2);
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'json-path-tester',
  name: 'JSON Path Tester',
  category: 'Test & compare',
  description: 'Query JSON with a JSONPath subset: $.a.b[0], [*], and ..name.',
  keywords: ['json', 'path', 'query', 'jsonpath', 'jq'],
  sample: '{"name":"jelly","tags":["json","yaml"]}',
  outputExtension: '.json',
  options: [{ key: 'path', label: 'Path', kind: 'text', default: '$.tags[1]' }],
  transform: evaluateJsonPath,
};

export default tool;
