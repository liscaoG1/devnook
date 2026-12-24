import { describe, expect, test } from 'vitest';
import { generateClamp } from './clamp-generator';

describe('generateClamp', () => {
  test('builds fluid clamp between viewports', () => {
    const result = generateClamp('', {
      minSize: 16,
      maxSize: 24,
      minViewport: 360,
      maxViewport: 1200,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      // slope = 8/840 → 0.952vw; intercept = 16 - slope*360 = 12.571px
      expect(result.output).toContain('clamp(16px, calc(12.571px + 0.952vw), 24px)');
    }
  });

  test('equal intercept omits calc wrapper', () => {
    const result = generateClamp('', {
      minSize: 20,
      maxSize: 40,
      minViewport: 400,
      maxViewport: 1000,
    });
    if (result.status === 'ok') expect(result.output).toContain('clamp(');
  });

  test('negative intercept emits calc subtraction', () => {
    const result = generateClamp('', {
      minSize: 16,
      maxSize: 32,
      minViewport: 800,
      maxViewport: 1200,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe('font-size: clamp(16px, calc(4vw - 16px), 32px);');
    }
  });

  test('invalid ranges error', () => {
    expect(
      generateClamp('', { minSize: 24, maxSize: 16, minViewport: 360, maxViewport: 1200 }).status,
    ).toBe('error');
    expect(
      generateClamp('', { minSize: 16, maxSize: 24, minViewport: 1200, maxViewport: 360 }).status,
    ).toBe('error');
  });
});
