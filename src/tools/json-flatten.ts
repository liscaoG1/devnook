import type { ToolModule, ToolOptions, TransformResult } from './types';

const MAX_ARRAY_INDEX = 100_000;

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function setOwnProp(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

type PathSegment = string | number;

function flattenValue(
  value: unknown,
  prefix: string,
  out: Record<string, unknown>,
): void {
  if (Array.isArray(value) && value.length > 0) {
    value.forEach((item, i) => flattenValue(item, `${prefix}[${i}]`, out));
    return;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value as Record<string, unknown>).length > 0
  ) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      flattenValue(child, prefix === '' ? key : `${prefix}.${key}`, out);
    }
    return;
  }
  setOwnProp(out, prefix, value);
}

function parsePath(path: string): PathSegment[] | null {
  const segments: PathSegment[] = [];
  let i = 0;
  if (path.startsWith('[')) {
    // root array index handled in loop below
  } else {
    const first = /^[^.[\]]+/.exec(path);
    if (!first) return null;
    segments.push(first[0]);
    i = first[0].length;
  }
  while (i < path.length) {
    if (path[i] === '.') {
      const match = /^[^.[\]]+/.exec(path.slice(i + 1));
      if (!match) return null;
      segments.push(match[0]);
      i += 1 + match[0].length;
    } else if (path[i] === '[') {
      const match = /^\[(\d+)\]/.exec(path.slice(i));
      if (!match) return null;
      const index = Number(match[1]);
      if (!Number.isSafeInteger(index) || index > MAX_ARRAY_INDEX) return null;
      segments.push(index);
      i += match[0].length;
    } else {
      return null;
    }
  }
  return segments;
}

function setPath(
  root: Record<string, unknown> | unknown[],
  segments: PathSegment[],
  value: unknown,
  fullPath: string,
): string | null {
  let node: Record<string, unknown> | unknown[] = root;
  for (let s = 0; s < segments.length; s += 1) {
    const seg = segments[s];
    const last = s === segments.length - 1;
    const next = segments[s + 1];
    const wantArray = typeof next === 'number';

    if (Array.isArray(node)) {
      if (typeof seg !== 'number') return `Path conflict at "${fullPath}"`;
      if (!Number.isSafeInteger(seg) || seg < 0 || seg > MAX_ARRAY_INDEX) {
        return `Array index out of bounds at "${fullPath}"`;
      }
      while (node.length <= seg) node.push(null);
      if (last) {
        if (node[seg] !== null && node[seg] !== undefined) {
          return `Path conflict at "${fullPath}"`;
        }
        node[seg] = value;
      } else {
        const existing = node[seg];
        if (existing === null || existing === undefined) {
          node[seg] = wantArray ? [] : (Object.create(null) as Record<string, unknown>);
        } else if (Array.isArray(existing) !== wantArray) {
          return `Path conflict at "${fullPath}"`;
        } else if (typeof existing !== 'object') {
          return `Path conflict at "${fullPath}"`;
        }
        node = node[seg] as Record<string, unknown> | unknown[];
      }
    } else {
      if (typeof seg !== 'string') return `Path conflict at "${fullPath}"`;
      if (last) {
        if (Object.hasOwn(node, seg)) {
          return `Path conflict at "${fullPath}"`;
        }
        setOwnProp(node, seg, value);
      } else {
        const existing = Object.hasOwn(node, seg) ? node[seg] : undefined;
        if (existing === undefined) {
          const child = wantArray ? [] : (Object.create(null) as Record<string, unknown>);
          setOwnProp(node, seg, child);
          node = child;
        } else if (Array.isArray(existing) !== wantArray) {
          return `Path conflict at "${fullPath}"`;
        } else if (typeof existing !== 'object' || existing === null) {
          return `Path conflict at "${fullPath}"`;
        } else {
          node = existing as Record<string, unknown> | unknown[];
        }
      }
    }
  }
  return null;
}

export function flattenJson(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid JSON');
  }
  const direction = String(options.direction ?? 'flatten');

  if (direction === 'unflatten') {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return fail('Top-level value must be a flat object to unflatten');
    }
    const entries = Object.entries(data as Record<string, unknown>);
    const firstSeg = entries.length > 0 ? parsePath(entries[0][0]) : null;
    const root: Record<string, unknown> | unknown[] =
      firstSeg && typeof firstSeg[0] === 'number'
        ? []
        : (Object.create(null) as Record<string, unknown>);
    for (const [path, value] of entries) {
      const segments = parsePath(path);
      if (!segments || segments.length === 0) {
        return fail(`Invalid path "${path}"`);
      }
      const conflict = setPath(root, segments, value, path);
      if (conflict) return fail(conflict);
    }
    return { status: 'ok', output: JSON.stringify(root, null, 2) };
  }

  if (data === null || typeof data !== 'object') {
    return fail('Top-level value must be an object or array to flatten');
  }
  const flat = Object.create(null) as Record<string, unknown>;
  flattenValue(data, '', flat);
  return { status: 'ok', output: JSON.stringify(flat, null, 2) };
}

const tool: ToolModule = {
  id: 'json-flatten',
  name: 'JSON Flatten ⇄ Unflatten',
  category: 'Format & convert',
  description: 'Flatten nested JSON to dot-path keys or rebuild nested JSON.',
  keywords: ['json', 'flatten', 'unflatten', 'dot-path', 'nested'],
  sample: '{"a":{"b":[1,2]},"c":"x"}',
  outputExtension: '.json',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'flatten', label: 'Flatten' },
        { value: 'unflatten', label: 'Unflatten' },
      ],
      default: 'flatten',
    },
  ],
  transform: flattenJson,
};

export default tool;
