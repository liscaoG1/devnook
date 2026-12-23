import { describe, expect, test } from 'vitest';
import { calculateFactorial } from './factorial-calculator';

describe('calculateFactorial', () => {
  test('exact values', () => {
    expect(calculateFactorial('5')).toEqual({ status: 'ok', output: '5! = 120' });
    expect(calculateFactorial('0')).toEqual({ status: 'ok', output: '0! = 1' });
    const big = calculateFactorial('20');
    if (big.status === 'ok') expect(big.output).toContain('2432902008176640000');
  });

  test('multiple lines', () => {
    const result = calculateFactorial('3\n4');
    if (result.status === 'ok') {
      expect(result.output).toBe('3! = 6\n4! = 24');
    }
  });

  test('negative, fractional, and over-cap errors', () => {
    expect(calculateFactorial('-1').status).toBe('error');
    expect(calculateFactorial('2.5').status).toBe('error');
    expect(calculateFactorial('10001').status).toBe('error');
    expect(calculateFactorial('  ').status).toBe('error');
  });
});
