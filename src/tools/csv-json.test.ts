import { describe, expect, test } from 'vitest';
import { convertCsv } from './csv-json';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  direction: 'csv-to-json',
  delimiter: 'auto',
  ...overrides,
});

describe('convertCsv: CSV to JSON', () => {
  test('parses a header row and preserves leading zeros as strings', () => {
    const result = convertCsv('id,name\n007,Ada', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual([{ id: '007', name: 'Ada' }]);
  });

  test('auto-detects a semicolon delimiter', () => {
    const result = convertCsv('a;b\n1;2', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual([{ a: '1', b: '2' }]);
  });

  test('handles quoted commas inside a cell', () => {
    const result = convertCsv('"a,b",c\n1,2', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual([{ 'a,b': '1', c: '2' }]);
  });

  test('handles a quoted newline inside a cell', () => {
    const result = convertCsv('a,b\n"line1\nline2",2', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual([{ a: 'line1\nline2', b: '2' }]);
  });

  test('parses CRLF input with a leading BOM', () => {
    const result = convertCsv('\uFEFFid,name\r\n007,Ada\r\n', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(JSON.parse(result.output)).toEqual([{ id: '007', name: 'Ada' }]);
  });

  test('reports a ragged row by its 1-based row number', () => {
    const result = convertCsv('a,b\n1', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/row 2/i);
  });

  test('errors on empty input', () => {
    expect(convertCsv('', opts()).status).toBe('error');
  });

  test('reports an unterminated quoted field instead of guessing', () => {
    const result = convertCsv('a,b\n1,"unclosed', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });
});

describe('convertCsv: JSON to CSV', () => {
  test('quotes a cell that contains a comma', () => {
    const result = convertCsv(
      '[{"a":"x,y","b":"2"}]',
      opts({ direction: 'json-to-csv' }),
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('"x,y"');
    expect(result.output.split('\n')[0]).toContain('a');
  });

  test('errors on invalid JSON', () => {
    const result = convertCsv('{oops', opts({ direction: 'json-to-csv' }));
    expect(result.status).toBe('error');
  });
});
