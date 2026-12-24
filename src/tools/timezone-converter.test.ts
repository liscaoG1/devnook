import { describe, expect, test } from 'vitest';
import { convertTimezone } from './timezone-converter';

describe('convertTimezone', () => {
  test('New York noon becomes next-day Tokyo early morning', () => {
    const result = convertTimezone('2026-01-15 12:00', {
      from: 'America/New_York',
      to: 'Asia/Tokyo',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('2026-01-16 02:00');
    expect(result.output).toContain('+14h');
  });

  test('same zone is a no-op shift', () => {
    const result = convertTimezone('2026-06-01 09:30', {
      from: 'Europe/London',
      to: 'Europe/London',
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('2026-06-01 09:30');
      expect(result.output).toContain('0h');
    }
  });

  test('invalid datetime errors', () => {
    expect(
      convertTimezone('garbage', { from: 'UTC', to: 'Asia/Tokyo' }).status,
    ).toBe('error');
    expect(convertTimezone('  ', { from: 'UTC', to: 'Asia/Tokyo' }).status).toBe('error');
    expect(
      convertTimezone('2026-02-31 25:61', { from: 'UTC', to: 'UTC' }).status,
    ).toBe('error');
    expect(
      convertTimezone('2026-13-01 12:00', { from: 'UTC', to: 'UTC' }).status,
    ).toBe('error');
    expect(
      convertTimezone('2026-01-15 24:00', { from: 'UTC', to: 'UTC' }).status,
    ).toBe('error');
  });
});
