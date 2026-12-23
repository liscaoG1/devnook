import { describe, expect, test } from 'vitest';
import { calculateModulo } from './modulo-calculator';

const ok = (dividend: string, divisor: string): string => {
  const result = calculateModulo(dividend, {}, divisor);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('calculateModulo', () => {
  test('positive operands', () => {
    expect(ok('17', '5')).toBe('Quotient: 3\nRemainder: 2');
    expect(ok('10', '2')).toBe('Quotient: 5\nRemainder: 0');
    expect(ok('0', '7')).toBe('Quotient: 0\nRemainder: 0');
    expect(ok('3', '10')).toBe('Quotient: 0\nRemainder: 3');
  });

  test('truncation toward zero: remainder sign follows dividend', () => {
    // JS BigInt % semantics: -17 % 5 === -2, quotient truncates to -3.
    expect(ok('-17', '5')).toBe('Quotient: -3\nRemainder: -2');
    expect(ok('17', '-5')).toBe('Quotient: -3\nRemainder: 2');
    expect(ok('-17', '-5')).toBe('Quotient: 3\nRemainder: -2');
  });

  test('exact for integers beyond float precision', () => {
    expect(ok('123456789123456789', '1000')).toBe(
      'Quotient: 123456789123456\nRemainder: 789',
    );
    expect(ok('-123456789123456789', '1000')).toBe(
      'Quotient: -123456789123456\nRemainder: -789',
    );
  });

  test('errors', () => {
    expect(calculateModulo('  ', {}, '5')).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(calculateModulo('17', {}, undefined).status).toBe('error');
    expect(calculateModulo('17', {}, '  ').status).toBe('error');
    expect(calculateModulo('17', {}, '0').status).toBe('error');
    expect(calculateModulo('5.5', {}, '2').status).toBe('error');
    expect(calculateModulo('17', {}, '2.5').status).toBe('error');
    expect(calculateModulo('abc', {}, '2').status).toBe('error');
  });
});
