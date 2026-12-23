import { describe, expect, test } from 'vitest';
import convertCsvDelimiterTool, {
  convertCsvDelimiter,
} from './csv-delimiter';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  from: 'comma',
  to: 'semicolon',
  ...overrides,
});

const output = (input: string, options: ToolOptions): string => {
  const result = convertCsvDelimiter(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('convertCsvDelimiter', () => {
  test('converts comma to semicolon', () => {
    expect(output('name,score\nAda,30\nBob,20', opts())).toBe(
      'name;score\nAda;30\nBob;20',
    );
  });

  test('converts semicolon to comma', () => {
    expect(
      output('name;score\nAda;30', opts({ from: 'semicolon', to: 'comma' })),
    ).toBe('name,score\nAda,30');
  });

  test('converts comma to tab', () => {
    expect(output('a,b\n1,2', opts({ to: 'tab' }))).toBe('a\tb\n1\t2');
  });

  test('converts tab to comma', () => {
    expect(output('a\tb\n1\t2', opts({ from: 'tab', to: 'comma' }))).toBe(
      'a,b\n1,2',
    );
  });

  test('converts comma to pipe and quotes cells containing the new delimiter', () => {
    expect(output('a,b\n"x|y",2', opts({ to: 'pipe' }))).toBe(
      'a|b\n"x|y"|2',
    );
  });

  test('converts pipe to semicolon', () => {
    expect(
      output('a|b\n1|2', opts({ from: 'pipe', to: 'semicolon' })),
    ).toBe('a;b\n1;2');
  });

  test('a comma inside a cell no longer needs quotes in semicolon output', () => {
    expect(output('"a,b",c\n1,2', opts())).toBe('a,b;c\n1;2');
  });

  test('same delimiter in and out re-emits normalized CSV', () => {
    expect(
      output('"a","b"\n"1","2"', opts({ from: 'comma', to: 'comma' })),
    ).toBe('a,b\n1,2');
  });

  test('also accepts literal delimiter characters as option values', () => {
    expect(output('a;b\n1;2', opts({ from: ';', to: '|' }))).toBe('a|b\n1|2');
  });

  test('errors on empty input', () => {
    const result = convertCsvDelimiter('  ', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toBe('Input is empty');
  });

  test('errors on an unterminated quoted field', () => {
    const result = convertCsvDelimiter('a,b\n1,"unclosed', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/quoted field unterminated/i);
  });

  test('errors on an unknown from delimiter', () => {
    const result = convertCsvDelimiter('a,b\n1,2', opts({ from: 'bogus' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/bogus/);
  });

  test('errors on an unknown to delimiter', () => {
    const result = convertCsvDelimiter('a,b\n1,2', opts({ to: 'bogus' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/bogus/);
  });

  test('tool metadata sample produces output with default options', async () => {
    expect(convertCsvDelimiterTool.id).toBe('csv-delimiter');
    expect(convertCsvDelimiterTool.category).toBe('Format & convert');
    const result = await convertCsvDelimiterTool.transform(
      convertCsvDelimiterTool.sample,
      defaultOptions(convertCsvDelimiterTool),
    );
    expect(result.status).toBe('ok');
  });
});
