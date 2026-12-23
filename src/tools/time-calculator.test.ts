import { describe, expect, test } from 'vitest';
import { calculateTime } from './time-calculator';
import type { ToolOptions } from './types';

const ok = (primary: string, secondary: string, operation: string): string => {
  const result = calculateTime(primary, { operation } as ToolOptions, secondary);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const err = (primary: string, secondary: string, operation: string) =>
  calculateTime(primary, { operation } as ToolOptions, secondary);

describe('calculateTime', () => {
  test('addition', () => {
    expect(ok('1h', '30m', 'add')).toBe('Total seconds: 5400\nHuman: 1h 30m');
    expect(ok('1h30m', '45s', 'add')).toBe('Total seconds: 5445\nHuman: 1h 30m 45s');
    expect(ok('90', '30', 'add')).toBe('Total seconds: 120\nHuman: 2m');
  });

  test('clock-format and sub-second durations', () => {
    expect(ok('01:30:00', '30m', 'add')).toBe('Total seconds: 7200\nHuman: 2h');
    expect(ok('500ms', '500ms', 'add')).toBe('Total seconds: 1\nHuman: 1s');
  });

  test('subtraction', () => {
    expect(ok('2h', '30m', 'subtract')).toBe('Total seconds: 5400\nHuman: 1h 30m');
    expect(ok('1h', '1h', 'subtract')).toBe('Total seconds: 0\nHuman: 0s');
  });

  test('default operation is add', () => {
    const result = calculateTime('1h', {}, '30m');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('Total seconds: 5400');
  });

  test('negative subtraction result errors', () => {
    expect(err('30m', '1h', 'subtract')).toMatchObject({
      status: 'error',
      error: { message: 'Result cannot be negative' },
    });
  });

  test('errors', () => {
    expect(err('  ', '30m', 'add')).toMatchObject({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(err('1h', '', 'add').status).toBe('error');
    expect(err('1h', undefined as unknown as string, 'add').status).toBe('error');
    expect(err('abc', '30m', 'add').status).toBe('error');
    expect(err('1h', 'xyz', 'add').status).toBe('error');
  });
});
