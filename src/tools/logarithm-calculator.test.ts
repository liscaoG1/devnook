import { describe, expect, test } from 'vitest';
import { calculateLogarithm } from './logarithm-calculator';
import type { ToolOptions } from './types';

const ok = (input: string, options: ToolOptions): string => {
  const result = calculateLogarithm(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const base = (b: string, customBase?: number): ToolOptions => ({
  base: b,
  ...(customBase === undefined ? {} : { customBase }),
});

describe('calculateLogarithm', () => {
  test('base 10', () => {
    expect(ok('1000', base('10'))).toBe('3');
    expect(ok('10', base('10'))).toBe('1');
    expect(ok('1', base('10'))).toBe('0');
    expect(ok('2', base('10'))).toBe('0.3010299957');
  });

  test('base 2', () => {
    expect(ok('8', base('2'))).toBe('3');
    expect(ok('1024', base('2'))).toBe('10');
    expect(ok('0.5', base('2'))).toBe('-1');
  });

  test('base e (natural log)', () => {
    expect(ok('2.718281828459045', base('e'))).toBe('1');
    expect(ok('1', base('e'))).toBe('0');
    expect(ok('10', base('e'))).toBe('2.302585093');
  });

  test('custom base', () => {
    expect(ok('27', base('custom', 3))).toBe('3');
    expect(ok('100', base('custom', 10))).toBe('2');
    expect(ok('9', base('custom', 3))).toBe('2');
  });

  test('customBase is ignored (not validated) for preset bases', () => {
    expect(ok('100', base('10', 1))).toBe('2');
  });

  test('default base is 10 when option absent', () => {
    expect(ok('100', {})).toBe('2');
  });

  test('errors', () => {
    expect(calculateLogarithm('  ', {}).status).toBe('error');
    expect(calculateLogarithm('0', base('10')).status).toBe('error');
    expect(calculateLogarithm('-5', base('10')).status).toBe('error');
    expect(calculateLogarithm('abc', base('10')).status).toBe('error');
    expect(calculateLogarithm('10', base('custom', 1)).status).toBe('error');
    expect(calculateLogarithm('10', base('custom', 0)).status).toBe('error');
    expect(calculateLogarithm('10', base('custom', -2)).status).toBe('error');
    expect(calculateLogarithm('10', { base: 'custom', customBase: 'abc' }).status).toBe(
      'error',
    );
  });
});
