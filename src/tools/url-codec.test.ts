import { describe, expect, test } from 'vitest';
import { convertUrl } from './url-codec';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  direction: 'encode',
  component: true,
  ...overrides,
});

describe('convertUrl', () => {
  test('component-encodes reserved characters', () => {
    const result = convertUrl('a b&c', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('a%20b%26c');
  });

  test('encodes a valid surrogate pair as UTF-8 percent escapes', () => {
    const result = convertUrl('😀', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('%F0%9F%98%80');
  });

  test('returns an error for an unpaired surrogate instead of throwing', () => {
    const result = convertUrl('a\uD800b', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/unpaired surrogate/i);
  });

  test('rejects malformed percent escapes on decode', () => {
    const result = convertUrl('%zz', opts({ direction: 'decode' }));
    expect(result.status).toBe('error');
  });

  test('decodes a percent-encoded string', () => {
    const result = convertUrl('a%20b%26c', opts({ direction: 'decode' }));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('a b&c');
  });

  test('parses query strings, keeping repeated keys and + as space', () => {
    const result = convertUrl('a=1&b=two+words&a=2', opts({ direction: 'query' }));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const entries = JSON.parse(result.output) as Array<{
      key: string;
      value: string;
    }>;
    expect(entries).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: 'two words' },
      { key: 'a', value: '2' },
    ]);
  });
});
