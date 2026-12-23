import { describe, expect, test } from 'vitest';
import sortFilterCsvTool, { sortFilterCsv } from './csv-sort-filter';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  column: '1',
  descending: false,
  contains: '',
  ...overrides,
});

const output = (input: string, options: ToolOptions): string => {
  const result = sortFilterCsv(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('sortFilterCsv', () => {
  test('sorts ascending by a header name, keeping the header first', () => {
    const input = 'name,score\nCharlie,10\nAda,30\nBob,20';
    expect(output(input, opts({ column: 'name' }))).toBe(
      'name,score\nAda,30\nBob,20\nCharlie,10',
    );
  });

  test('sorts by a 1-based column index and is numeric-aware', () => {
    // Lexicographic order would be 10, 2, 30; numeric order is 2, 10, 30.
    const input = 'name,score\nTen,10\nTwo,2\nThirty,30';
    expect(output(input, opts({ column: '2' }))).toBe(
      'name,score\nTwo,2\nTen,10\nThirty,30',
    );
  });

  test('sorts descending when descending is true', () => {
    const input = 'name,score\nTen,10\nTwo,2\nThirty,30';
    expect(output(input, opts({ column: '2', descending: true }))).toBe(
      'name,score\nThirty,30\nTen,10\nTwo,2',
    );
  });

  test('sorts strings descending by a header name', () => {
    const input = 'name,score\nAda,30\nCharlie,10\nBob,20';
    expect(output(input, opts({ column: 'name', descending: true }))).toBe(
      'name,score\nCharlie,10\nBob,20\nAda,30',
    );
  });

  test('falls back to string sort when any value in the column is non-numeric', () => {
    const input = 'label,value\nA,10\nB,abc\nC,2';
    expect(output(input, opts({ column: 'value' }))).toBe(
      'label,value\nA,10\nC,2\nB,abc',
    );
  });

  test('handles negative and fractional numeric values numerically', () => {
    const input = 'label,value\nA,-1\nB,2.5\nC,-10';
    expect(output(input, opts({ column: '2' }))).toBe(
      'label,value\nC,-10\nA,-1\nB,2.5',
    );
  });

  test('filters by a case-insensitive substring of the row text', () => {
    const input = 'name,city\nAda,Paris\nBob,London\nLincoln,Prairie';
    expect(output(input, opts({ column: 'name', contains: 'LIN' }))).toBe(
      'name,city\nLincoln,Prairie',
    );
  });

  test('filter matches values in any column, not just the sort column', () => {
    const input = 'name,city\nAda,Paris\nBob,London';
    expect(output(input, opts({ column: 'name', contains: 'paris' }))).toBe(
      'name,city\nAda,Paris',
    );
  });

  test('empty contains means no filtering', () => {
    const input = 'name\nBob\nAda';
    expect(output(input, opts({ contains: '' }))).toBe('name\nAda\nBob');
  });

  test('filter with no matches leaves only the header', () => {
    const input = 'name\nAda\nBob';
    expect(output(input, opts({ contains: 'zzz' }))).toBe('name');
  });

  test('resolves header names case-insensitively and trims the option', () => {
    const input = 'Name,Score\nBob,20\nAda,30';
    expect(output(input, opts({ column: ' score ' }))).toBe(
      'Name,Score\nBob,20\nAda,30',
    );
  });

  test('preserves quoted commas in cells', () => {
    const input = 'name,note\nBob,"hi, there"\nAda,plain';
    expect(output(input, opts({ column: 'name' }))).toBe(
      'name,note\nAda,plain\nBob,"hi, there"',
    );
  });

  test('sort is stable for equal keys', () => {
    const input = 'name,tag\nsame,first\nanother,x\nsame,second';
    expect(output(input, opts({ column: 'name' }))).toBe(
      'name,tag\nanother,x\nsame,first\nsame,second',
    );
  });

  test('header-only input is returned unchanged apart from the header', () => {
    expect(output('a,b,c', opts({ column: '2' }))).toBe('a,b,c');
  });

  test('errors on empty input', () => {
    const result = sortFilterCsv('   ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an unknown column name', () => {
    const result = sortFilterCsv('a,b\n1,2', opts({ column: 'nope' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/nope/);
    expect(result.error.message).toMatch(/not found/i);
  });

  test.each(['0', '3'])('errors on out-of-range column index %s', (column) => {
    const result = sortFilterCsv('a,b\n1,2', opts({ column }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/out of range/i);
  });

  test('errors on an empty column option', () => {
    const result = sortFilterCsv('a,b\n1,2', opts({ column: '  ' }));
    expect(result.status).toBe('error');
  });

  test('errors on an unterminated quoted field', () => {
    const result = sortFilterCsv('a,b\n1,"unclosed', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });

  test('tool metadata sample produces output with default options', async () => {
    expect(sortFilterCsvTool.id).toBe('csv-sort-filter');
    expect(sortFilterCsvTool.category).toBe('Format & convert');
    const result = await sortFilterCsvTool.transform(
      sortFilterCsvTool.sample,
      defaultOptions(sortFilterCsvTool),
    );
    expect(result.status).toBe('ok');
  });
});
