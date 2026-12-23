import { describe, expect, test } from 'vitest';
import { calculateGoldenRatio } from './golden-ratio';

const ok = (input: string): string => {
  const result = calculateGoldenRatio(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('calculateGoldenRatio', () => {
  test('input 10: larger part, smaller part (value/phi), phi-scale steps', () => {
    expect(ok('10')).toBe(
      [
        'Larger part: 10',
        'Smaller part: 6.180339887',
        'value × φ^-2: 3.819660113',
        'value × φ^-1: 6.180339887',
        'value × φ^0: 10',
        'value × φ^1: 16.18033989',
        'value × φ^2: 26.18033989',
        'value × φ^3: 42.36067977',
      ].join('\n'),
    );
  });

  test('input 1', () => {
    expect(ok('1')).toContain('Larger part: 1');
    expect(ok('1')).toContain('Smaller part: 0.6180339887');
    expect(ok('1')).toContain('value × φ^1: 1.618033989');
  });

  test('decimal input', () => {
    expect(ok('2.5')).toContain('Larger part: 2.5');
    expect(ok('2.5')).toContain('Smaller part: 1.545084972');
  });

  test('errors', () => {
    expect(calculateGoldenRatio('  ', {})).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(calculateGoldenRatio('abc', {}).status).toBe('error');
    expect(calculateGoldenRatio('0', {}).status).toBe('error');
    expect(calculateGoldenRatio('-5', {}).status).toBe('error');
  });
});
