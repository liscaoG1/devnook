import { describe, expect, test } from 'vitest';
import tool, { splitCsvColumn } from './csv-split-column';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  column: '2',
  delimiter: '|',
  ...overrides,
});

const ok = (input: string, options: ToolOptions = opts()): string => {
  const result = splitCsvColumn(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('splitCsvColumn', () => {
  test('splits the column given by 1-based index on the delimiter, padding short rows', () => {
    const output = ok('id,contact\n1,Ada|Paris\n2,Lin|Oslo\n3,Solo');
    expect(output).toBe(
      'id,contact_1,contact_2\n1,Ada,Paris\n2,Lin,Oslo\n3,Solo,',
    );
  });

  test('splits the column given by name', () => {
    const output = ok('id,contact\n1,Ada|Paris', opts({ column: 'contact' }));
    expect(output).toBe('id,contact_1,contact_2\n1,Ada,Paris');
  });

  test('uses defaults (column 2, "|") when options are omitted', () => {
    const output = ok('id,contact\n1,Ada|Paris', {});
    expect(output).toBe('id,contact_1,contact_2\n1,Ada,Paris');
  });

  test('creates as many suffixed columns as the widest split needs', () => {
    const output = ok('id,contact\n1,A|B|C\n2,X|Y');
    expect(output).toBe('id,contact_1,contact_2,contact_3\n1,A,B,C\n2,X,Y,');
  });

  test('supports a multi-character delimiter', () => {
    const output = ok(
      'id,contact\n1,Ada::Paris',
      opts({ delimiter: '::' }),
    );
    expect(output).toBe('id,contact_1,contact_2\n1,Ada,Paris');
  });

  test('keeps a quoted comma inside a split part quoted on output', () => {
    const output = ok('id,contact\n1,"Ada, A.|Paris"\n2,Lin|Oslo');
    expect(output).toContain('"Ada, A."');
    expect(output.split('\n')[0]).toBe('id,contact_1,contact_2');
  });

  test('errors when the delimiter is empty', () => {
    const result = splitCsvColumn('id,contact\n1,Ada|Paris', opts({ delimiter: '' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/delimiter.*required/i);
  });

  test('errors when the column name is not found', () => {
    const result = splitCsvColumn(
      'id,contact\n1,Ada|Paris',
      opts({ column: 'missing' }),
    );
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/column not found: missing/i);
  });

  test('errors when the 1-based column index is out of range', () => {
    const result = splitCsvColumn('id,contact\n1,Ada|Paris', opts({ column: '3' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/out of range/i);
  });

  test('errors when the column index is 0', () => {
    const result = splitCsvColumn('id,contact\n1,Ada|Paris', opts({ column: '0' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/out of range/i);
  });

  test('errors on empty input', () => {
    const result = splitCsvColumn('  ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors when there is a header but no data rows', () => {
    const result = splitCsvColumn('id,contact', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/no data rows/i);
  });
});

describe('csv-split-column tool module', () => {
  test('has the expected metadata and option defaults', () => {
    expect(tool.id).toBe('csv-split-column');
    expect(tool.name).toBe('Column Splitter');
    expect(tool.category).toBe('Format & convert');
    expect(defaultOptions(tool)).toEqual({ column: '2', delimiter: '|' });
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });

  test('handles 150,000 rows without call-stack overflow', () => {
    const lines = ['id,contact'];
    for (let i = 0; i < 150_000; i += 1) lines.push(`${i},a|b`);
    const result = splitCsvColumn(lines.join('\n'), opts());
    expect(result.status).toBe('ok');
  });
});
