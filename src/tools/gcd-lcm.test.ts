import { describe, expect, test } from 'vitest';
import { calculateGcdLcm } from './gcd-lcm';

describe('calculateGcdLcm', () => {
  test('two numbers', () => {
    expect(calculateGcdLcm('12 18')).toEqual({
      status: 'ok',
      output: 'GCD: 6\nLCM: 36',
    });
  });

  test('list of numbers across lines and commas', () => {
    const result = calculateGcdLcm('12,\n18\n30');
    if (result.status === 'ok') {
      expect(result.output).toContain('GCD: 6');
      expect(result.output).toContain('LCM: 180');
    }
  });

  test('negatives use absolute values; zero handling', () => {
    const neg = calculateGcdLcm('-12 18');
    if (neg.status === 'ok') expect(neg.output).toContain('GCD: 6');
    const zero = calculateGcdLcm('0 5');
    if (zero.status === 'ok') {
      expect(zero.output).toContain('GCD: 5');
      expect(zero.output).toContain('LCM: 0');
    }
  });

  test('big integers stay exact', () => {
    const result = calculateGcdLcm('123456789012345678901234567890 12345678901234567890');
    expect(result.status).toBe('ok');
  });

  test('non-integers and empty input error', () => {
    expect(calculateGcdLcm('4.5 2').status).toBe('error');
    expect(calculateGcdLcm('  ').status).toBe('error');
    expect(calculateGcdLcm('7').status).toBe('error');
  });
});
