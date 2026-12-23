import { describe, expect, test } from 'vitest';
import tool, { mergeCsvColumns } from './csv-merge-columns';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  columns: '1,2',
  separator: ' ',
  name: 'merged',
  ...overrides,
});

const ok = (input: string, options: ToolOptions = opts()): string => {
  const result = mergeCsvColumns(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('mergeCsvColumns', () => {
  test('merges columns 1 and 2 by default into a leading "merged" column', () => {
    const output = ok('first,last,city\nAda,Lovelace,Paris\nLin,Zhang,Oslo');
    expect(output).toBe('merged,city\nAda Lovelace,Paris\nLin Zhang,Oslo');
  });

  test('merges columns given by name with a custom name', () => {
    const output = ok(
      'first,last,city\nAda,Lovelace,Paris',
      opts({ columns: 'first,last', name: 'fullName' }),
    );
    expect(output).toBe('fullName,city\nAda Lovelace,Paris');
  });

  test('places the merged column at the first source position for non-adjacent columns', () => {
    const output = ok(
      'id,name,city,zip\n1,Ada,Paris,75001\n2,Lin,Oslo,0001',
      opts({ columns: '1,3', separator: '-', name: 'idCity' }),
    );
    expect(output).toBe('idCity,name,zip\n1-Paris,Ada,75001\n2-Oslo,Lin,0001');
  });

  test('joins values in the order the columns are listed', () => {
    const output = ok(
      'first,last,city\nAda,Lovelace,Paris',
      opts({ columns: 'last,first' }),
    );
    expect(output).toBe('merged,city\nLovelace Ada,Paris');
  });

  test('supports an empty separator', () => {
    const output = ok(
      'first,last\nAda,Lovelace',
      opts({ separator: '', name: 'joined' }),
    );
    expect(output).toBe('joined\nAdaLovelace');
  });

  test('ignores repeated column references', () => {
    const output = ok(
      'first,last,city\nAda,Lovelace,Paris',
      opts({ columns: '1, 1, 2' }),
    );
    expect(output).toBe('merged,city\nAda Lovelace,Paris');
  });

  test('uses defaults when options are omitted', () => {
    const output = ok('first,last,city\nAda,Lovelace,Paris', {});
    expect(output).toBe('merged,city\nAda Lovelace,Paris');
  });

  test('merges a header-only CSV', () => {
    expect(ok('first,last')).toBe('merged');
  });

  test('errors when a column name is not found', () => {
    const result = mergeCsvColumns('first,last\nAda,Lovelace', opts({ columns: 'first,nope' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/column not found: nope/i);
  });

  test('errors when a column index is out of range', () => {
    const result = mergeCsvColumns('first,last\nAda,Lovelace', opts({ columns: '1,3' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/out of range/i);
  });

  test('errors when no columns are listed', () => {
    const result = mergeCsvColumns('first,last\nAda,Lovelace', opts({ columns: ' , ' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/columns.*required/i);
  });

  test('errors when the merged column name is empty', () => {
    const result = mergeCsvColumns('first,last\nAda,Lovelace', opts({ name: '  ' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/name is required/i);
  });

  test('errors on empty input', () => {
    const result = mergeCsvColumns('', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });
});

describe('csv-merge-columns tool module', () => {
  test('has the expected metadata and option defaults', () => {
    expect(tool.id).toBe('csv-merge-columns');
    expect(tool.name).toBe('Column Merger');
    expect(tool.category).toBe('Format & convert');
    expect(defaultOptions(tool)).toEqual({
      columns: '1,2',
      separator: ' ',
      name: 'merged',
    });
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });
});
