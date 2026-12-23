import { describe, expect, test } from 'vitest';
import tool, { encryptText } from './encrypt-text';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

async function ok(input: string, options: ToolOptions): Promise<string> {
  const result = await encryptText(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

describe('encryptText', () => {
  test('output has JELLY1: prefix and base64 salt||iv||ciphertext payload', async () => {
    const output = await ok('hello', { password: 'pw' });
    expect(output.startsWith('JELLY1:')).toBe(true);
    const payload = output.slice('JELLY1:'.length);
    // Not base64url: standard base64 alphabet only.
    expect(payload).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    const bytes = Buffer.from(payload, 'base64');
    // 16-byte salt + 12-byte IV + 5-byte plaintext + 16-byte GCM tag.
    expect(bytes.length).toBe(16 + 12 + 5 + 16);
  });

  test('ciphertext length tracks utf-8 plaintext length', async () => {
    const output = await ok('héllo', { password: 'pw' });
    const bytes = Buffer.from(output.slice('JELLY1:'.length), 'base64');
    // 'héllo' is 6 utf-8 bytes.
    expect(bytes.length).toBe(16 + 12 + 6 + 16);
  });

  test('random salt and IV make repeated encryptions differ', async () => {
    const a = await ok('same text', { password: 'pw' });
    const b = await ok('same text', { password: 'pw' });
    expect(a).not.toBe(b);
    expect(a.startsWith('JELLY1:')).toBe(true);
    expect(b.startsWith('JELLY1:')).toBe(true);
  });

  test('preserves leading/trailing whitespace of a non-empty plaintext', async () => {
    const output = await ok('  spaced  ', { password: 'pw' });
    expect(output.startsWith('JELLY1:')).toBe(true);
    const bytes = Buffer.from(output.slice('JELLY1:'.length), 'base64');
    expect(bytes.length).toBe(16 + 12 + 10 + 16);
  });

  test('errors on empty input', async () => {
    const result = await encryptText('   ', { password: 'pw' });
    expect(result).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect((await encryptText('', { password: 'pw' })).status).toBe('error');
  });

  test('errors when password is empty or missing', async () => {
    const empty = await encryptText('hello', { password: '' });
    expect(empty.status).toBe('error');
    if (empty.status === 'error') expect(empty.error.message).toMatch(/password/i);

    const missing = await encryptText('hello', {});
    expect(missing.status).toBe('error');
    if (missing.status === 'error') {
      expect(missing.error.message).toMatch(/password/i);
    }
  });
});

describe('encrypt-text tool metadata', () => {
  test('identity, category, options, sample, and convenience disclaimer', () => {
    expect(tool.id).toBe('encrypt-text');
    expect(tool.name).toBe('Encrypt Text');
    expect(tool.category).toBe('Encode & inspect');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.description).toMatch(/convenience/i);
    expect(tool.description).toMatch(/not[^.]*secrets-at-rest|not[^.]*secrets at rest/i);
    const password = tool.options.find((o) => o.key === 'password');
    expect(password?.kind).toBe('text');
    expect(defaultOptions(tool).password).toBe('change-me');
    expect(tool.sample.trim()).not.toBe('');
  });

  test('sample produces output with default options', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output.startsWith('JELLY1:')).toBe(true);
  });
});
