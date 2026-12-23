import { describe, expect, test } from 'vitest';
import formatCsvTool, { formatCsv } from './csv-formatter';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  quote: 'minimal',
  trimCells: true,
  lineEnding: 'lf',
  ...overrides,
});

const output = (input: string, options: ToolOptions): string => {
  const result = formatCsv(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('formatCsv', () => {
  test('minimal quoting removes unnecessary quotes', () => {
    expect(output('"a","b"\n"1","2"', opts())).toBe('a,b\n1,2');
  });

  test('minimal quoting keeps quotes where a cell needs them', () => {
    expect(output('a,b\n"x,y",2', opts())).toBe('a,b\n"x,y",2');
  });

  test('quote=all quotes every cell', () => {
    expect(output('a,b\n1,2', opts({ quote: 'all' }))).toBe(
      '"a","b"\n"1","2"',
    );
  });

  test('trimCells=true (default) trims cell edges', () => {
    expect(output(' a , b \n 1 , 2 ', opts())).toBe('a,b\n1,2');
  });

  test('trimCells=false preserves cell spaces', () => {
    // Papaparse quotes cells with leading spaces so they survive a reparse.
    expect(output(' a ,b\n 1,2', opts({ trimCells: false }))).toBe(
      '" a ",b\n" 1",2',
    );
  });

  test('lineEnding=crlf uses CRLF line endings', () => {
    const result = output('a,b\n1,2', opts({ lineEnding: 'crlf' }));
    expect(result).toBe('a,b\r\n1,2');
    expect(result).not.toMatch(/[^\r]\n/);
  });

  test('lineEnding=lf uses LF line endings', () => {
    const result = output('a,b\r\n1,2\r\n', opts({ lineEnding: 'lf' }));
    expect(result).toBe('a,b\n1,2');
    expect(result).not.toContain('\r');
  });

  test('preserves a quoted newline inside a cell', () => {
    expect(output('a,b\n"line1\nline2",2', opts())).toBe(
      'a,b\n"line1\nline2",2',
    );
  });

  test('errors on empty input', () => {
    const result = formatCsv('   ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an unterminated quoted field', () => {
    const result = formatCsv('a,b\n1,"unclosed', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });

  test('errors on an unknown quote option', () => {
    expect(formatCsv('a,b\n1,2', opts({ quote: 'bogus' })).status).toBe(
      'error',
    );
  });

  test('errors on an unknown lineEnding option', () => {
    expect(formatCsv('a,b\n1,2', opts({ lineEnding: 'cr' })).status).toBe(
      'error',
    );
  });

  test('tool metadata sample produces output with default options', async () => {
    expect(formatCsvTool.id).toBe('csv-formatter');
    expect(formatCsvTool.category).toBe('Format & convert');
    const result = await formatCsvTool.transform(
      formatCsvTool.sample,
      defaultOptions(formatCsvTool),
    );
    expect(result.status).toBe('ok');
  });
});
