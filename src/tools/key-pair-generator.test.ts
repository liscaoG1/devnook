import { describe, expect, test } from 'vitest';
import tool, { generateKeyPair } from './key-pair-generator';
import { defaultOptions } from './types';

async function ok(type: string): Promise<string> {
  const result = await generateKeyPair('generate a key pair', { type });
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

function pemBlock(output: string, label: string): string {
  const match = output.match(
    new RegExp(`-----BEGIN ${label}-----([\\s\\S]*?)-----END ${label}-----`),
  );
  expect(match, `PEM block ${label} present`).not.toBeNull();
  return match ? match[1] : '';
}

describe('generateKeyPair', () => {
  test('rsa2048 emits PUBLIC KEY and PRIVATE KEY PEM blocks with 64-char lines', async () => {
    const output = await ok('rsa2048');
    expect(output).toContain('-----BEGIN PUBLIC KEY-----');
    expect(output).toContain('-----END PUBLIC KEY-----');
    expect(output).toContain('-----BEGIN PRIVATE KEY-----');
    expect(output).toContain('-----END PRIVATE KEY-----');
    for (const label of ['PUBLIC KEY', 'PRIVATE KEY']) {
      const body = pemBlock(output, label).trim();
      expect(body).not.toBe('');
      for (const line of body.split('\n')) {
        expect(line.length).toBeLessThanOrEqual(64);
        expect(line).toMatch(/^[A-Za-z0-9+/=]+$/);
      }
      // DER bytes are decodable base64.
      expect(Buffer.from(body.replace(/\n/g, ''), 'base64').length).toBeGreaterThan(0);
    }
    expect(pemBlock(output, 'PUBLIC KEY')).not.toBe(pemBlock(output, 'PRIVATE KEY'));
  });

  test('ecdsa emits PEM blocks and the keys import and sign/verify', async () => {
    const output = await ok('ecdsa');
    expect(output).toContain('-----BEGIN PUBLIC KEY-----');
    expect(output).toContain('-----BEGIN PRIVATE KEY-----');

    const pubDer = Buffer.from(
      pemBlock(output, 'PUBLIC KEY').replace(/\s/g, ''),
      'base64',
    );
    const privDer = Buffer.from(
      pemBlock(output, 'PRIVATE KEY').replace(/\s/g, ''),
      'base64',
    );
    const algorithm: EcKeyGenParams = {
      name: 'ECDSA',
      namedCurve: 'P-256',
    };
    const pub = await crypto.subtle.importKey(
      'spki',
      new Uint8Array(pubDer),
      algorithm,
      true,
      ['verify'],
    );
    const priv = await crypto.subtle.importKey(
      'pkcs8',
      new Uint8Array(privDer),
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign'],
    );
    const sig = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      priv,
      new TextEncoder().encode('devnook probe'),
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pub,
      sig,
      new TextEncoder().encode('devnook probe'),
    );
    expect(valid).toBe(true);
  });

  test('two runs produce different key pairs', async () => {
    const a = await ok('ecdsa');
    const b = await ok('ecdsa');
    expect(a).not.toBe(b);
    expect(pemBlock(a, 'PRIVATE KEY')).not.toBe(pemBlock(b, 'PRIVATE KEY'));
  });

  test('errors on empty input', async () => {
    expect(await generateKeyPair('   ', { type: 'ecdsa' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors on an unsupported key type', async () => {
    const result = await generateKeyPair('generate', { type: 'dsa1024' });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toMatch(/unsupported/i);
      expect(result.error.message).toContain('dsa1024');
    }
  });
});

describe('key-pair-generator tool metadata', () => {
  test('identity, category, type options, and disclaimer', () => {
    expect(tool.id).toBe('key-pair-generator');
    expect(tool.name).toBe('Key Pair Generator');
    expect(tool.category).toBe('Encode & inspect');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.description).toMatch(/convenience/i);
    const spec = tool.options.find((o) => o.key === 'type');
    expect(spec?.kind).toBe('select');
    if (spec?.kind === 'select') {
      expect(spec.choices.map((c) => c.value)).toEqual([
        'rsa2048',
        'rsa4096',
        'ed25519',
        'ecdsa',
      ]);
      expect(spec.default).toBe('rsa2048');
    }
    expect(tool.sample.trim()).not.toBe('');
  });

  test('sample produces output with default options', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('-----BEGIN PUBLIC KEY-----');
      expect(result.output).toContain('-----BEGIN PRIVATE KEY-----');
    }
  });
});
