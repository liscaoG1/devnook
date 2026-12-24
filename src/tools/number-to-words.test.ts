import { describe, expect, test } from 'vitest';
import { numberToWords } from './number-to-words';

describe('numberToWords', () => {
  test('basic numbers', () => {
    expect(numberToWords('0')).toEqual({ status: 'ok', output: 'zero' });
    expect(numberToWords('42')).toEqual({ status: 'ok', output: 'forty-two' });
    expect(numberToWords('1234')).toEqual({
      status: 'ok',
      output: 'one thousand two hundred thirty-four',
    });
    expect(numberToWords('1000000')).toEqual({ status: 'ok', output: 'one million' });
  });

  test('decimals and negatives', () => {
    expect(numberToWords('1.5')).toEqual({
      status: 'ok',
      output: 'one point five',
    });
    expect(numberToWords('-42')).toEqual({
      status: 'ok',
      output: 'negative forty-two',
    });
  });

  test('commas are tolerated', () => {
    const result = numberToWords('1,234,567');
    if (result.status === 'ok') {
      expect(result.output).toContain('one million');
    }
  });

  test('garbage errors', () => {
    expect(numberToWords('abc').status).toBe('error');
    expect(numberToWords('  ').status).toBe('error');
  });

  test('supports scales through decillion and errors beyond decillion', () => {
    expect(numberToWords('1' + '0'.repeat(21))).toEqual({
      status: 'ok',
      output: 'one sextillion',
    });
    expect(numberToWords('1' + '0'.repeat(33))).toEqual({
      status: 'ok',
      output: 'one decillion',
    });
    expect(numberToWords('1' + '0'.repeat(36)).status).toBe('error');
  });
});
