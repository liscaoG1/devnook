import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlJson(value: unknown): string {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));
}

export async function signJwt(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  if (input.trim() === '') return fail('Input is empty');
  const secret = String(options.secret ?? '');
  if (secret === '') return fail('A secret is required to sign');

  let payload: unknown;
  try {
    payload = JSON.parse(input);
  } catch {
    return fail('Payload is not valid JSON');
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return fail('Payload must be a JSON object');
  }

  const headerText = String(options.header ?? '').trim();
  let header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' };
  if (headerText !== '') {
    try {
      const parsed: unknown = JSON.parse(headerText);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return fail('Header must be a JSON object');
      }
      header = parsed as Record<string, unknown>;
      if (header.alg !== undefined && header.alg !== 'HS256') {
        return fail('Only HS256 signing is supported');
      }
      header.alg = 'HS256';
    } catch {
      return fail('Header is not valid JSON');
    }
  }

  const signingInput = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
  try {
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
      new TextEncoder().encode(signingInput),
    );
    return {
      status: 'ok',
      output: `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`,
    };
  } catch {
    return fail('Signing failed in this browser (WebCrypto unavailable)');
  }
}

const tool: ToolModule = {
  id: 'jwt-generator',
  name: 'JWT Generator',
  category: 'Encode & inspect',
  description: 'Sign a JWT with HS256 from a payload and secret.',
  keywords: ['jwt', 'sign', 'token', 'hs256', 'hmac'],
  sample: '{"sub":"1234567890","name":"Ada"}',
  outputExtension: '.txt',
  options: [
    { key: 'secret', label: 'Secret', kind: 'text', default: 'change-me' },
    { key: 'header', label: 'Header JSON (optional)', kind: 'text', default: '' },
  ],
  transform: signJwt,
};

export default tool;
