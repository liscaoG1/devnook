import { describe, expect, test } from 'vitest';
import tool, { quoteSqlValue, sqlInClause } from './sql-in-clause';
import type { ToolOptions } from './types';

const output = (input: string, options: ToolOptions = {}): string => {
  const result = sqlInClause(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('quoteSqlValue', () => {
  test('single quotes double embedded single quotes', () => {
    expect(quoteSqlValue("O'Brien", 'single')).toBe("'O''Brien'");
  });

  test('double quotes double embedded double quotes', () => {
    expect(quoteSqlValue('say "hi"', 'double')).toBe('"say ""hi"""');
  });

  test('none leaves the value raw', () => {
    expect(quoteSqlValue("O'Brien", 'none')).toBe("O'Brien");
  });
});

describe('sqlInClause', () => {
  test('builds a single-quoted IN list by default', () => {
    expect(output('apple\nbanana\norange')).toBe(
      "IN ('apple', 'banana', 'orange')",
    );
  });

  test('escapes single quotes by doubling', () => {
    expect(output("O'Brien\nD'Angelo")).toBe("IN ('O''Brien', 'D''Angelo')");
  });

  test('supports double quoting', () => {
    expect(output('apple\nbanana', { quote: 'double' })).toBe(
      'IN ("apple", "banana")',
    );
  });

  test('supports unquoted values', () => {
    expect(output('1\n2\n3', { quote: 'none' })).toBe('IN (1, 2, 3)');
  });

  test('falls back to single quotes for an unknown quote style', () => {
    expect(output('a', { quote: 'bogus' })).toBe("IN ('a')");
  });

  test('chunks values into multiple IN lists', () => {
    expect(output('a\nb\nc\nd\ne', { chunk: 2 })).toBe(
      "IN ('a', 'b')\nIN ('c', 'd')\nIN ('e')",
    );
  });

  test('chunk 0 (and oversized or negative chunks) mean one list', () => {
    expect(output('a\nb', { chunk: 0 })).toBe("IN ('a', 'b')");
    expect(output('a\nb', { chunk: 99 })).toBe("IN ('a', 'b')");
    expect(output('a\nb', { chunk: -3 })).toBe("IN ('a', 'b')");
  });

  test('accepts the chunk as a string', () => {
    expect(output('a\nb\nc', { chunk: '2' })).toBe("IN ('a', 'b')\nIN ('c')");
  });

  test('skips blank lines and trims values', () => {
    expect(output('\n  apple  \n\n banana\nhello world\n')).toBe(
      "IN ('apple', 'banana', 'hello world')",
    );
  });

  test('errors on empty input', () => {
    expect(sqlInClause('\n\n  \n', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('sql-in-clause tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('sql-in-clause');
    expect(tool.name).toBe('SQL IN Clause Generator');
    expect(tool.category).toBe('Format & convert');
    expect(tool.options).toEqual([
      {
        key: 'quote',
        label: 'Quote style',
        kind: 'select',
        choices: [
          { value: 'single', label: 'Single' },
          { value: 'double', label: 'Double' },
          { value: 'none', label: 'None' },
        ],
        default: 'single',
      },
      {
        key: 'chunk',
        label: 'Values per IN clause (0 = all)',
        kind: 'number',
        default: 0,
      },
    ]);
    expect(output(tool.sample)).toBe("IN ('apple', 'banana', 'orange')");
  });
});
