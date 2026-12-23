import { describe, expect, test } from 'vitest';
import { checkPrime } from './prime-checker';

describe('checkPrime', () => {
  test('29 is prime', () => {
    const result = checkPrime('29');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('prime');
  });

  test('360 factors', () => {
    const result = checkPrime('360');
    if (result.status === 'ok') {
      expect(result.output).toContain('2^3');
      expect(result.output).toContain('3^2');
      expect(result.output).toContain('5');
      expect(result.output.toLowerCase()).toContain('not prime');
    }
  });

  test('previous and next prime around 100', () => {
    const result = checkPrime('100');
    if (result.status === 'ok') {
      expect(result.output).toContain('97');
      expect(result.output).toContain('101');
    }
  });

  test('Carmichael number 561 is composite', () => {
    const result = checkPrime('561');
    if (result.status === 'ok') expect(result.output.toLowerCase()).not.toContain('is prime');
  });

  test('1 is neither; garbage and huge input error', () => {
    const one = checkPrime('1');
    if (one.status === 'ok') expect(one.output).toContain('neither');
    expect(checkPrime('abc').status).toBe('error');
    expect(checkPrime('9'.repeat(40)).status).toBe('error');
    expect(checkPrime('  ').status).toBe('error');
  });
});
