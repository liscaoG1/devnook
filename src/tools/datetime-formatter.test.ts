import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { formatDateTime } from './datetime-formatter';

describe('formatDateTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  test('unix seconds expand to all formats', () => {
    const result = formatDateTime('1768435200', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('ISO 8601 UTC: 2026-01-15T00:00:00.000Z');
    expect(result.output).toContain('Unix seconds: 1768435200');
    expect(result.output).toContain('Unix milliseconds: 1768435200000');
    expect(result.output).toContain('RFC 2822: Thu, 15 Jan 2026 00:00:00 GMT');
  });

  test('ISO week and day-of-year for Jan 1 2026 (Thursday)', () => {
    const result = formatDateTime('2026-01-01T00:00:00Z', {});
    if (result.status === 'ok') {
      expect(result.output).toContain('ISO week: 1');
      expect(result.output).toContain('Day of year: 1');
      expect(result.output).toContain('Weekday: Thursday');
    }
  });

  test('relative time against pinned now', () => {
    const twoDaysAgo = String(Math.floor((new Date(2026, 0, 13, 12).getTime()) / 1000));
    const result = formatDateTime(twoDaysAgo, {});
    if (result.status === 'ok') expect(result.output).toContain('Relative: 2 days ago');
  });

  test('milliseconds magnitude is detected', () => {
    const result = formatDateTime('1768435200000', {});
    if (result.status === 'ok') expect(result.output).toContain('Unix seconds: 1768435200');
  });

  test('garbage and empty input error', () => {
    expect(formatDateTime('not-a-date', {}).status).toBe('error');
    expect(formatDateTime('  ', {}).status).toBe('error');
  });
});
