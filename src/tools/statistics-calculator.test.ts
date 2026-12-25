import { describe, expect, test } from 'vitest';
import { calculateStatistics } from './statistics-calculator';

describe('calculateStatistics', () => {
  test('classic dataset statistics', () => {
    const result = calculateStatistics('2 4 4 4 5 5 7 9', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('Count: 8');
    expect(result.output).toContain('Sum: 40');
    expect(result.output).toContain('Mean: 5');
    expect(result.output).toContain('Median: 4.5');
    expect(result.output).toContain('Mode: 4');
    expect(result.output).toContain('Population stddev: 2');
    expect(result.output).toContain('Q1: 4');
    expect(result.output).toContain('Q3: 5.5');
  });

  test('commas and newlines separate values; bad tokens error', () => {
    const ok = calculateStatistics('1,\n2, 3', {});
    expect(ok.status).toBe('ok');
    if (ok.status === 'ok') expect(ok.output).toContain('Count: 3');
    expect(calculateStatistics('1 nope 3', {}).status).toBe('error');
  });

  test('single value has zero variance', () => {
    const result = calculateStatistics('42', {});
    if (result.status === 'ok') {
      expect(result.output).toContain('Population stddev: 0');
      expect(result.output).toContain('Sample stddev: 0');
    }
  });

  test('empty input errors', () => {
    expect(calculateStatistics('  ', {}).status).toBe('error');
  });

  test('handles 150,000 distinct numbers without call-stack overflow', () => {
    const input = Array.from({ length: 150_000 }, (_, i) => String(i)).join(' ');
    const result = calculateStatistics(input, {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Count: 150000');
      expect(result.output).toContain('Mode: none');
    }
  });
});
