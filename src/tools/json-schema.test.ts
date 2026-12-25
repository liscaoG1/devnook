import { describe, expect, test } from 'vitest';
import { inferJsonSchema } from './json-schema';

const parse = (r: unknown): Record<string, unknown> => {
  expect(r).toMatchObject({ status: 'ok' });
  return JSON.parse((r as { output: string }).output);
};

describe('inferJsonSchema', () => {
  test('infers object properties and required keys', () => {
    const schema = parse(
      inferJsonSchema('{"name":"x","age":3,"admin":false}', {}),
    );
    expect(schema.type).toBe('object');
    const props = schema.properties as Record<string, Record<string, unknown>>;
    expect(props.name.type).toBe('string');
    expect(props.age.type).toBe('integer');
    expect(props.admin.type).toBe('boolean');
    expect(schema.required).toEqual(['name', 'age', 'admin']);
  });

  test('array items merge with required from common keys', () => {
    const schema = parse(inferJsonSchema('[{"a":1},{"a":2,"b":"x"}]', {}));
    expect(schema.type).toBe('array');
    const items = schema.items as Record<string, unknown>;
    expect(items.required).toEqual(['a']);
  });

  test('mixed types become a type list, null included', () => {
    const schema = parse(inferJsonSchema('{"v":[1,"x",null]}', {}));
    const props = schema.properties as Record<string, Record<string, unknown>>;
    expect(props.v.items).toMatchObject({ type: ['null', 'integer', 'string'] });
  });

  test('nested object schema', () => {
    const schema = parse(inferJsonSchema('{"a":{"b":1.5}}', {}));
    const props = schema.properties as Record<string, Record<string, unknown>>;
    expect(props.a.type).toBe('object');
    expect((props.a.properties as Record<string, { type: string }>).b.type).toBe('number');
  });

  test('invalid JSON and empty input error', () => {
    expect(inferJsonSchema('{bad', {}).status).toBe('error');
    expect(inferJsonSchema('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('preserves __proto__ property in inferred schema', () => {
    const result = inferJsonSchema('{"__proto__": 1, "ok": "x"}', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const schema = JSON.parse(result.output) as Record<string, unknown>;
    const props = schema.properties as Record<string, Record<string, unknown>>;
    expect(Object.hasOwn(props, '__proto__')).toBe(true);
    expect(props['__proto__'].type).toBe('integer');
    expect(props.ok.type).toBe('string');
  });
});
