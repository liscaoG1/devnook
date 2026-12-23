import { describe, expect, test } from 'vitest';
import tool, { findDuplicateRows } from './csv-duplicates';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (mode: string): ToolOptions => ({ mode });

const ok = (input: string, options: ToolOptions = opts('report')): string => {
  const result = findDuplicateRows(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const INPUT =
  'name,city\nAda,Paris\nLin,Oslo\nAda,Paris\nLin,Oslo\nAda,Paris';

describe('findDuplicateRows', () => {
  test('report mode lists each duplicated row with its count, in first-seen order', () => {
    expect(ok(INPUT)).toBe('row ×3: Ada,Paris\nrow ×2: Lin,Oslo');
  });

  test('report mode says "No duplicate rows" when nothing repeats', () => {
    expect(ok('name,city\nAda,Paris\nLin,Oslo')).toBe('No duplicate rows');
  });

  test('rows differing only by spacing are not duplicates', () => {
    expect(ok('name,city\nAda ,Paris\nAda,Paris')).toBe('No duplicate rows');
  });

  test('clean mode outputs the deduped CSV, keeping first occurrences', () => {
    expect(ok(INPUT, opts('clean'))).toBe('name,city\nAda,Paris\nLin,Oslo');
  });

  test('report quotes a cell containing a comma in the CSV line', () => {
    const output = ok('name,note\nAda,"hi, there"\nAda,"hi, there"');
    expect(output).toBe('row ×2: Ada,"hi, there"');
  });

  test('an unknown mode falls back to report', () => {
    expect(ok(INPUT, opts('bogus'))).toBe('row ×3: Ada,Paris\nrow ×2: Lin,Oslo');
  });

  test('header-only CSV reports no duplicates and cleans to the header', () => {
    expect(ok('name,city')).toBe('No duplicate rows');
    expect(ok('name,city', opts('clean'))).toBe('name,city');
  });

  test('errors on empty input', () => {
    const result = findDuplicateRows('  ', opts('report'));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an unterminated quoted field', () => {
    const result = findDuplicateRows('a,b\n1,"unclosed', opts('report'));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });
});

describe('csv-duplicates tool module', () => {
  test('has the expected metadata and mode default', () => {
    expect(tool.id).toBe('csv-duplicates');
    expect(tool.name).toBe('Duplicate Row Finder');
    expect(tool.category).toBe('Format & convert');
    expect(defaultOptions(tool)).toEqual({ mode: 'report' });
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });
});
