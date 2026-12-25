import { describe, expect, test } from 'vitest';
import { convertBase64 } from './base64';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  direction: 'encode',
  urlSafe: false,
  ...overrides,
});

describe('convertBase64', () => {
  test('encodes ASCII with standard alphabet and padding', () => {
    const result = convertBase64('hello', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('aGVsbG8=');
  });

  test('round-trips Unicode through UTF-8 bytes', () => {
    const encoded = convertBase64('héllo ✓ 😀', opts());
    expect(encoded.status).toBe('ok');
    if (encoded.status !== 'ok') return;
    const decoded = convertBase64(encoded.output, opts({ direction: 'decode' }));
    expect(decoded.status).toBe('ok');
    if (decoded.status !== 'ok') return;
    expect(decoded.output).toBe('héllo ✓ 😀');
  });

  test('rejects an unpaired surrogate instead of emitting replacement characters', () => {
    const result = convertBase64('a\uD800b', opts());
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/unpaired surrogate/i);
  });

  test('urlSafe encoding uses - and _ and drops padding', () => {
    const result = convertBase64('?????>', opts({ urlSafe: true }));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('-');
    expect(result.output).toContain('_');
    expect(result.output).not.toContain('+');
    expect(result.output).not.toContain('/');
    expect(result.output).not.toContain('=');
  });

  test('rejects invalid Base64 characters on decode', () => {
    expect(convertBase64('!!!', opts({ direction: 'decode' })).status).toBe(
      'error',
    );
  });

  test('rejects bytes that are not valid UTF-8 on decode', () => {
    expect(convertBase64('//79', opts({ direction: 'decode' })).status).toBe(
      'error',
    );
  });

  test('round-trips large multi-chunk payload across 0x8000 boundary', () => {
    const large = 'Hello UTF-8 😀 '.repeat(8000);
    const encoded = convertBase64(large, opts());
    expect(encoded.status).toBe('ok');
    if (encoded.status !== 'ok') return;
    const decoded = convertBase64(encoded.output, opts({ direction: 'decode' }));
    expect(decoded).toEqual({ status: 'ok', output: large });
  });
});
