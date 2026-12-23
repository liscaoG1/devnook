import { describe, expect, test } from 'vitest';
import { generateTypeScale } from './type-scale-generator';

describe('generateTypeScale', () => {
  test('base 16 ratio 1.25 scale', () => {
    const result = generateTypeScale('', { base: 16, ratio: '1.25' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('step -1: 0.8rem (12.8px)');
    expect(result.output).toContain('step 0: 1rem (16px)');
    expect(result.output).toContain('step 1: 1.25rem (20px)');
  });

  test('custom base', () => {
    const result = generateTypeScale('', { base: 18, ratio: '1.5' });
    if (result.status === 'ok') expect(result.output).toContain('step 0: 1.125rem (18px)');
  });

  test('invalid base errors', () => {
    expect(generateTypeScale('', { base: 0, ratio: '1.25' }).status).toBe('error');
    expect(generateTypeScale('', { base: -4, ratio: '1.25' }).status).toBe('error');
  });
});
