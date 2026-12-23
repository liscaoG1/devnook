import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function keyLabel(key: string): string {
  return IDENT.test(key) ? key : JSON.stringify(key);
}

interface ObjectShape {
  fields: Array<{ name: string; type: string; optional: boolean }>;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function typeOfValue(value: unknown, depth: number): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'unknown[]';
    const elementTypes = new Map<string, true>();
    for (const item of value) elementTypes.set(typeOfValue(item, depth + 1), true);
    const members = [...elementTypes.keys()];
    if (members.length === 1) return `${members[0]}[]`;
    return `(${members.join(' | ')})[]`;
  }
  if (isPlainObject(value)) {
    const shape = objectShape([value], depth + 1);
    return objectLiteral(shape, depth + 1);
  }
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      return 'unknown';
  }
}

function objectShape(values: unknown[], depth: number): ObjectShape {
  const order: string[] = [];
  const counts = new Map<string, number>();
  const typeSets = new Map<string, Set<string>>();
  for (const value of values) {
    if (!isPlainObject(value)) continue;
    for (const [key, child] of Object.entries(value)) {
      if (!counts.has(key)) {
        counts.set(key, 0);
        typeSets.set(key, new Set());
        order.push(key);
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
      typeSets.get(key)?.add(typeOfValue(child, depth));
    }
  }
  return {
    fields: order.map((name) => ({
      name,
      type: [...typeSets.get(name)!].join(' | '),
      optional: (counts.get(name) ?? 0) < values.length,
    })),
  };
}

function objectLiteral(shape: ObjectShape, depth: number): string {
  const pad = '  '.repeat(depth);
  const innerPad = '  '.repeat(depth + 1);
  if (shape.fields.length === 0) return '{}';
  const lines = shape.fields.map(
    (f) => `${innerPad}${keyLabel(f.name)}${f.optional ? '?' : ''}: ${f.type};`,
  );
  return `{\n${lines.join('\n')}\n${pad}}`;
}

export function jsonToTypescript(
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
  const rootNameRaw = String(options.rootName ?? 'Root').trim();
  const rootName = IDENT.test(rootNameRaw) ? rootNameRaw : 'Root';

  if (Array.isArray(data)) {
    // Root array of objects: merged shape with optional keys.
    const allObjects = data.length > 0 && data.every((v) => isPlainObject(v));
    if (allObjects) {
      const shape = objectShape(data, 0);
      return {
        status: 'ok',
        output: `type ${rootName} = ${objectLiteral(shape, 0)}[];`,
      };
    }
    return { status: 'ok', output: `type ${rootName} = ${typeOfValue(data, 0)};` };
  }
  if (isPlainObject(data)) {
    const shape = objectShape([data], 0);
    const body = shape.fields
      .map((f) => `  ${keyLabel(f.name)}${f.optional ? '?' : ''}: ${f.type};`)
      .join('\n');
    return { status: 'ok', output: `interface ${rootName} {\n${body}\n}` };
  }
  return {
    status: 'ok',
    output: `type ${rootName} = ${typeOfValue(data, 0)};`,
  };
}

const tool: ToolModule = {
  id: 'json-to-typescript',
  name: 'JSON → TypeScript',
  category: 'Format & convert',
  description: 'Generate TypeScript interfaces from a JSON sample.',
  keywords: ['json', 'typescript', 'types', 'interface', 'generate'],
  sample: '{"name":"jelly","tags":["json"]}',
  outputExtension: '.ts',
  options: [
    { key: 'rootName', label: 'Root type name', kind: 'text', default: 'Root' },
  ],
  transform: jsonToTypescript,
};

export default tool;
