import { describe, expect, test } from 'vitest';
import { calculateResolution } from './resolution-calculator';

const ok = (input: string, secondary?: string): string => {
  const result = calculateResolution(input, {}, secondary);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('calculateResolution', () => {
  test('megapixels and simplified aspect ratio, no diagonal', () => {
    expect(ok('1920x1080')).toBe(
      'Megapixels: 2.07\nAspect ratio: 16:9 (1.777777778)',
    );
    expect(ok('3840x2160')).toBe(
      'Megapixels: 8.29\nAspect ratio: 16:9 (1.777777778)',
    );
    expect(ok('1024x768')).toBe(
      'Megapixels: 0.79\nAspect ratio: 4:3 (1.333333333)',
    );
  });

  test('separators x, ×, : and uppercase X', () => {
    const expected = 'Megapixels: 2.07\nAspect ratio: 16:9 (1.777777778)';
    expect(ok('1920X1080')).toBe(expected);
    expect(ok('1920×1080')).toBe(expected);
    expect(ok('1920:1080')).toBe(expected);
    expect(ok(' 1920 x 1080 ')).toBe(expected);
  });

  test('PPI line when diagonal is given', () => {
    expect(ok('1920x1080', '21.5')).toBe(
      'Megapixels: 2.07\nAspect ratio: 16:9 (1.777777778)\nPPI: 102.46',
    );
    expect(ok('1280x720', '13.3')).toContain('PPI: 110.42');
  });

  test('empty secondary behaves like no diagonal', () => {
    expect(ok('1920x1080', '')).not.toContain('PPI');
    expect(ok('1920x1080', '   ')).not.toContain('PPI');
  });

  test('errors', () => {
    expect(calculateResolution('  ', {})).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(calculateResolution('1920*1080', {}).status).toBe('error');
    expect(calculateResolution('1920', {}).status).toBe('error');
    expect(calculateResolution('abc', {}).status).toBe('error');
    expect(calculateResolution('0x1080', {}).status).toBe('error');
    expect(calculateResolution('1920x0', {}).status).toBe('error');
    expect(calculateResolution('1920x1080', {}, '0').status).toBe('error');
    expect(calculateResolution('1920x1080', {}, '-5').status).toBe('error');
    expect(calculateResolution('1920x1080', {}, 'abc').status).toBe('error');
    expect(calculateResolution(`${'9'.repeat(400)}x1080`, {}).status).toBe('error');
  });
});
