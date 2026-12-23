import { describe, expect, test } from 'vitest';
import { solveQuadratic } from './quadratic-solver';

const ok = (input: string): string => {
  const result = solveQuadratic(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('solveQuadratic', () => {
  test('two distinct real roots: x1 uses +sqrt first', () => {
    expect(ok('1 -3 2')).toBe('x1 = 2\nx2 = 1');
    expect(ok('1 0 -4')).toBe('x1 = 2\nx2 = -2');
    expect(ok('0.5 -1.5 1')).toBe('x1 = 2\nx2 = 1');
  });

  test('coefficients separated by lines or commas', () => {
    expect(ok('1\n-3\n2')).toBe('x1 = 2\nx2 = 1');
    expect(ok('1, -3, 2')).toBe('x1 = 2\nx2 = 1');
  });

  test('repeated root uses a single x line', () => {
    expect(ok('1 -2 1')).toBe('x = 1');
    expect(ok('2 -4 2')).toBe('x = 1');
    expect(ok('1 0 0')).toBe('x = 0');
  });

  test('complex roots formatted as (real ± imag i)', () => {
    expect(ok('1 2 5')).toBe('x1 = (-1 + 2i)\nx2 = (-1 - 2i)');
    expect(ok('1 0 1')).toBe('x1 = (0 + 1i)\nx2 = (0 - 1i)');
    expect(ok('1 1 1')).toBe(
      'x1 = (-0.5 + 0.8660254038i)\nx2 = (-0.5 - 0.8660254038i)',
    );
  });

  test('irrational real roots are trimmed to 10 significant digits', () => {
    // x^2 - 2 = 0 -> +/- sqrt(2)
    expect(ok('1 0 -2')).toBe('x1 = 1.414213562\nx2 = -1.414213562');
  });

  test('errors', () => {
    expect(solveQuadratic('  ', {})).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(solveQuadratic('0 1 2', {}).status).toBe('error'); // a = 0
    expect(solveQuadratic('1 2', {}).status).toBe('error'); // too few
    expect(solveQuadratic('1 2 3 4', {}).status).toBe('error'); // too many
    expect(solveQuadratic('1 x 3', {}).status).toBe('error');
  });
});
