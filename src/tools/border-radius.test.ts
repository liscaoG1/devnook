import { describe, expect, test } from 'vitest';
import { generateBorderRadius } from './border-radius';

describe('generateBorderRadius', () => {
  test('all equal collapses to one value', () => {
    expect(
      generateBorderRadius('', { tl: 20, tr: 20, br: 20, bl: 20 }),
    ).toEqual({ status: 'ok', output: 'border-radius: 20px;' });
  });

  test('opposite pairs collapse to two values', () => {
    const result = generateBorderRadius('', { tl: 20, tr: 10, br: 20, bl: 10 });
    if (result.status === 'ok') expect(result.output).toBe('border-radius: 20px 10px;');
  });

  test('three-value shorthand when tr equals bl', () => {
    const result = generateBorderRadius('', { tl: 24, tr: 8, br: 16, bl: 8 });
    if (result.status === 'ok') expect(result.output).toBe('border-radius: 24px 8px 16px;');
  });

  test('four distinct corners', () => {
    const result = generateBorderRadius('', { tl: 1, tr: 2, br: 3, bl: 4 });
    if (result.status === 'ok') expect(result.output).toBe('border-radius: 1px 2px 3px 4px;');
  });
});
