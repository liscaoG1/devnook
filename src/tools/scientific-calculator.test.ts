import { describe, expect, test } from 'vitest';
import { evaluateScientific } from './scientific-calculator';

const ok = (expr: string): string => {
  const result = evaluateScientific(expr, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const err = (expr: string) => evaluateScientific(expr, {});
const errMessage = (expr: string): string => {
  const result = err(expr);
  expect(result.status).toBe('error');
  return result.status === 'error' ? result.error.message : '';
};

describe('evaluateScientific arithmetic and precedence', () => {
  test('basic operators', () => {
    expect(ok('1+2')).toBe('3');
    expect(ok('1+2*3')).toBe('7');
    expect(ok('(1+2)*3')).toBe('9');
    expect(ok('10/4')).toBe('2.5');
    expect(ok('10%3')).toBe('1');
    expect(ok('10-4-3')).toBe('3');
    expect(ok('100/10/2')).toBe('5');
    expect(ok('0.1+0.2')).toBe('0.3');
    expect(ok('2/3')).toBe('0.6666666667');
  });

  test('power is right-associative', () => {
    expect(ok('2^3^2')).toBe('512'); // 2^(3^2), not (2^3)^2 = 64
    expect(ok('2^10')).toBe('1024');
  });

  test('unary minus binds less tightly than ^', () => {
    expect(ok('-2^2')).toBe('-4'); // -(2^2), not (-2)^2
    expect(ok('(-2)^2')).toBe('4');
    expect(ok('2^-2')).toBe('0.25');
    expect(ok('-2^-2')).toBe('-0.25');
    expect(ok('2*-3')).toBe('-6');
    expect(ok('1--2')).toBe('3');
    expect(ok('--5')).toBe('5');
    expect(ok('-(1+2)')).toBe('-3');
  });

  test('% shares multiplicative precedence and JS remainder sign', () => {
    expect(ok('2+10%3')).toBe('3');
    expect(ok('-10%3')).toBe('-1');
  });

  test('whitespace and decimal forms', () => {
    expect(ok('  1 + 2 * 3 ')).toBe('7');
    expect(ok('.5*2')).toBe('1');
    expect(ok('5.')).toBe('5');
    expect(ok('1e3+1')).toBe('1001');
    expect(ok('1.5e-2')).toBe('0.015');
  });
});

describe('evaluateScientific constants and functions', () => {
  test('constants', () => {
    expect(ok('pi')).toBe('3.1415926536');
    expect(ok('e')).toBe('2.7182818285');
    expect(ok('tau')).toBe('6.2831853072');
    expect(ok('2*pi')).toBe('6.2831853072');
  });

  test('trigonometric functions (radians)', () => {
    expect(ok('sin(0)')).toBe('0');
    expect(ok('cos(0)')).toBe('1');
    expect(ok('tan(0)')).toBe('0');
    expect(ok('sin(pi/2)')).toBe('1');
    expect(ok('asin(1)')).toBe('1.5707963268');
    expect(ok('acos(1)')).toBe('0');
    expect(ok('atan(1)')).toBe('0.7853981634');
  });

  test('sqrt/abs/exp and log family (log is base 10, ln natural)', () => {
    expect(ok('sqrt(9)')).toBe('3');
    expect(ok('sqrt(2)')).toBe('1.4142135624');
    expect(ok('abs(-5)')).toBe('5');
    expect(ok('abs(5)')).toBe('5');
    expect(ok('exp(0)')).toBe('1');
    expect(ok('ln(e)')).toBe('1');
    expect(ok('log(100)')).toBe('2');
    expect(ok('log(1000)+ln(e)')).toBe('4');
  });

  test('nested functions and expressions', () => {
    expect(ok('sqrt(3^2+4^2)')).toBe('5');
    expect(ok('sin(cos(0))')).toBe('0.8414709848');
  });
});

describe('evaluateScientific errors include a position', () => {
  test('empty input', () => {
    expect(err('   ')).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('division and modulo by zero', () => {
    expect(errMessage('1/0')).toMatch(/position 2/);
    expect(errMessage('5%0')).toMatch(/position 2/);
  });

  test('syntax errors carry positions', () => {
    expect(errMessage('1 +')).toMatch(/position \d+/);
    expect(errMessage('(1+2')).toMatch(/position \d+/);
    expect(errMessage('1 @ 2')).toMatch(/position 3/);
    expect(errMessage('2^^3')).toMatch(/position \d+/);
    expect(errMessage('1+*2')).toMatch(/position \d+/);
    expect(errMessage('')).toBe('Input is empty');
  });

  test('unknown names and malformed calls', () => {
    expect(errMessage('foo(1)')).toMatch(/position 1/);
    expect(errMessage('bar')).toMatch(/position 1/);
    expect(err('sin')).toMatchObject({ status: 'error' });
    expect(err('sin()').status).toBe('error');
    expect(err('sin(1,2)').status).toBe('error');
  });

  test('domain errors', () => {
    expect(err('sqrt(-1)').status).toBe('error');
    expect(err('asin(2)').status).toBe('error');
    expect(err('ln(0)').status).toBe('error');
    expect(err('log(-1)').status).toBe('error');
    expect(err('exp(1000)').status).toBe('error'); // overflow to Infinity
    expect(err('(-8)^(1/3)').status).toBe('error'); // NaN in JS pow
    expect(err('0^-1').status).toBe('error');
  });

  test('trailing junk errors', () => {
    expect(err('1 2').status).toBe('error');
    expect(err('(1+2))').status).toBe('error');
    expect(err('2pi').status).toBe('error'); // no implicit multiplication
  });

  test('rejects prototype function names and deep recursion', () => {
    expect(errMessage('tostring(5)')).toMatch(/Unknown identifier/);
    expect(errMessage('constructor(5)')).toMatch(/Unknown identifier/);
    expect(err('('.repeat(2000) + '1' + ')'.repeat(2000)).status).toBe('error');
    expect(err('--'.repeat(2000) + '1').status).toBe('error');
  });
});
