import { describe, expect, it } from 'vitest';
import tool, {
  formatJson,
  positionToLineCol,
  sortJsonValue,
} from './json-formatter';
import { defaultOptions } from './types';

const LARGE_INT_WARNING =
  'Large integer(s) exceed Number.MAX_SAFE_INTEGER and may lose precision';

describe('formatJson', () => {
  it('formats with sortKeys ordering keys a,b', () => {
    const result = formatJson('{"b":1,"a":2}', {
      mode: 'format',
      sortKeys: true,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('{\n  "a": 2,\n  "b": 1\n}');
    expect(Object.keys(JSON.parse(result.output))).toEqual(['a', 'b']);
  });

  it('preserves key order when sortKeys is false', () => {
    const result = formatJson('{"b":1,"a":2}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(Object.keys(JSON.parse(result.output))).toEqual(['b', 'a']);
  });

  it('minify removes whitespace', () => {
    const result = formatJson('{\n  "a" : 1,\n  "b" : [ 1, 2 ]\n}', {
      mode: 'minify',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('{"a":1,"b":[1,2]}');
    expect(result.output).not.toContain(' ');
    expect(result.output).not.toContain('\n');
  });

  it('honours a custom indent', () => {
    const result = formatJson('{"a":{"b":1}}', {
      mode: 'format',
      sortKeys: false,
      indent: 4,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('\n    "a": {');
    expect(result.output).toContain('\n        "b": 1');
  });

  it('coerces a string indent defensively', () => {
    const result = formatJson('{"a":1}', {
      mode: 'format',
      sortKeys: false,
      indent: '4',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('{\n    "a": 1\n}');
  });

  it('falls back to indent 2 for an invalid indent', () => {
    const result = formatJson('{"a":1}', {
      mode: 'format',
      sortKeys: false,
      indent: 'not-a-number',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('{\n  "a": 1\n}');
  });

  it('defaults to format mode with indent 2 when options are missing', () => {
    const result = formatJson('{"a":1}', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('{\n  "a": 1\n}');
  });

  it('returns an error with numeric line >= 1 for invalid JSON', () => {
    const result = formatJson('{"a":}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(typeof result.error.line).toBe('number');
    expect(result.error.line).toBeGreaterThanOrEqual(1);
    expect(result.error.message.length).toBeGreaterThan(0);
  });

  it('reports line/column derived from the parser position', () => {
    const result = formatJson('{\n"a": 1,\n}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.line).toBe(3);
    expect(result.error.column).toBe(1);
  });

  it('empty input is an error, not a crash', () => {
    const result = formatJson('', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('error');
  });

  it('warns on duplicate keys but still returns formatted output', () => {
    const result = formatJson('{"a":1,"a":2}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings).toContain('Duplicate key "a"');
    expect(JSON.parse(result.output)).toEqual({ a: 2 });
  });

  it('warns once per duplicated key', () => {
    const result = formatJson('{"a":1,"a":2,"a":3}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings?.filter((w) => w === 'Duplicate key "a"')).toHaveLength(1);
  });

  it('detects duplicate keys written with different escapes', () => {
    const result = formatJson('{"a":1,"\\u0061":2}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings).toContain('Duplicate key "a"');
  });

  it('detects duplicate keys in nested objects', () => {
    const result = formatJson('{"x":{"a":1,"a":2}}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings).toContain('Duplicate key "a"');
  });

  it('does not warn when the same key appears in different objects', () => {
    const result = formatJson('{"a":{"a":1},"b":{"a":2}}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings ?? []).not.toContain('Duplicate key "a"');
  });

  it('does not treat a string value followed by punctuation as a key', () => {
    const result = formatJson('{"a":"b","c":"a"}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings ?? []).toEqual([]);
  });

  it('warns on large integers but still returns ok', () => {
    const result = formatJson('{"n":9007199254740993}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings).toContain(LARGE_INT_WARNING);
  });

  it('warns on negative large integers', () => {
    const result = formatJson('{"n":-9007199254740993}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings).toContain(LARGE_INT_WARNING);
  });

  it('does not warn for large digit sequences inside strings', () => {
    const result = formatJson('{"s":"9007199254740993"}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings ?? []).not.toContain(LARGE_INT_WARNING);
  });

  it('does not warn for integers with fewer than 16 digits', () => {
    const result = formatJson('{"n":123456789012345}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings ?? []).not.toContain(LARGE_INT_WARNING);
  });

  it('escapes inside strings do not confuse duplicate detection', () => {
    const result = formatJson('{"a":"x\\"y: 9007199254740993","b":1}', {
      mode: 'format',
      sortKeys: false,
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.warnings ?? []).toEqual([]);
    expect(JSON.parse(result.output)).toEqual({
      a: 'x"y: 9007199254740993',
      b: 1,
    });
  });
});

describe('sortJsonValue', () => {
  it('sorts object keys recursively and preserves array order', () => {
    const sorted = sortJsonValue({
      b: [{ d: 1, c: 2 }, 3],
      a: { z: 1, y: 2 },
    });
    expect(sorted).toEqual({ a: { y: 2, z: 1 }, b: [{ c: 2, d: 1 }, 3] });
    expect(Object.keys(sorted as object)).toEqual(['a', 'b']);
  });

  it('does not mutate the input', () => {
    const input = { b: 1, a: { d: 4, c: 3 } };
    sortJsonValue(input);
    expect(Object.keys(input)).toEqual(['b', 'a']);
    expect(Object.keys(input.a)).toEqual(['d', 'c']);
  });

  it('preserves a "__proto__" key as an own property without polluting prototypes', () => {
    const parsed = JSON.parse('{"__proto__":{"b":1,"a":2},"c":3}') as unknown;
    const sorted = sortJsonValue(parsed) as Record<string, unknown>;
    expect(Object.keys(sorted)).toEqual(['__proto__', 'c']);
    expect(sorted['__proto__']).toEqual({ a: 2, b: 1 });
    expect(
      ({} as Record<string, unknown>)['polluted'],
    ).toBeUndefined();
    expect(JSON.stringify(sorted)).toBe('{"__proto__":{"a":2,"b":1},"c":3}');
  });

  it('passes primitives, null and arrays through', () => {
    expect(sortJsonValue(1)).toBe(1);
    expect(sortJsonValue('x')).toBe('x');
    expect(sortJsonValue(null)).toBeNull();
    expect(sortJsonValue([2, 1])).toEqual([2, 1]);
  });
});

describe('positionToLineCol', () => {
  it('computes 1-based line and column', () => {
    expect(positionToLineCol('ab\ncd\nef', 0)).toEqual({ line: 1, column: 1 });
    expect(positionToLineCol('ab\ncd\nef', 3)).toEqual({ line: 2, column: 1 });
    expect(positionToLineCol('ab\ncd\nef', 4)).toEqual({ line: 2, column: 2 });
    expect(positionToLineCol('ab\ncd\nef', 6)).toEqual({ line: 3, column: 1 });
  });

  it('clamps out-of-range positions', () => {
    expect(positionToLineCol('ab', 99)).toEqual({ line: 1, column: 3 });
    expect(positionToLineCol('ab', -5)).toEqual({ line: 1, column: 1 });
  });
});

describe('tool module', () => {
  it('transform delegates to formatJson using default options', async () => {
    const result = await tool.transform(
      '{"b":1,"a":2}',
      defaultOptions(tool),
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({ b: 1, a: 2 });
  });

  it('exposes a sortKeys checkbox and mode/indent options', () => {
    const byKey = new Map(tool.options.map((o) => [o.key, o]));
    expect(byKey.get('sortKeys')?.kind).toBe('checkbox');
    expect(byKey.get('mode')?.kind).toBe('select');
    expect(byKey.get('indent')).toMatchObject({ kind: 'number', default: 2 });
    expect(byKey.get('repair')?.kind).toBe('checkbox');
  });

  it('auto-repairs malformed JSON when repair is enabled', () => {
    const messy = `{
      // comment
      user: 'alice',
      active: True,
      deleted: None,
      tags: ['dev', 'ts',],
    `;
    const result = formatJson(messy, { repair: true, indent: 2 });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual({
      user: 'alice',
      active: true,
      deleted: null,
      tags: ['dev', 'ts'],
    });
    expect(result.warnings?.[0]).toContain('Auto-repaired JSON');
  });
});
