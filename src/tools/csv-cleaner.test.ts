import { describe, expect, test } from 'vitest';
import tool, { cleanCsv } from './csv-cleaner';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  trimCells: true,
  dedupeRows: true,
  dropEmptyRows: true,
  dropEmptyColumns: false,
  ...overrides,
});

const ok = (input: string, options: ToolOptions = opts()): string => {
  const result = cleanCsv(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('cleanCsv', () => {
  test('trims cells and headers, dedupes rows, and drops empty rows by default', () => {
    const output = ok(
      'name, age ,city\n Ada ,36,Paris\nAda,36,Paris\n,,\nLin,,Oslo\n',
    );
    expect(output).toBe('name,age,city\nAda,36,Paris\nLin,,Oslo');
  });

  test('keeps spacing, duplicates, and empty rows when those options are off', () => {
    const output = ok(' name ,age\n Ada ,36\n Ada ,36', {
      trimCells: false,
      dedupeRows: false,
      dropEmptyRows: false,
      dropEmptyColumns: false,
    });
    // Papa.unparse quotes fields with leading/trailing spaces to preserve them.
    expect(output).toBe('" name ",age\n" Ada ",36\n" Ada ",36');
  });

  test('keeps duplicate rows when dedupeRows is off', () => {
    const output = ok('a,b\n1,2\n1,2', opts({ dedupeRows: false }));
    expect(output).toBe('a,b\n1,2\n1,2');
  });

  test('keeps empty rows when dropEmptyRows is off', () => {
    const output = ok('a,b,c\n1,2,3\n,,\n4,5,6', opts({ dropEmptyRows: false }));
    expect(output).toBe('a,b,c\n1,2,3\n,,\n4,5,6');
  });

  test('preserves a blank line when dropEmptyRows is off, without adding a row for a trailing newline', () => {
    const preserved = ok(
      'a,b\n1,2\n\n3,4',
      opts({ dropEmptyRows: false }),
    );
    expect(preserved).toBe('a,b\n1,2\n,\n3,4');
    const trailing = ok('a,b\n1,2\n', opts({ dropEmptyRows: false }));
    expect(trailing).toBe('a,b\n1,2');
  });

  test('drops fully-empty columns when dropEmptyColumns is on', () => {
    const output = ok(
      'name,age,note\nAda,36,\nLin,,',
      opts({ dropEmptyColumns: true }),
    );
    expect(output).toBe('name,age\nAda,36\nLin,');
  });

  test('keeps empty columns by default (dropEmptyColumns defaults to false)', () => {
    const output = ok('name,note\nAda,\nLin,');
    expect(output).toBe('name,note\nAda,\nLin,');
  });

  test('cleans a header-only CSV', () => {
    expect(ok(' name , age ')).toBe('name,age');
  });

  test('outputs only the header when every data row is dropped', () => {
    expect(ok('a,b\n,\n,')).toBe('a,b');
  });

  test('errors on empty input', () => {
    const result = cleanCsv('', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an unterminated quoted field', () => {
    const result = cleanCsv('a,b\n1,"unclosed', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });
});

describe('csv-cleaner tool module', () => {
  test('has the expected metadata and option defaults', () => {
    expect(tool.id).toBe('csv-cleaner');
    expect(tool.name).toBe('CSV Cleaner');
    expect(tool.category).toBe('Format & convert');
    expect(defaultOptions(tool)).toEqual({
      trimCells: true,
      dedupeRows: true,
      dropEmptyRows: true,
      dropEmptyColumns: false,
    });
  });

  test('sample produces output', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
  });
});
