import { describe, expect, test } from 'vitest';
import validateCsvTool, { validateCsv } from './csv-validator';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (): ToolOptions => ({});

const output = (input: string): string => {
  const result = validateCsv(input, opts());
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('validateCsv', () => {
  test('reports a clean CSV with a data-row and column summary', () => {
    expect(output('a,b\n1,2\n3,4')).toBe('Valid CSV: 2 rows, 2 columns');
  });

  test('header-only input is valid with zero data rows', () => {
    expect(output('a,b,c')).toBe('Valid CSV: 0 rows, 3 columns');
  });

  test('single-column CSV can be valid', () => {
    expect(output('name\nAda\nBob')).toBe('Valid CSV: 2 rows, 1 columns');
  });

  test('reports ragged rows with line numbers for too few and too many fields', () => {
    const report = output('a,b\n1\n2,3,4\n5,6');
    expect(report).not.toContain('Valid CSV');
    expect(report).toMatch(/Line 2/);
    expect(report).toMatch(/expected 2/);
    expect(report).toMatch(/found 1/);
    expect(report).toMatch(/Line 3/);
    expect(report).toMatch(/found 3/);
  });

  test('reports duplicate headers', () => {
    const report = output('name,name,other\nAda,Lin,Paris');
    expect(report).toMatch(/duplicate header/i);
    expect(report).toContain('"name"');
  });

  test('reports empty headers by column', () => {
    const report = output('a,,c\n1,2,3');
    expect(report).toMatch(/empty header/i);
    expect(report).toMatch(/column 2/);
  });

  test('treats a whitespace-only header as empty', () => {
    const report = output('a, ,c\n1,2,3');
    expect(report).toMatch(/empty header/i);
    expect(report).toMatch(/column 2/);
  });

  test('reports parser errors such as an unterminated quoted field', () => {
    const report = output('a,b\n1,"unclosed');
    expect(report).toMatch(/Line 2/);
    expect(report).toMatch(/quoted field unterminated/i);
  });

  test('collects several kinds of issue in one report', () => {
    const report = output('a,,a\n1\n2,3,4,5');
    expect(report).toMatch(/empty header/i);
    expect(report).toMatch(/duplicate header/i);
    expect(report).toMatch(/Line 2/);
    expect(report).toMatch(/Line 3/);
  });

  test('skips blank lines', () => {
    expect(output('a,b\n\n1,2\n\n')).toBe('Valid CSV: 1 rows, 2 columns');
  });

  test('handles a leading BOM', () => {
    expect(output('\uFEFFa,b\n1,2')).toBe('Valid CSV: 1 rows, 2 columns');
  });

  test('handles CRLF input', () => {
    expect(output('a,b\r\n1,2\r\n')).toBe('Valid CSV: 1 rows, 2 columns');
  });

  test('errors on empty input', () => {
    const result = validateCsv('  \n ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('tool metadata sample produces output with default options', async () => {
    expect(validateCsvTool.id).toBe('csv-validator');
    expect(validateCsvTool.category).toBe('Format & convert');
    const result = await validateCsvTool.transform(
      validateCsvTool.sample,
      defaultOptions(validateCsvTool),
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toMatch(/Valid CSV/);
  });
});
