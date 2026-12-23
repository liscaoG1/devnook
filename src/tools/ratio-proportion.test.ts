import { describe, expect, test } from 'vitest';
import { calculateRatioProportion } from './ratio-proportion';
import type { ToolOptions } from './types';

const ok = (input: string, mode: string): string => {
  const result = calculateRatioProportion(input, { mode } as ToolOptions);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const err = (input: string, mode: string) =>
  calculateRatioProportion(input, { mode } as ToolOptions);

describe('calculateRatioProportion simplify', () => {
  test('reduces and appends decimal ratio', () => {
    expect(ok('12:18', 'simplify')).toBe('2:3 (0.6666666667)');
    expect(ok('4:2', 'simplify')).toBe('2:1 (2)');
    expect(ok('1:3', 'simplify')).toBe('1:3 (0.3333333333)');
    expect(ok('100:10', 'simplify')).toBe('10:1 (10)');
  });

  test('zero numerator', () => {
    expect(ok('0:5', 'simplify')).toBe('0:1 (0)');
  });

  test('decimal terms are scaled to integers then reduced', () => {
    expect(ok('1.5:2.5', 'simplify')).toBe('3:5 (0.6)');
    expect(ok('0.25:0.5', 'simplify')).toBe('1:2 (0.5)');
  });

  test('signs normalize onto the first term', () => {
    expect(ok('-2:4', 'simplify')).toBe('-1:2 (-0.5)');
    expect(ok('2:-4', 'simplify')).toBe('-1:2 (-0.5)');
    expect(ok('-2:-4', 'simplify')).toBe('1:2 (0.5)');
  });

  test('errors', () => {
    expect(err('  ', 'simplify')).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(err('5', 'simplify').status).toBe('error');
    expect(err('1:2:3', 'simplify').status).toBe('error');
    expect(err('1:0', 'simplify').status).toBe('error');
    expect(err('a:b', 'simplify').status).toBe('error');
    expect(err('1:', 'simplify').status).toBe('error');
  });
});

describe('calculateRatioProportion solve', () => {
  test('solves a/b = c/x for x', () => {
    expect(ok('2:3:10', 'solve')).toBe('x = 15');
    expect(ok('3:5:9', 'solve')).toBe('x = 15');
    expect(ok('2:3:7', 'solve')).toBe('x = 10.5');
    expect(ok('4:2:3', 'solve')).toBe('x = 1.5');
  });

  test('zero c gives x = 0', () => {
    expect(ok('2:3:0', 'solve')).toBe('x = 0');
  });

  test('decimal terms', () => {
    expect(ok('1.5:2:3', 'solve')).toBe('x = 4');
  });

  test('errors on zero denominators', () => {
    expect(err('0:3:10', 'solve').status).toBe('error'); // a = 0
    expect(err('2:0:10', 'solve').status).toBe('error'); // b = 0
  });

  test('errors on wrong shape', () => {
    expect(err('2:3', 'solve').status).toBe('error');
    expect(err('2:3:4:5', 'solve').status).toBe('error');
    expect(err('a:b:c', 'solve').status).toBe('error');
  });
});
