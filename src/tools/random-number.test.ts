import { describe, expect, test } from 'vitest';
import { randomNumbers } from './random-number';

describe('randomNumbers', () => {
  test('values within inclusive range, requested count', () => {
    const result = randomNumbers('', { min: 5, max: 10, count: 20, unique: false });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const values = result.output.split('\n').map(Number);
    expect(values).toHaveLength(20);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(5);
      expect(v).toBeLessThanOrEqual(10);
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  test('unique mode has no duplicates', () => {
    const result = randomNumbers('', { min: 1, max: 5, count: 5, unique: true });
    if (result.status === 'ok') {
      const values = result.output.split('\n');
      expect(new Set(values).size).toBe(5);
    }
  });

  test('invalid range and impossible unique count error', () => {
    expect(randomNumbers('', { min: 10, max: 5, count: 1 }).status).toBe('error');
    expect(randomNumbers('', { min: 1, max: 2, count: 5, unique: true }).status).toBe('error');
  });
});
