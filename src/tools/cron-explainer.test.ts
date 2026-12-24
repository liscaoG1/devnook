import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { explainCron } from './cron-explainer';

describe('explainCron', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Thursday 2026-01-15 10:30 local time (TZ-safe local constructor).
    vi.setSystemTime(new Date(2026, 0, 15, 10, 30, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('step form explains and finds the next run', () => {
    const result = explainCron('*/15 * * * *');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Every 15 minutes');
      expect(result.output).toContain('2026-01-15 10:45');
    }
  });

  test('weekday range is explained', () => {
    const result = explainCron('0 9 * * MON-FRI');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Monday through Friday');
      expect(result.output).toContain('09:00');
    }
  });

  test('range with step finds the next matching hour', () => {
    const result = explainCron('0 9-17/2 * * *');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('2026-01-15 11:00');
    }
  });

  test('numeric range formats as "through"', () => {
    const result = explainCron('0 9-17 * * *');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('9 through 17');
    }
  });

  test('Feb 29 schedule lands in the next leap year', () => {
    const result = explainCron('0 0 29 2 *');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('2028-02-29 00:00');
    }
  });

  test('DOM and DOW use OR semantics when both are restricted', () => {
    const result = explainCron('0 0 15 * 1');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      // Mondays (19, 26 Jan, 2, 9 Feb) AND the 15th (2026-02-15, Sunday)
      expect(result.output).toContain('2026-01-19 00:00');
      expect(result.output).toContain('2026-02-15 00:00');
    }
  });

  test.each(['0 0 30 2 *', '0 0 31 4 *', '0 0 31 2 *'])(
    'impossible schedule %s completes quickly with no runs',
    (expr) => {
      const start = performance.now();
      const result = explainCron(expr);
      const elapsed = performance.now() - start;
      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.output).toContain('(none in the next 4 years)');
      }
      expect(elapsed).toBeLessThan(50);
    },
  );

  test('out-of-range minute errors naming the field', () => {
    const result = explainCron('61 * * * *');
    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.error.message).toContain('minute');
  });

  test('wrong field count errors', () => {
    expect(explainCron('* * * *').status).toBe('error');
    expect(explainCron('* * * * * *').status).toBe('error');
  });

  test('empty input errors', () => {
    expect(explainCron('  ')).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
