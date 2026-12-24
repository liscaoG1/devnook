import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

type Schema = Record<string, unknown>;

function schemaFor(values: unknown[]): Schema {
  const types = new Set<string>();
  let integerOnly = true;
  const objectValues: Array<Record<string, unknown>> = [];
  const arrayValues: unknown[][] = [];

  for (const value of values) {
    if (value === null) types.add('null');
    else if (Array.isArray(value)) {
      types.add('array');
      arrayValues.push(value);
    } else if (typeof value === 'object') {
      types.add('object');
      objectValues.push(value as Record<string, unknown>);
    } else if (typeof value === 'string') types.add('string');
    else if (typeof value === 'boolean') types.add('boolean');
    else if (typeof value === 'number') {
      types.add('number');
      if (!Number.isInteger(value)) integerOnly = false;
    }
  }

  const typeList = [...types].sort();
  const typeValue =
    typeList.length === 1
      ? typeList[0] === 'number' && integerOnly
        ? 'integer'
        : typeList[0]
      : typeList.map((t) => (t === 'number' && integerOnly ? 'integer' : t));

  const schema: Schema = { type: typeValue };

  if (objectValues.length > 0 && types.size === 1) {
    const keys: string[] = [];
    const seen = new Set<string>();
    for (const obj of objectValues) {
      for (const key of Object.keys(obj)) {
        if (!seen.has(key)) {
          seen.add(key);
          keys.push(key);
        }
      }
    }
    const properties: Record<string, Schema> = Object.create(null) as Record<string, Schema>;
    const required: string[] = [];
    for (const key of keys) {
      const present = objectValues.filter((o) =>
        Object.hasOwn(o, key),
      );
      Object.defineProperty(properties, key, {
        value: schemaFor(present.map((o) => o[key])),
        enumerable: true,
        configurable: true,
        writable: true,
      });
      if (present.length === objectValues.length) required.push(key);
    }
    schema.properties = properties;
    if (required.length > 0) schema.required = required;
  }

  if (arrayValues.length > 0 && types.size === 1) {
    const items = arrayValues.flat();
    schema.items = items.length > 0 ? schemaFor(items) : {};
  }

  return schema;
}

export function inferJsonSchema(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid JSON');
  }
  const schema: Schema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    ...schemaFor([data]),
  };
  return { status: 'ok', output: JSON.stringify(schema, null, 2) };
}

const tool: ToolModule = {
  id: 'json-schema',
  name: 'JSON Schema Generator',
  category: 'Format & convert',
  description: 'Infer a JSON Schema from sample JSON data.',
  keywords: ['json', 'schema', 'draft-07', 'infer', 'validate'],
  sample: '{"name":"jelly","tags":["json"],"count":3}',
  outputExtension: '.json',
  options: [],
  transform: inferJsonSchema,
};

export default tool;
