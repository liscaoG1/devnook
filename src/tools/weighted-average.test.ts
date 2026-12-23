import { describe, expect, test } from 'vitest';
import { calculateWeightedAverage } from './weighted-average';

const ok = (input: string): string => {
  const result = calculateWeightedAverage(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('calculateWeightedAverage', () => {
  test('weighted mean and plain mean lines', () => {
    expect(ok('80:1\n90:3')).toBe('Weighted average: 87.5\nPlain average: 85');
    expect(ok('60:1\n80:1')).toBe('Weighted average: 70\nPlain average: 70');
  });

  test('single entry', () => {
    expect(ok('75:2')).toBe('Weighted average: 75\nPlain average: 75');
  });

  test('decimal values and weights', () => {
    expect(ok('1:1\n2:2')).toBe('Weighted average: 1.666666667\nPlain average: 1.5');
    expect(ok('10.5:1\n20:1')).toBe('Weighted average: 15.25\nPlain average: 15.25');
  });

  test('blank lines are ignored', () => {
    expect(ok('80:1\n\n90:1\n')).toBe('Weighted average: 85\nPlain average: 85');
  });

  test('spaces around the colon are allowed', () => {
    expect(ok('80 : 1\n90 : 3')).toBe('Weighted average: 87.5\nPlain average: 85');
  });

  test('errors', () => {
    expect(calculateWeightedAverage('  ', {})).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(calculateWeightedAverage('10:0', {}).status).toBe('error'); // total weight 0
    expect(calculateWeightedAverage('10:1\n20:-1', {}).status).toBe('error'); // cancels to 0
    expect(calculateWeightedAverage('10', {}).status).toBe('error'); // no colon
    expect(calculateWeightedAverage('10:1:2', {}).status).toBe('error');
    expect(calculateWeightedAverage('10:abc', {}).status).toBe('error');
    expect(calculateWeightedAverage('abc:1', {}).status).toBe('error');
  });
});
