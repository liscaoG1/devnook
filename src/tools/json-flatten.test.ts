import { describe, expect, test } from 'vitest';
import { flattenJson } from './json-flatten';

describe('flattenJson', () => {
  test('flattens nested objects and arrays to dot paths', () => {
    expect(
      flattenJson('{"a":{"b":[1,2]},"c":"x"}', { direction: 'flatten' }),
    ).toEqual({
      status: 'ok',
      output: '{\n  "a.b[0]": 1,\n  "a.b[1]": 2,\n  "c": "x"\n}',
    });
  });

  test('unflatten round-trips back to nested JSON', () => {
    const flat = flattenJson('{"a":{"b":[1,2]},"c":"x"}', {
      direction: 'flatten',
    });
    expect(flat.status).toBe('ok');
    if (flat.status !== 'ok') return;
    const back = flattenJson(flat.output, { direction: 'unflatten' });
    expect(back).toEqual({
      status: 'ok',
      output: '{\n  "a": {\n    "b": [\n      1,\n      2\n    ]\n  },\n  "c": "x"\n}',
    });
  });

  test('unflatten sparse array indexes fill null', () => {
    const result = flattenJson('{"a[1]": 5}', { direction: 'unflatten' });
    expect(result).toEqual({
      status: 'ok',
      output: '{\n  "a": [\n    null,\n    5\n  ]\n}',
    });
  });

  test('conflicting paths error', () => {
    const result = flattenJson('{"a": 1, "a.b": 2}', {
      direction: 'unflatten',
    });
    expect(result.status).toBe('error');
  });

  test('invalid JSON errors', () => {
    expect(flattenJson('{bad', { direction: 'flatten' }).status).toBe('error');
  });

  test('scalar root errors', () => {
    expect(flattenJson('42', { direction: 'flatten' }).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(flattenJson('  ', { direction: 'flatten' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('rejects huge array indices without OOM', () => {
    const result = flattenJson('{"a[1000000000]": 1}', {
      direction: 'unflatten',
    });
    expect(result.status).toBe('error');
  });

  test('does not pollute Object.prototype via __proto__ or constructor paths', () => {
    const res = flattenJson(
      '{"__proto__.polluted": "yes", "constructor.prototype.polluted": "yes"}',
      { direction: 'unflatten' },
    );
    expect(res.status).toBe('ok');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });
});
