import type { ToolModule, ToolOptions, TransformResult } from './types';

type TargetLang = 'zod' | 'go' | 'rust' | 'pydantic';

type InferredType =
  | { kind: 'null' }
  | { kind: 'string' }
  | { kind: 'int' }
  | { kind: 'float' }
  | { kind: 'bool' }
  | { kind: 'any' }
  | { kind: 'array'; item: InferredType }
  | { kind: 'union'; variants: InferredType[] }
  | { kind: 'object'; name: string; fields: Map<string, { type: InferredType; optional: boolean }> };

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function toPascal(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Root';
  const joined = parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
  return /^[0-9]/.test(joined) ? `Item${joined}` : joined;
}

function toSnake(name: string): string {
  const s = name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  if (!s) return 'field';
  return /^[0-9]/.test(s) ? `f_${s}` : s;
}

function typeKey(t: InferredType): string {
  switch (t.kind) {
    case 'array':
      return `array<${typeKey(t.item)}>`;
    case 'union':
      return `union<${t.variants.map(typeKey).sort().join('|')}>`;
    case 'object':
      return `object:${t.name}`;
    default:
      return t.kind;
  }
}

function mergeTypes(a: InferredType, b: InferredType, hintName: string): InferredType {
  if (a.kind === 'object' && b.kind === 'object') {
    const merged = new Map<string, { type: InferredType; optional: boolean }>();
    for (const [k, v] of a.fields) {
      const other = b.fields.get(k);
      if (other) {
        merged.set(k, {
          type: mergeTypes(v.type, other.type, toPascal(k)),
          optional: v.optional || other.optional,
        });
      } else {
        merged.set(k, { type: v.type, optional: true });
      }
    }
    for (const [k, v] of b.fields) {
      if (!a.fields.has(k)) {
        merged.set(k, { type: v.type, optional: true });
      }
    }
    return { kind: 'object', name: a.name || hintName, fields: merged };
  }
  if (a.kind === 'array' && b.kind === 'array') {
    return { kind: 'array', item: mergeTypes(a.item, b.item, hintName) };
  }
  if (typeKey(a) === typeKey(b)) return a;
  if (a.kind === 'any' || b.kind === 'any') return { kind: 'any' };
  if ((a.kind === 'int' && b.kind === 'float') || (a.kind === 'float' && b.kind === 'int')) {
    return { kind: 'float' };
  }
  const flat: InferredType[] = [];
  for (const t of [a, b]) {
    if (t.kind === 'union') flat.push(...t.variants);
    else flat.push(t);
  }
  const deduped = new Map<string, InferredType>();
  for (const item of flat) {
    deduped.set(typeKey(item), item);
  }
  return { kind: 'union', variants: [...deduped.values()] };
}

function inferValue(value: unknown, nameHint: string): InferredType {
  if (value === null) return { kind: 'null' };
  if (typeof value === 'string') return { kind: 'string' };
  if (typeof value === 'boolean') return { kind: 'bool' };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { kind: 'int' } : { kind: 'float' };
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: 'array', item: { kind: 'any' } };
    let current = inferValue(value[0], `${nameHint}Item`);
    for (let i = 1; i < value.length; i += 1) {
      current = mergeTypes(current, inferValue(value[i], `${nameHint}Item`), `${nameHint}Item`);
    }
    return { kind: 'array', item: current };
  }
  if (typeof value === 'object') {
    const fields = new Map<string, { type: InferredType; optional: boolean }>();
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      fields.set(k, { type: inferValue(v, toPascal(k)), optional: false });
    }
    return { kind: 'object', name: toPascal(nameHint), fields };
  }
  return { kind: 'any' };
}

function collectObjects(t: InferredType, out: Extract<InferredType, { kind: 'object' }>[], seen: Set<string>): void {
  if (t.kind === 'array') {
    collectObjects(t.item, out, seen);
    return;
  }
  if (t.kind === 'union') {
    for (const v of t.variants) collectObjects(v, out, seen);
    return;
  }
  if (t.kind !== 'object') return;
  for (const field of t.fields.values()) {
    collectObjects(field.type, out, seen);
  }
  if (!seen.has(t.name)) {
    seen.add(t.name);
    out.push(t);
  }
}

