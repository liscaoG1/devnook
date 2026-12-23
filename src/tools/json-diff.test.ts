import { describe, expect, test } from 'vitest';
import { diffJson } from './json-diff';

describe('diffJson', () => {
  test('reports changed, added, and removed keys', () => {
    const result = diffJson('{"a":1,"c":2}', '{"a":9,"b":"x"}');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('~ $.a: 1 → 9');
      expect(result.output).toContain('- $.c');
      expect(result.output).toContain('+ $.b = "x"');
    }
  });

  test('identical documents report no differences regardless of key order', () => {
    expect(diffJson('{"a":1,"b":2}', '{"b":2,"a":1}')).toEqual({
      status: 'ok',
      output: 'No differences',
    });
  });

  test('nested and array paths', () => {
    const result = diffJson('{"items":[1,2,3]}', '{"items":[1,9]}');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('~ $.items[1]: 2 → 9');
      expect(result.output).toContain('- $.items[2]');
    }
  });

  test('root scalar change', () => {
    expect(diffJson('1', '2')).toEqual({
      status: 'ok',
      output: '~ $: 1 → 2',
    });
  });

  test('type change is a change line', () => {
    const result = diffJson('{"a":[1]}', '{"a":{"x":1}}');
    if (result.status === 'ok') expect(result.output).toContain('~ $.a:');
  });

  test('invalid JSON on either side errors naming the side', () => {
    const left = diffJson('{bad', '{}');
    expect(left.status).toBe('error');
    if (left.status === 'error') expect(left.error.message.toLowerCase()).toContain('first');
    const right = diffJson('{}', '{bad');
    expect(right.status).toBe('error');
    if (right.status === 'error') expect(right.error.message.toLowerCase()).toContain('second');
  });

  test('empty inputs error', () => {
    expect(diffJson(' ', '{}').status).toBe('error');
    expect(diffJson('{}', ' ').status).toBe('error');
  });
});
