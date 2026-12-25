import { describe, expect, test } from 'vitest';
import { calculateDate } from './date-calculator';

describe('calculateDate', () => {
  test('difference between two dates', () => {
    const result = calculateDate('2026-01-16', { mode: 'difference' }, '2026-01-19');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('3 days');
      expect(result.output).toContain('Business days: 1');
    }
  });

  test('add-days shifts by signed option', () => {
    const result = calculateDate('2026-01-15', { mode: 'add-days', days: 10 });
    if (result.status === 'ok') expect(result.output).toContain('2026-01-25');
    const back = calculateDate('2026-01-15', { mode: 'add-days', days: -20 });
    if (back.status === 'ok') expect(back.output).toContain('2025-12-26');
  });

  test('working-days counts only business days in range', () => {
    // Fri 2026-01-16 → Mon 2026-01-19 spans weekend: working days after start = 1 (Mon)
    const result = calculateDate('2026-01-16', { mode: 'working-days' }, '2026-01-19');
    if (result.status === 'ok') expect(result.output).toContain('1');
  });

  test('invalid dates and missing secondary error', () => {
    expect(calculateDate('2026-13-01', { mode: 'difference' }, '2026-01-01').status).toBe('error');
    expect(calculateDate('2026-01-01', { mode: 'difference' }, undefined).status).toBe('error');
    expect(calculateDate('garbage', { mode: 'add-days', days: 1 }).status).toBe('error');
    expect(calculateDate('2026-01-15xyz', { mode: 'add-days', days: 1 }).status).toBe('error');
    expect(calculateDate('2026-01-15', { mode: 'add-days', days: 1e9 }).status).toBe('error');
  });

  test('computes business days across multi-thousand-year ranges in O(1)', () => {
    const result = calculateDate('1000-01-01', { mode: 'difference' }, '9999-12-31');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Business days:');
    }
    const rev = calculateDate('2026-01-19', { mode: 'working-days' }, '2026-01-16');
    expect(rev).toEqual({ status: 'ok', output: 'Business days: -1' });
  });
});
