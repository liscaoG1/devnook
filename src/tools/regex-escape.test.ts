import { describe, expect, test } from 'vitest';
import { escapeRegex } from './regex-escape';

describe('escapeRegex', () => {
  test('escapes metacharacters', () => {
    expect(escapeRegex('a.b*c', { unescape: false })).toEqual({
      status: 'ok',
      output: String.raw`a\.b\*c`,
    });
    expect(escapeRegex('a+b?c[d]e(f)g', { unescape: false })).toEqual({
      status: 'ok',
      output: String.raw`a\+b\?c\[d\]e\(f\)g`,
    });
  });

  test('escaped output matches the literal text', () => {
    const escaped = escapeRegex('cost is $5.00 (net)', { unescape: false });
    expect(escaped.status).toBe('ok');
    if (escaped.status === 'ok') {
      expect(new RegExp(escaped.output).test('cost is $5.00 (net)')).toBe(true);
      expect(new RegExp(escaped.output).test('cost is $5x00 (net)')).toBe(false);
    }
  });

  test('unescape removes backslashes before metachars', () => {
    expect(escapeRegex(String.raw`a\.b\\c`, { unescape: true })).toEqual({
      status: 'ok',
      output: 'a.b\\c',
    });
  });

  test('empty input errors', () => {
    expect(escapeRegex('  ', { unescape: false }).status).toBe('error');
  });
});
