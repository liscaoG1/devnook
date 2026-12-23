import { describe, expect, test } from 'vitest';
import { hashInput } from './hash-generator';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  algorithm: 'SHA-256',
  secret: '',
  encoding: 'hex',
  ...overrides,
});

const digestPart = (output: string): string => output.slice(output.indexOf(': ') + 2);

describe('hashInput', () => {
  test('hashes hello with SHA-256 as hex', async () => {
    const result = await hashInput('hello', opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe(
      'SHA-256: 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
  });

  test('HMAC differs from the plain hash and is deterministic', async () => {
    const plain = await hashInput('hello', opts());
    const first = await hashInput('hello', opts({ secret: 'key' }));
    const second = await hashInput('hello', opts({ secret: 'key' }));
    expect(first.status).toBe('ok');
    expect(second.status).toBe('ok');
    if (first.status !== 'ok' || second.status !== 'ok' || plain.status !== 'ok') {
      return;
    }
    expect(first.output).toContain('HMAC-SHA-256');
    expect(first.output).not.toBe(plain.output);
    expect(first.output).toBe(second.output);
  });

  test('supports base64 digest output', async () => {
    const result = await hashInput('hello', opts({ encoding: 'base64' }));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const digest = digestPart(result.output);
    expect(digest).not.toContain(' ');
    expect(atob(digest)).toHaveLength(32);
  });
});
