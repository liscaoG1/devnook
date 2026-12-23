import { describe, expect, test } from 'vitest';
import tool, { analyzeCsv } from './csv-analyzer';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const ok = (input: string, options: ToolOptions = {}): string => {
  const result = analyzeCsv(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('analyzeCsv', () => {
  test('reports row/column counts and per-column stats for the sample', () => {
    const output = ok('name,age,city\nAda,36,Paris\nLin,,Oslo');
    expect(output).toBe(
      [
        'Rows: 2',
        'Columns: 3',
        'name: type=string, missing=0, distinct=2',
        'age: type=integer, missing=1, distinct=1, min=36, max=36, mean=36, median=36',
        'city: type=string, missing=0, distinct=2',
      ].join('\n'),
    );
  });

  test('infers a decimal column as number with min/max/mean/median', () => {
    const output = ok('score,label\n1.5,a\n2.5,b\n4,c');
    expect(output).toContain(
      'score: type=number, missing=0, distinct=3, min=1.5, max=4, mean=2.6667, median=2.5',
    );
    expect(output).toContain('label: type=string, missing=0, distinct=3');
  });

  test('infers a true/false column (any case) as boolean without numeric stats', () => {
    const output = ok('active\ntrue\nfalse\nTRUE');
    expect(output).toContain('active: type=boolean, missing=0, distinct=3');
    expect(output).not.toContain('min=');
  });

  test('reports an all-missing column as string with distinct=0', () => {
    const output = ok('a,b\n1,\n2,');
    expect(output).toContain('b: type=string, missing=2, distinct=0');
    expect(output).toContain('a: type=integer, missing=0, distinct=2, min=1, max=2, mean=1.5, median=1.5');
  });

  test('medians an even-sized numeric column by averaging the middle pair', () => {
    const output = ok('n\n1\n2\n3\n10');
    expect(output).toContain(
      'n: type=integer, missing=0, distinct=4, min=1, max=10, mean=4, median=2.5',
    );
  });

  test('counts whitespace-only cells as missing', () => {
    const output = ok('a,b\n1,x\n ,y\n3,z');
    expect(output).toContain('a: type=integer, missing=1, distinct=2, min=1, max=3, mean=2, median=2');
    expect(output).toContain('b: type=string, missing=0, distinct=3');
  });

  test('errors on empty input', () => {
    const result = analyzeCsv('   ', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors when there is a header but no data rows', () => {
    const result = analyzeCsv('a,b', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/no data rows/i);
  });

  test('errors on an unterminated quoted field', () => {
    const result = analyzeCsv('a,b\n1,"unclosed', {});
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });
});

describe('csv-analyzer tool module', () => {
  test('has the expected metadata and no options', () => {
    expect(tool.id).toBe('csv-analyzer');
    expect(tool.name).toBe('CSV Analyzer');
    expect(tool.category).toBe('Format & convert');
    expect(tool.options).toEqual([]);
    expect(defaultOptions(tool)).toEqual({});
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });
});
