import { describe, expect, test } from 'vitest';
import { jsonToTypescript } from './json-to-typescript';

describe('jsonToTypescript', () => {
  test('generates an interface for a root object', () => {
    expect(jsonToTypescript('{"name":"jelly","count":3,"ok":true}', {})).toEqual({
      status: 'ok',
      output:
        'interface Root {\n  name: string;\n  count: number;\n  ok: boolean;\n}',
    });
  });

  test('nested objects become inline object types', () => {
    const result = jsonToTypescript('{"a":{"b":1}}', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('a: {\n    b: number;\n  };');
    }
  });

  test('arrays of primitives and objects', () => {
    const tags = jsonToTypescript('{"tags":["x"]}', {});
    if (tags.status === 'ok') expect(tags.output).toContain('tags: string[];');
    const items = jsonToTypescript('{"items":[{"id":1}]}', {});
    if (items.status === 'ok') expect(items.output).toContain('items: {\n');
  });

  test('keys missing in some array elements become optional', () => {
    const result = jsonToTypescript('[{"a":1},{"a":2,"b":"x"}]', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('b?: string');
      expect(result.output).not.toContain('a?:');
    }
  });

  test('mixed array becomes a union', () => {
    const result = jsonToTypescript('{"v":[1,"x"]}', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('v: (number | string)[];');
  });

  test('null becomes null type member', () => {
    const result = jsonToTypescript('{"v":null}', {});
    if (result.status === 'ok') expect(result.output).toContain('v: null;');
  });

  test('custom root name option', () => {
    const result = jsonToTypescript('{"a":1}', { rootName: 'User' });
    if (result.status === 'ok') expect(result.output).toContain('interface User');
  });

  test('invalid JSON and empty input error', () => {
    expect(jsonToTypescript('{bad', {}).status).toBe('error');
    expect(jsonToTypescript('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
