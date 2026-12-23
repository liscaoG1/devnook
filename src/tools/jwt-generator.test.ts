import { describe, expect, test } from 'vitest';
import { signJwt } from './jwt-generator';

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('signJwt', () => {
  test('signs HS256 and the signature verifies independently', async () => {
    const result = await signJwt('{"sub":"123","name":"Ada"}', {
      secret: 's3cret',
      header: '',
    });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const [h, p, s] = result.output.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))).toEqual({
      alg: 'HS256',
      typ: 'JWT',
    });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString('utf8'))).toEqual({
      sub: '123',
      name: 'Ada',
    });
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode('s3cret'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sig = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(`${h}.${p}`),
    );
    expect(s).toBe(b64url(new Uint8Array(sig)));
  });

  test('custom header is honored', async () => {
    const result = await signJwt('{}', {
      secret: 'x',
      header: '{"alg":"HS256","kid":"k1"}',
    });
    if (result.status === 'ok') {
      const h = result.output.split('.')[0];
      expect(JSON.parse(Buffer.from(h, 'base64url').toString('utf8'))).toMatchObject({
        kid: 'k1',
      });
    }
  });

  test('errors: bad payload, non-object payload, missing secret, bad header', async () => {
    expect((await signJwt('{bad', { secret: 'x' })).status).toBe('error');
    expect((await signJwt('[1,2]', { secret: 'x' })).status).toBe('error');
    expect((await signJwt('{}', { secret: '' })).status).toBe('error');
    expect((await signJwt('{}', { secret: 'x', header: '{bad' })).status).toBe('error');
    expect((await signJwt('  ', { secret: 'x' })).status).toBe('error');
  });
});
