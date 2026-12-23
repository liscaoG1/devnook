import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export const ENCRYPTED_PREFIX = 'JELLY1:';
export const PBKDF2_ITERATIONS = 210000;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;

/** Standard (padded) base64, following the loop pattern in jwt-generator. */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  if (input.trim() === '') return fail('Input is empty');
  const password = String(options.password ?? '');
  if (password === '') return fail('A password is required to encrypt');

  try {
    const salt = new Uint8Array(SALT_BYTES);
    crypto.getRandomValues(salt);
    const iv = new Uint8Array(IV_BYTES);
    crypto.getRandomValues(iv);

    const key = await deriveKey(password, salt);
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        new TextEncoder().encode(input),
      ),
    );

    const payload = new Uint8Array(salt.length + iv.length + ciphertext.length);
    payload.set(salt, 0);
    payload.set(iv, salt.length);
    payload.set(ciphertext, salt.length + iv.length);

    return { status: 'ok', output: `${ENCRYPTED_PREFIX}${bytesToBase64(payload)}` };
  } catch {
    return fail('Encryption failed (WebCrypto unavailable in this browser)');
  }
}

const tool: ToolModule = {
  id: 'encrypt-text',
  name: 'Encrypt Text',
  category: 'Encode & inspect',
  description:
    'Encrypt text to a JELLY1: string using AES-GCM-256 with a PBKDF2-SHA256-derived key (210,000 iterations; random salt and IV). For convenience only — not suitable for secrets-at-rest; keep real secrets in a proper secrets manager.',
  keywords: ['encrypt', 'aes-gcm', 'aes', 'password', 'pbkdf2', 'cipher', 'jelly1'],
  sample: 'Meet me at the park at noon.',
  outputExtension: '.txt',
  options: [
    { key: 'password', label: 'Password', kind: 'text', default: 'change-me' },
  ],
  transform: encryptText,
};

export default tool;
