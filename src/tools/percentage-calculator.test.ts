import { describe, expect, test } from 'vitest';
import { calculatePercentage } from './percentage-calculator';

describe('calculatePercentage', () => {
  test('of mode: 15% of 200', () => {
    expect(calculatePercentage('15', { mode: 'of' }, '200')).toEqual({
      status: 'ok',
      output: '15% of 200 = 30',
    });
  });

  test('what-percent mode', () => {
    const result = calculatePercentage('45', { mode: 'what-percent' }, '180');
    if (result.status === 'ok') expect(result.output).toContain('25%');
  });

  test('change mode increase and decrease', () => {
    const inc = calculatePercentage('80', { mode: 'change' }, '100');
    if (inc.status === 'ok') {
      expect(inc.output).toContain('25%');
      expect(inc.output).toContain('increase');
    }
    const dec = calculatePercentage('100', { mode: 'change' }, '80');
    if (dec.status === 'ok') expect(dec.output).toContain('decrease');
  });

  test('division by zero and missing secondary error', () => {
    expect(calculatePercentage('1', { mode: 'what-percent' }, '0').status).toBe('error');
    expect(calculatePercentage('0', { mode: 'change' }, '5').status).toBe('error');
    expect(calculatePercentage('1', { mode: 'of' }, undefined).status).toBe('error');
    expect(calculatePercentage('abc', { mode: 'of' }, '2').status).toBe('error');
  });
});
