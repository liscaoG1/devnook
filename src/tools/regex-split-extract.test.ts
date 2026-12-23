import { describe, expect, test } from 'vitest';
import { regexSplitExtract } from './regex-split-extract';

describe('regexSplitExtract', () => {
  test('split mode breaks text on the pattern', () => {
    expect(
      regexSplitExtract('a1b22c333d', { pattern: '\\d+', flags: 'g', mode: 'split' }),
    ).toEqual({ status: 'ok', output: 'a\nb\nc\nd' });
  });

  test('matches mode lists full matches per line', () => {
    const result = regexSplitExtract('a1b22c333d', {
      pattern: '\\d+',
      flags: 'g',
      mode: 'matches',
    });
    expect(result).toEqual({ status: 'ok', output: '1\n22\n333' });
  });

  test('groups mode tab-joins captures per match', () => {
    const result = regexSplitExtract('2026-01-15 and 2025-12-31', {
      pattern: '(\\d{4})-(\\d{2})-(\\d{2})',
      flags: 'g',
      mode: 'groups',
    });
    expect(result).toEqual({
      status: 'ok',
      output: '2026\t01\t15\n2025\t12\t31',
    });
  });

  test('no matches yields empty output with a warning', () => {
    const result = regexSplitExtract('abc', {
      pattern: '\\d+',
      flags: 'g',
      mode: 'matches',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe('');
      expect(result.warnings?.join(' ')).toContain('No matches');
    }
  });

  test('invalid pattern and empty input error', () => {
    expect(
      regexSplitExtract('abc', { pattern: '(', flags: 'g', mode: 'matches' }).status,
    ).toBe('error');
    expect(
      regexSplitExtract('  ', { pattern: 'x', flags: 'g', mode: 'split' }).status,
    ).toBe('error');
    expect(
      regexSplitExtract('abc', { pattern: '', flags: 'g', mode: 'split' }).status,
    ).toBe('error');
  });
});