function renderZod(t: InferredType): string {
  switch (t.kind) {
    case 'null':
      return 'z.null()';
    case 'string':
      return 'z.string()';
    case 'int':
      return 'z.number().int()';
    case 'float':
      return 'z.number()';
    case 'bool':
      return 'z.boolean()';
    case 'any':
      return 'z.unknown()';
    case 'array':
      return `z.array(${renderZod(t.item)})`;
    case 'union': {
      const nonNull = t.variants.filter((v) => v.kind !== 'null');
      const hasNull = nonNull.length < t.variants.length;
      if (nonNull.length === 1) {
        return hasNull ? `${renderZod(nonNull[0])}.nullable()` : renderZod(nonNull[0]);
      }
      const u = `z.union([${nonNull.map(renderZod).join(', ')}])`;
      return hasNull ? `${u}.nullable()` : u;
    }
    case 'object': {
      if (t.fields.size === 0) return 'z.record(z.string(), z.unknown())';
      const lines = [...t.fields.entries()].map(([k, f]) => {
        const key = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
        const base = renderZod(f.type);
        return `  ${key}: ${f.optional ? `${base}.optional()` : base},`;
      });
      return `z.object({\n${lines.join('\n')}\n})`;
    }
  }
}

function renderGoType(t: InferredType, optional = false): string {
  let base: string;
  switch (t.kind) {
    case 'null':
    case 'any':
      return 'any';
    case 'string':
      base = 'string';
      break;
    case 'int':
      base = 'int64';
      break;
    case 'float':
      base = 'float64';
      break;
    case 'bool':
      base = 'bool';
      break;
    case 'array':
      return `[]${renderGoType(t.item)}`;
    case 'union': {
      const nonNull = t.variants.filter((v) => v.kind !== 'null');
      if (nonNull.length === 1) return `*${renderGoType(nonNull[0])}`;
      return 'any';
    }
    case 'object':
      base = t.name;
      break;
  }
  return optional ? `*${base}` : base;
}

function renderRustType(t: InferredType, optional = false): string {
  let base: string;
  switch (t.kind) {
    case 'null':
    case 'any':
      return 'serde_json::Value';
    case 'string':
      base = 'String';
      break;
    case 'int':
      base = 'i64';
      break;
    case 'float':
      base = 'f64';
      break;
    case 'bool':
      base = 'bool';
      break;
    case 'array':
      base = `Vec<${renderRustType(t.item)}>`;
      break;
    case 'union': {
      const nonNull = t.variants.filter((v) => v.kind !== 'null');
      if (nonNull.length === 1) return `Option<${renderRustType(nonNull[0])}>`;
      return 'serde_json::Value';
    }
    case 'object':
      base = t.name;
      break;
  }
  return optional ? `Option<${base}>` : base;
}

function renderPyType(t: InferredType, optional = false): string {
  let base: string;
  switch (t.kind) {
    case 'null':
      return 'None';
    case 'any':
      return 'Any';
    case 'string':
      base = 'str';
      break;
    case 'int':
      base = 'int';
      break;
    case 'float':
      base = 'float';
      break;
    case 'bool':
      base = 'bool';
      break;
    case 'array':
      base = `list[${renderPyType(t.item)}]`;
      break;
    case 'union': {
      const parts = t.variants.map((v) => renderPyType(v));
      return parts.join(' | ');
    }
    case 'object':
      base = t.name;
      break;
  }
  return optional ? `${base} | None = None` : base;
}

