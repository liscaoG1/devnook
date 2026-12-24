import { afterEach, describe, expect, test, vi } from 'vitest';
import jwtTool, { inspectJwt } from './jwt-inspector';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  secret: '',
  nowSeconds: 1000,
  ...overrides,
});

const b64url = (value: string | object): string => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const makeToken = (header: object, payload: object): string =>
  `${b64url(header)}.${b64url(payload)}.${b64url('signature')}`;

const signHs256 = async (data: string, secret: string): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(data),
  );
  let binary = '';
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const outputOf = async (
  token: string,
  overrides: Partial<ToolOptions> = {},
): Promise<string> => {
  const result = await inspectJwt(token, opts(overrides));
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('inspectJwt', () => {
  test('decodes a token with a future exp as Valid and warns', async () => {
    const token = makeToken({ alg: 'none', typ: 'JWT' }, { sub: 'a', exp: 2000 });
    const out = await outputOf(token);
    expect(out).toContain('Header:');
    expect(out).toContain('Claims:');
    expect(out).toContain('Valid');
    expect(out).toContain('not automatically trusted');
  });

  test('reports an expired token', async () => {
    const token = makeToken({ alg: 'none' }, { sub: 'a', exp: 500 });
    expect(await outputOf(token)).toContain('EXPIRED');
  });

  test('treats exp equal to now as expired', async () => {
    const token = makeToken({ alg: 'none' }, { sub: 'a', exp: 1000 });
    expect(await outputOf(token)).toContain('EXPIRED 0s ago');
  });

  test('reports a future nbf as not yet valid', async () => {
    const token = makeToken({ alg: 'none' }, { sub: 'a', nbf: 2000 });
    expect(await outputOf(token)).toContain('Not yet valid');
  });

  test('flags a string-valued exp', async () => {
    const token = makeToken({ alg: 'none' }, { sub: 'a', exp: '123' });
    expect(await outputOf(token)).toMatch(/exp is not a number/);
  });

  test('errors on a token with two segments', async () => {
    const result = await inspectJwt('abc.def', opts());
    expect(result.status).toBe('error');
  });

  test('verifies a valid HS256 signature when the secret is supplied', async () => {
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = { sub: 'a', exp: 2000 };
    const signingInput = `${b64url(header)}.${b64url(payload)}`;
    const token = `${signingInput}.${await signHs256(signingInput, 's3cr3t')}`;
    expect(await outputOf(token, { secret: 's3cr3t' })).toContain(
      'Signature: VALID',
    );
  });

  test('reports an invalid HS256 signature for a wrong secret', async () => {
    const header = { alg: 'HS256' };
    const payload = { sub: 'a' };
    const signingInput = `${b64url(header)}.${b64url(payload)}`;
    const token = `${signingInput}.${await signHs256(signingInput, 's3cr3t')}`;
    expect(await outputOf(token, { secret: 'wrong' })).toContain(
      'Signature: INVALID',
    );
  });

  test('explains when a non-PEM/non-JWK key is given for RS256', async () => {
    const token = makeToken({ alg: 'RS256' }, { sub: 'a', exp: 2000 });
    expect(await outputOf(token, { secret: 'x' })).toContain(
      'requires a PEM SPKI or JWK public key',
    );
  });

  test('verifies RS256 signatures with JWK and SPKI PEM public keys', async () => {
    const pair = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    );
    const header = { alg: 'RS256', typ: 'JWT' };
    const payload = { sub: 'rsa-user', exp: 2000 };
    const signingInput = `${b64url(header)}.${b64url(payload)}`;
    const sig = await crypto.subtle.sign(
      { name: 'RSASSA-PKCS1-v1_5' },
      pair.privateKey,
      new TextEncoder().encode(signingInput),
    );
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const token = `${signingInput}.${sigB64}`;

    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey));
    expect(await outputOf(token, { secret: jwk })).toContain('Signature: VALID (RS256)');

    const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
    const pemBody = btoa(String.fromCharCode(...spki)).match(/.{1,64}/g)?.join('\n') ?? '';
    const pem = `-----BEGIN PUBLIC KEY-----\n${pemBody}\n-----END PUBLIC KEY-----`;
    expect(await outputOf(token, { secret: pem })).toContain('Signature: VALID (RS256)');

    const tampered = `${b64url(header)}.${b64url({ ...payload, sub: 'evil' })}.${sigB64}`;
    expect(await outputOf(tampered, { secret: pem })).toContain('Signature: INVALID (RS256)');
  });

  test('verifies PS256 signatures with JWK public key', async () => {
    const pair = await crypto.subtle.generateKey(
      {
        name: 'RSA-PSS',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    );
    const header = { alg: 'PS256', typ: 'JWT' };
    const payload = { sub: 'pss-user', exp: 2000 };
    const signingInput = `${b64url(header)}.${b64url(payload)}`;
    const sig = await crypto.subtle.sign(
      { name: 'RSA-PSS', saltLength: 32 },
      pair.privateKey,
      new TextEncoder().encode(signingInput),
    );
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const token = `${signingInput}.${sigB64}`;
    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey));
    expect(await outputOf(token, { secret: jwk })).toContain('Signature: VALID (PS256)');
  });

  test('verifies ES256 signatures with JWK and rejects malformed length', async () => {
    const pair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    );
    const header = { alg: 'ES256', typ: 'JWT' };
    const payload = { sub: 'ec-user', exp: 2000 };
    const signingInput = `${b64url(header)}.${b64url(payload)}`;
    const sig = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.privateKey,
      new TextEncoder().encode(signingInput),
    );
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const token = `${signingInput}.${sigB64}`;
    const jwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey));
    expect(await outputOf(token, { secret: jwk })).toContain('Signature: VALID (ES256)');

    const badSigToken = `${signingInput}.${b64url('short')}`;
    expect(await outputOf(badSigToken, { secret: jwk })).toContain('Signature: INVALID');
  });

  test('rejects PRIVATE KEY PEM blocks with a clear message', async () => {
    const token = makeToken({ alg: 'RS256' }, { sub: 'a', exp: 2000 });
    const privPem = '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----';
    expect(await outputOf(token, { secret: privPem })).toContain('PUBLIC KEY');
  });

  describe('nowSeconds dynamic evaluation', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test('uses current Date.now() when nowSeconds is blank default and respects explicit 0', async () => {
      const nowOption = jwtTool.options.find((o) => o.key === 'nowSeconds');
      expect(nowOption?.kind).toBe('text');
      expect(nowOption?.default).toBe('');

      vi.useFakeTimers();
      vi.setSystemTime(new Date(2_500_000)); // 2500s
      const token = makeToken({ alg: 'none' }, { sub: 'a', exp: 2000 });

      const blankRes = await inspectJwt(token, { secret: '', nowSeconds: '' });
      expect(blankRes.status).toBe('ok');
      if (blankRes.status === 'ok') {
        expect(blankRes.output).toContain('EXPIRED 500s ago');
      }

      const zeroRes = await inspectJwt(token, { secret: '', nowSeconds: 0 });
      expect(zeroRes.status).toBe('ok');
      if (zeroRes.status === 'ok') {
        expect(zeroRes.output).toContain('Valid, expires in 2000s');
      }
    });
  });
});
