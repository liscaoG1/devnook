import { describe, expect, test } from 'vitest';
import { convertDuration } from './duration-converter';

describe('convertDuration', () => {
  test('unit form converts to seconds', () => {
    expect(convertDuration('1h30m', { to: 'seconds' })).toEqual({
      status: 'ok',
      output: '5400',
    });
  });

  test('human output uses the largest two units', () => {
    expect(convertDuration('90s', { to: 'human' })).toEqual({
      status: 'ok',
      output: '1m 30s',
    });
    const result = convertDuration('1h30m', { to: 'human' });
    expect(result).toEqual({ status: 'ok', output: '1h 30m' });
  });

  test('plain number is seconds and converts to clock form', () => {
    expect(convertDuration('3600', { to: 'clock' })).toEqual({
      status: 'ok',
      output: '01:00:00',
    });
  });

  test('colon form parses to seconds', () => {
    expect(convertDuration('01:30:00', { to: 'seconds' })).toEqual({
      status: 'ok',
      output: '5400',
    });
  });

  test('fractional units are accepted', () => {
    expect(convertDuration('1.5h', { to: 'seconds' })).toEqual({
      status: 'ok',
      output: '5400',
    });
  });

  test('milliseconds output', () => {
    expect(convertDuration('2m', { to: 'milliseconds' })).toEqual({
      status: 'ok',
      output: '120000',
    });
  });

  test('negative and unknown units error', () => {
    expect(convertDuration('-5m', {}).status).toBe('error');
    const bad = convertDuration('1x', {});
    expect(bad.status).toBe('error');
    if (bad.status === 'error') expect(bad.error.message).toContain('x');
  });

  test('empty input errors', () => {
    expect(convertDuration('  ', {}).status).toBe('error');
  });
});
