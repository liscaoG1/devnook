import { describe, expect, test } from 'vitest';
import { convertTimestamp } from './timestamp-converter';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  unit: 'auto',
  inputKind: 'unix',
  zone: 'utc',
  ...overrides,
});

describe('convertTimestamp', () => {
  test('converts Unix seconds to ISO 8601', () => {
    const result = convertTimestamp('1700000000', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('2023-11-14T22:13:20.000Z');
  });

  test('auto-detects Unix milliseconds', () => {
    const result = convertTimestamp('1700000000000', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('2023-11-14T22:13:20.000Z');
  });

  test('converts ISO 8601 input to Unix seconds', () => {
    const result = convertTimestamp(
      '2023-11-14T22:13:20.000Z',
      opts({ inputKind: 'iso' }),
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('1700000000');
  });

  test('errors on garbage input', () => {
    expect(convertTimestamp('hello', opts()).status).toBe('error');
  });

  test('errors on an invalid ISO input', () => {
    expect(
      convertTimestamp('not-a-date', opts({ inputKind: 'iso' })).status,
    ).toBe('error');
  });

  test('errors on a timestamp outside the representable Date range', () => {
    const result = convertTimestamp(
      '8640000000000001',
      opts({ unit: 'milliseconds' }),
    );
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/range/i);
  });
});
