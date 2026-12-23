import { describe, expect, test } from 'vitest';
import tool, { analyzeMissingValues } from './csv-missing';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const ok = (input: string, options: ToolOptions = {}): string => {
  const result = analyzeMissingValues(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('analyzeMissingValues', () => {
  test('reports missing count and percentage per column for the sample', () => {
    const output = ok('name,age,city\nAda,36,Paris\nLin,,Oslo');
    expect(output).toBe(
      [
        'Rows: 2',
        'name: missing=0 (0.0%)',
        'age: missing=1 (50.0%)',
        'city: missing=0 (0.0%)',
      ].join('\n'),
    );
  });

  test('rounds percentages to one decimal place', () => {
    const output = ok('a,b,c\n1,x,\n2,,\n,y,z');
    expect(output).toContain('a: missing=1 (33.3%)');
    expect(output).toContain('b: missing=1 (33.3%)');
    expect(output).toContain('c: missing=2 (66.7%)');
  });

  test('counts whitespace-only cells as missing', () => {
    const output = ok('a,b\n ,x\n1,y');
    expect(output).toContain('a: missing=1 (50.0%)');
    expect(output).toContain('b: missing=0 (0.0%)');
  });

  test('counts absent trailing cells of a ragged row as missing', () => {
    const output = ok('a,b,c\n1,2\n3,4,5');
    expect(output).toContain('c: missing=1 (50.0%)');
    expect(output).toContain('a: missing=0 (0.0%)');
  });

  test('errors on empty input', () => {
    const result = analyzeMissingValues('', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors when there is a header but no data rows', () => {
    const result = analyzeMissingValues('a,b', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/no data rows/i);
  });

  test('errors on an unterminated quoted field', () => {
    const result = analyzeMissingValues('a,b\n1,"unclosed', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });
});

describe('csv-missing tool module', () => {
  test('has the expected metadata and no options', () => {
    expect(tool.id).toBe('csv-missing');
    expect(tool.name).toBe('Missing Value Analyzer');
    expect(tool.category).toBe('Format & convert');
    expect(tool.options).toEqual([]);
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });
});
