import { describe, expect, test } from 'vitest';
import { calculateExponent } from './exponent-calculator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) => calculateExponent(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const pow = (exponent: number): ToolOptions => ({ operation: 'pow', exponent });
const root = (exponent: number): ToolOptions => ({ operation: 'root', exponent });

describe('calculateExponent pow', () => {
  test('basic integer powers', () => {
    expect(ok('2', pow(3))).toBe('8');
    expect(ok('9', pow(2))).toBe('81');
    expect(ok('-2', pow(3))).toBe('-8');
    expect(ok('-2', pow(2))).toBe('4');
    expect(ok('5', pow(0))).toBe('1');
    expect(ok('0', pow(0))).toBe('1');
    expect(ok('0', pow(5))).toBe('0');
  });

  test('large integer powers are exact via BigInt', () => {
    expect(ok('2', pow(100))).toBe((2n ** 100n).toString());
    expect(ok('2', pow(1000))).toBe((2n ** 1000n).toString());
    expect(ok('-3', pow(5))).toBe('-243');
    expect(ok('10', pow(20))).toBe('100000000000000000000');
  });

  test('float powers: fractional exponent, negative exponent, decimal base', () => {
    expect(ok('2', pow(2.5))).toBe('5.656854249');
    expect(ok('2', pow(-2))).toBe('0.25');
    expect(ok('2.5', pow(2))).toBe('6.25');
    expect(ok('9', pow(0.5))).toBe('3');
  });

  test('default operation/exponent when options absent', () => {
    expect(ok('3', {})).toBe('9');
  });

  test('errors', () => {
    expect(run('', pow(2))).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(run('abc', pow(2)).status).toBe('error');
    expect(run('Infinity', pow(2)).status).toBe('error');
    // negative base, fractional exponent -> NaN
    expect(run('-2', pow(0.5)).status).toBe('error');
    // 0 to a negative power -> Infinity
    expect(run('0', pow(-1)).status).toBe('error');
    expect(run('2', { operation: 'pow', exponent: 'abc' }).status).toBe('error');
  });
});

describe('calculateExponent root', () => {
  test('basic roots', () => {
    expect(ok('27', root(3))).toBe('3');
    expect(ok('16', root(2))).toBe('4');
    expect(ok('16', root(4))).toBe('2');
    expect(ok('32', root(5))).toBe('2');
    expect(ok('2', root(2))).toBe('1.414213562');
  });

  test('negative base with odd integer root gives real result', () => {
    expect(ok('-8', root(3))).toBe('-2');
    expect(ok('-27', root(3))).toBe('-3');
    expect(ok('-32', root(5))).toBe('-2');
  });

  test('negative index root on positive base', () => {
    expect(ok('16', root(-2))).toBe('0.25');
    expect(ok('-8', root(-3))).toBe('-0.5');
  });

  test('errors', () => {
    expect(run('-16', root(2)).status).toBe('error'); // even root of negative
    expect(run('-16', root(4)).status).toBe('error');
    expect(run('-8', root(2.5)).status).toBe('error'); // non-integer root of negative
    expect(run('16', root(0)).status).toBe('error'); // zero index
    expect(run('0', root(-2)).status).toBe('error'); // 0 to negative power
  });
});