export function generateCodeFromJson(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    return fail(
      err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON',
    );
  }

  const target = (String(options.target ?? 'zod') as TargetLang) || 'zod';
  const rootName = toPascal(String(options.rootName ?? 'Root'));
  const rootType = inferValue(parsed, rootName);

  if (target === 'zod') {
    const schemaName = `${rootName.charAt(0).toLowerCase()}${rootName.slice(1)}Schema`;
    return {
      status: 'ok',
      output: [
        "import { z } from 'zod';",
        '',
        `export const ${schemaName} = ${renderZod(rootType)};`,
        `export type ${rootName} = z.infer<typeof ${schemaName}>;`,
      ].join('\n'),
    };
  }

  const objects: Extract<InferredType, { kind: 'object' }>[] = [];
  collectObjects(rootType, objects, new Set<string>());

  if (target === 'go') {
    if (objects.length === 0) {
      return { status: 'ok', output: `type ${rootName} = ${renderGoType(rootType)}` };
    }
    const blocks = objects.reverse().map((obj) => {
      const lines = [...obj.fields.entries()].map(([k, f]) => {
        const tag = f.optional ? `\`json:"${k},omitempty"\`` : `\`json:"${k}"\``;
        return `\t${toPascal(k)} ${renderGoType(f.type, f.optional)} ${tag}`;
      });
      return `type ${obj.name} struct {\n${lines.join('\n')}\n}`;
    });
    return { status: 'ok', output: blocks.join('\n\n') };
  }

  if (target === 'rust') {
    if (objects.length === 0) {
      return { status: 'ok', output: `pub type ${rootName} = ${renderRustType(rootType)};` };
    }
    const blocks = objects.reverse().map((obj) => {
      const lines = [...obj.fields.entries()].map(([k, f]) => {
        const fieldName = toSnake(k);
        const rename = fieldName !== k ? `    #[serde(rename = "${k}")]\n` : '';
        return `${rename}    pub ${fieldName}: ${renderRustType(f.type, f.optional)},`;
      });
      return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${obj.name} {\n${lines.join('\n')}\n}`;
    });
    return {
      status: 'ok',
      output: ['use serde::{Deserialize, Serialize};', '', ...blocks].join('\n\n'),
    };
  }

  // pydantic
  if (objects.length === 0) {
    return { status: 'ok', output: `${rootName} = ${renderPyType(rootType)}` };
  }
  const blocks = objects.map((obj) => {
    const lines = [...obj.fields.entries()].map(([k, f]) => {
      const fieldName = toSnake(k);
      const alias =
        fieldName !== k
          ? f.optional
            ? ` | None = Field(default=None, alias="${k}")`
            : ` = Field(alias="${k}")`
          : '';
      if (alias) {
        return `    ${fieldName}: ${renderPyType(f.type, false)}${alias}`;
      }
      return `    ${fieldName}: ${renderPyType(f.type, f.optional)}`;
    });
    return `class ${obj.name}(BaseModel):\n${lines.length > 0 ? lines.join('\n') : '    pass'}`;
  });
  return {
    status: 'ok',
    output: [
      'from typing import Any',
      'from pydantic import BaseModel, Field',
      '',
      ...blocks,
    ].join('\n\n'),
  };
}

const tool: ToolModule = {
  id: 'json-to-code',
  name: 'JSON → Zod / Go / Rust / Pydantic',
  category: 'Format & convert',
  description:
    'Generate Zod schemas, Go structs, Rust Serde structs, or Python Pydantic models from JSON.',
  keywords: ['json', 'zod', 'go', 'golang', 'rust', 'serde', 'pydantic', 'python', 'codegen', 'struct'],
  sample: '{"id":1,"name":"DevNook","tags":["local","fast"],"meta":{"offline":true}}',
  outputExtension: '.ts',
  options: [
    {
      key: 'target',
      label: 'Target',
      kind: 'select',
      choices: [
        { value: 'zod', label: 'Zod (TypeScript)' },
        { value: 'go', label: 'Go struct' },
        { value: 'rust', label: 'Rust (Serde)' },
        { value: 'pydantic', label: 'Python (Pydantic v2)' },
      ],
      default: 'zod',
    },
    {
      key: 'rootName',
      label: 'Root name',
      kind: 'text',
      default: 'Root',
    },
  ],
  transform: generateCodeFromJson,
};

export default tool;
