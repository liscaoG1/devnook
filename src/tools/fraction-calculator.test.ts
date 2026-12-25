import { describe, expect, test } from 'vitest';
import { calculateFraction } from './fraction-calculator';
import type { ToolOptions } from './types';

const ok = (primary: string, secondary: string, operation: string): string => {
  const result = calculateFraction(primary, { operation } as ToolOptions, secondary);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const err = (primary: string, secondary: string, operation: string) =>
  calculateFraction(primary, { operation } as ToolOptions, secondary);

describe('calculateFraction', () => {
  test('addition', () => {
    expect(ok('1/2', '1/3', 'add')).toBe('5/6 (0.8333333333)');
    expect(ok('1/2', '1/2', 'add')).toBe('1 (1)');
  });

  test('subtraction', () => {
    expect(ok('1/2', '1/3', 'subtract')).toBe('1/6 (0.1666666667)');
    expect(ok('1/3', '1/2', 'subtract')).toBe('-1/6 (-0.1666666667)');
  });

  test('multiplication and division', () => {
    expect(ok('2/3', '3/4', 'multiply')).toBe('1/2 (0.5)');
    expect(ok('1/2', '1/4', 'divide')).toBe('2 (2)');
    expect(ok('3/4', '9/8', 'multiply')).toBe('27/32 (0.84375)');
  });

  test('results are simplified, denominator stays positive', () => {
    expect(ok('2/4', '0', 'add')).toBe('1/2 (0.5)');
    expect(ok('4/2', '0', 'add')).toBe('2 (2)');
    expect(ok('1/-2', '0', 'add')).toBe('-1/2 (-0.5)');
    expect(ok('-1/-2', '0', 'add')).toBe('1/2 (0.5)');
    expect(ok('0/5', '0', 'add')).toBe('0 (0)');
  });

  test('mixed numbers and plain integers as inputs', () => {
    expect(ok('1 1/2', '1/2', 'add')).toBe('2 (2)');
    expect(ok('-1 1/2', '0', 'add')).toBe('-3/2 (-1.5)');
    expect(ok('2', '3/4', 'multiply')).toBe('3/2 (1.5)');
    expect(ok('1 1/2', '1 1/2', 'multiply')).toBe('9/4 (2.25)');
  });

  test('improper results stay improper', () => {
    expect(ok('5/2', '1/2', 'add')).toBe('3 (3)');
    expect(ok('7/3', '0', 'add')).toBe('7/3 (2.3333333333)');
  });

  test('formats huge (>308-digit) BigInt fractions without (NaN)', () => {
    const big1 = '1' + '0'.repeat(400);
    const big3 = '3' + '0'.repeat(400);
    expect(ok(big1, big3, 'divide')).toBe('1/3 (0.3333333333)');
    const primeLikeNum = '1' + '0'.repeat(400) + '1';
    const primeLikeDen = '3' + '0'.repeat(400) + '1';
    const res = ok(primeLikeNum, primeLikeDen, 'divide');
    expect(res).toContain('(0.3333333333)');
    expect(res).not.toContain('NaN');
  });

  test('errors', () => {
    expect(err('  ', '1/2', 'add')).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(err('1/2', '', 'add').status).toBe('error');
    expect(err('1/2', undefined as unknown as string, 'add').status).toBe('error');
    expect(err('1/0', '1/2', 'add').status).toBe('error');
    expect(err('1/2', '1/0', 'add').status).toBe('error');
    expect(err('1 1/0', '1/2', 'add').status).toBe('error');
    expect(err('1/2', '0', 'divide').status).toBe('error');
    expect(err('abc', '1/2', 'add').status).toBe('error');
    expect(err('1/2/3', '1/2', 'add').status).toBe('error');
    expect(err('1.5', '1/2', 'add').status).toBe('error');
  });
});
