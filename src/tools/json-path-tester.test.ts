import { describe, expect, test } from 'vitest';
import { evaluateJsonPath } from './json-path-tester';

const doc = {
  name: 'jelly',
  tags: ['json', 'yaml'],
  items: [{ name: 'a' }, { name: 'b' }],
  nested: { deep: { name: 'found' } },
};
const input = JSON.stringify(doc);

describe('evaluateJsonPath', () => {
  test('selects nested value by dot and index', () => {
    expect(evaluateJsonPath(input, { path: '$.tags[1]' })).toEqual({
      status: 'ok',
      output: '"yaml"',
    });
  });

  test('wildcard replaces a value with its members', () => {
    const result = evaluateJsonPath(input, { path: '$[*].name' });
    // Root's values are [string, array, array, object]; none carries .name.
    expect(result).toEqual({ status: 'ok', output: '[]' });
    const tags = evaluateJsonPath(input, { path: '$.tags[*]' });
    expect(tags).toEqual({ status: 'ok', output: '[\n  "json",\n  "yaml"\n]' });
  });

  test('wildcard over array field collects names', () => {
    const result = evaluateJsonPath(input, { path: '$.items[*].name' });
    expect(result).toEqual({ status: 'ok', output: '[\n  "a",\n  "b"\n]' });
  });

  test('recursive descent finds deep matches', () => {
    const result = evaluateJsonPath(input, { path: '$..name' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('"found"');
      expect(result.output).toContain('"jelly"');
    }
  });

  test('negative index counts from the end', () => {
    expect(evaluateJsonPath(input, { path: '$.tags[-1]' })).toEqual({
      status: 'ok',
      output: '"yaml"',
    });
  });

  test('missing key yields empty array output', () => {
    expect(evaluateJsonPath(input, { path: '$.nope' })).toEqual({
      status: 'ok',
      output: '[]',
    });
  });

  test('wildcard on a primitive yields no matches without throwing', () => {
    expect(evaluateJsonPath('42', { path: '$[*]' })).toEqual({
      status: 'ok',
      output: '[]',
    });
  });

  test('invalid JSON errors', () => {
    expect(evaluateJsonPath('{bad', { path: '$' }).status).toBe('error');
  });

  test('invalid path syntax errors', () => {
    expect(evaluateJsonPath(input, { path: '$..[' }).status).toBe('error');
    expect(evaluateJsonPath(input, { path: 'name' }).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(evaluateJsonPath('  ', { path: '$' }).status).toBe('error');
  });

  test('handles wildcard over 150,000 array elements without call-stack overflow', () => {
    const large = JSON.stringify(Array.from({ length: 150_000 }, (_, i) => i));
    const result = evaluateJsonPath(large, { path: '$[*]' });
    expect(result.status).toBe('ok');
  });
});
