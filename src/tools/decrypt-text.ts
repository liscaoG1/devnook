import type { ToolModule, ToolOptions, TransformResult } from './types';
import { ENCRYPTED_PREFIX, PBKDF2_ITERATIONS, SALT_BYTES, IV_BYTES } from './encrypt-text';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

// 16-byte auth tag appended by AES-GCM is part of the ciphertext length.
const MIN_PAYLOAD_BYTES = SALT_BYTES + IV_BYTES + 16;

function base64ToBytes(base64: string): Uint8Array {
  // Tolerate whitespace wrapping and missing padding.
  const cleaned = base64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new Error('invalid base64');
  }
  const unpadded = cleaned.replace(/=+$/, '');
  if (unpadded.length % 4 === 1) throw new Error('invalid base64 length');
  const padded = unpadded + '='.repeat((4 - (unpadded.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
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

export async function decryptText(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  if (input.trim() === '') return fail('Input is empty');
  const password = String(options.password ?? '');
  if (password === '') return fail('A password is required to decrypt');

  const text = input.trim();
  if (!text.startsWith(ENCRYPTED_PREFIX)) {
    return fail(
      'Not a JELLY1 encrypted message: missing the JELLY1: prefix produced by Encrypt Text',
    );
  }

  let payload: Uint8Array;
  try {
    payload = base64ToBytes(text.slice(ENCRYPTED_PREFIX.length));
  } catch {
    return fail('Invalid encrypted text: payload is not valid base64');
  }
  if (payload.length < MIN_PAYLOAD_BYTES) {
    return fail(
      'Invalid encrypted text: payload is too short or truncated (expected salt, IV, and ciphertext)',
    );
  }

  const salt = payload.subarray(0, SALT_BYTES);
  const iv = payload.subarray(SALT_BYTES, SALT_BYTES + IV_BYTES);
  const ciphertext = payload.subarray(SALT_BYTES + IV_BYTES);

  let plaintext: ArrayBuffer;
  try {
    const key = await deriveKey(password, salt);
    plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
  } catch {
    // Wrong password and tampered ciphertext are indistinguishable here;
    // never surface partial plaintext.
    return fail(
      'Decryption failed: wrong password or corrupted/tampered ciphertext',
    );
  }

  try {
    const output = new TextDecoder('utf-8', { fatal: true }).decode(plaintext);
    return { status: 'ok', output };
  } catch {
    return fail('Decryption failed: plaintext is not valid UTF-8');
  }
}

const tool: ToolModule = {
  id: 'decrypt-text',
  name: 'Decrypt Text',
  category: 'Encode & inspect',
  description:
    'Decrypt a JELLY1: string produced by Encrypt Text using AES-GCM-256 with a PBKDF2-SHA256-derived key. For convenience only — not suitable for secrets-at-rest; keep real secrets in a proper secrets manager.',
  keywords: ['decrypt', 'aes-gcm', 'aes', 'password', 'pbkdf2', 'cipher', 'jelly1'],
  // Ciphertext of the Encrypt Text sample sentence under the default
  // password ('change-me'); see decrypt-text.test.ts.
  sample:
    'JELLY1:6TAcDe5fSuZVoyu0cQBc6TXjqv+Sd0xMSeHbqxlwnRL1NVwQhn97KGDnVvtqz3QGAyFHgikgYoEviE30mxTM+vepNOxUABPB',
  outputExtension: '.txt',
  options: [
    { key: 'password', label: 'Password', kind: 'text', default: 'change-me' },
  ],
  transform: decryptText,
};

export default tool;
