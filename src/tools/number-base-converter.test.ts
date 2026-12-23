import { describe, expect, test } from 'vitest';
import { convertNumberBase } from './number-base-converter';

describe('convertNumberBase', () => {
  test('converts decimal to all bases', () => {
    expect(convertNumberBase('255', { fromBase: '10' })).toEqual({
      status: 'ok',
      output: 'Binary 11111111\nOctal 377\nDecimal 255\nHex FF',
    });
  });

  test('accepts 0x prefix in hex mode', () => {
    const result = convertNumberBase('0xFF', { fromBase: '16' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('Decimal 255');
  });

  test('invalid digit for the base errors', () => {
    const result = convertNumberBase('89', { fromBase: '8' });
    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.error.message).toContain('8');
  });

  test('values beyond 2^53 convert exactly', () => {
    const result = convertNumberBase('9007199254740993', { fromBase: '10' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Decimal 9007199254740993');
      expect(result.output).toContain('Hex 20000000000001');
    }
  });

  test('negative values keep their sign', () => {
    const result = convertNumberBase('-42', { fromBase: '10' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Hex -2A');
      expect(result.output).toContain('Decimal -42');
    }
  });

  test('fractions are rejected', () => {
    expect(convertNumberBase('1.5', { fromBase: '10' }).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(convertNumberBase('  ', { fromBase: '10' }).status).toBe('error');
  });
});
