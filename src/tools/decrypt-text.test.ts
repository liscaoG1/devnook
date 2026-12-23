import { describe, expect, test } from 'vitest';
import tool, { decryptText } from './decrypt-text';
import { encryptText } from './encrypt-text';
import { defaultOptions } from './types';

async function encrypted(plaintext: string, password: string): Promise<string> {
  const result = await encryptText(plaintext, { password });
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

async function decrypted(ciphertext: string, password: string): Promise<string> {
  const result = await decryptText(ciphertext, { password });
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

async function errorMessage(
  ciphertext: string,
  password: string,
): Promise<string> {
  const result = await decryptText(ciphertext, { password });
  expect(result.status).toBe('error');
  return result.status === 'error' ? result.error.message : '';
}

describe('decryptText', () => {
  test('round-trips a sentence through encrypt-text', async () => {
    const cipher = await encrypted('Meet me at the park at noon.', 'pw-123');
    expect(await decrypted(cipher, 'pw-123')).toBe('Meet me at the park at noon.');
  });

  test('round-trips unicode and multiline plaintext exactly', async () => {
    const plaintext = 'héllo 🔐\nsecond line  \nthird';
    const cipher = await encrypted(plaintext, 's3cret');
    expect(await decrypted(cipher, 's3cret')).toBe(plaintext);
  });

  test('tolerates surrounding whitespace/newlines around the ciphertext', async () => {
    const cipher = await encrypted('hello', 'pw');
    expect(await decrypted(`\n  ${cipher}  \n`, 'pw')).toBe('hello');
  });

  test('wrong password yields a clean error with no partial plaintext', async () => {
    const cipher = await encrypted('top secret sentence', 'right');
    const result = await decryptText(cipher, { password: 'wrong' });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toMatch(/decrypt|wrong password|corrupt/i);
    }
    expect(JSON.stringify(result)).not.toContain('top secret');
  });

  test('tampered ciphertext yields a clean error', async () => {
    const cipher = await encrypted('tamper-evident message', 'pw');
    const payload = cipher.slice('JELLY1:'.length);
    // Flip a character well inside the ciphertext region, keeping valid base64.
    const idx = 40;
    const replacement = payload[idx] === 'A' ? 'B' : 'A';
    const tampered = `JELLY1:${payload.slice(0, idx)}${replacement}${payload.slice(idx + 1)}`;
    expect(tampered).not.toBe(cipher);
    const result = await decryptText(tampered, { password: 'pw' });
    expect(result.status).toBe('error');
    expect(JSON.stringify(result)).not.toContain('tamper-evident');
  });

  test('errors on empty input', async () => {
    expect(await decryptText('   ', { password: 'pw' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors when password is empty or missing', async () => {
    const cipher = await encrypted('hello', 'pw');
    expect((await decryptText(cipher, { password: '' })).status).toBe('error');
    expect((await decryptText(cipher, {})).status).toBe('error');
    expect(await errorMessage(cipher, '')).toMatch(/password/i);
  });

  test('errors when the JELLY1: prefix is missing', async () => {
    const cipher = await encrypted('hello', 'pw');
    const stripped = cipher.slice('JELLY1:'.length);
    expect((await decryptText(stripped, { password: 'pw' })).status).toBe('error');
    expect((await decryptText('hello', { password: 'pw' })).status).toBe('error');
    expect(await errorMessage('hello', 'pw')).toMatch(/JELLY1/i);
  });

  test('errors on malformed base64 and truncated payloads', async () => {
    expect(
      (await decryptText('JELLY1:!!!not-base64!!!', { password: 'pw' })).status,
    ).toBe('error');
    const short = `JELLY1:${Buffer.from('short').toString('base64')}`;
    expect((await decryptText(short, { password: 'pw' })).status).toBe('error');
    expect((await decryptText('JELLY1:', { password: 'pw' })).status).toBe('error');
  });
});

describe('decrypt-text tool metadata', () => {
  test('identity, category, options, sample, and convenience disclaimer', () => {
    expect(tool.id).toBe('decrypt-text');
    expect(tool.name).toBe('Decrypt Text');
    expect(tool.category).toBe('Encode & inspect');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.description).toMatch(/convenience/i);
    expect(tool.description).toMatch(/not[^.]*secrets-at-rest|not[^.]*secrets at rest/i);
    const password = tool.options.find((o) => o.key === 'password');
    expect(password?.kind).toBe('text');
    expect(defaultOptions(tool).password).toBe('change-me');
    expect(tool.sample.trim()).not.toBe('');
  });

  test('sample decrypts with the default password option', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output.trim()).not.toBe('');
  });
});
