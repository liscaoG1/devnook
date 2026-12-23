import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export const KEY_TYPES = ['rsa2048', 'rsa4096', 'ed25519', 'ecdsa'] as const;
export type KeyType = (typeof KEY_TYPES)[number];

function isKeyType(value: string): value is KeyType {
  return (KEY_TYPES as readonly string[]).includes(value);
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function toPem(label: string, der: ArrayBuffer): string {
  const base64 = bytesToBase64(new Uint8Array(der));
  const lines = base64.match(/.{1,64}/g) ?? [];
  return [
    `-----BEGIN ${label}-----`,
    ...lines,
    `-----END ${label}-----`,
  ].join('\n');
}

function generationParams(type: KeyType): {
  algorithm: AlgorithmIdentifier;
  usages: KeyUsage[];
} {
  switch (type) {
    case 'rsa2048':
    case 'rsa4096':
      return {
        algorithm: {
          name: 'RSA-PSS',
          modulusLength: type === 'rsa4096' ? 4096 : 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: 'SHA-256',
        } as RsaHashedKeyGenParams,
        usages: ['sign', 'verify'],
      };
    case 'ecdsa':
      return {
        algorithm: {
          name: 'ECDSA',
          namedCurve: 'P-256',
          hash: 'SHA-256',
        } as EcKeyGenParams,
        usages: ['sign', 'verify'],
      };
    case 'ed25519':
      return {
        // Ed25519 support varies by browser/runtime; failures are caught
        // below and reported as an unsupported-algorithm error.
        algorithm: { name: 'Ed25519' } as AlgorithmIdentifier,
        usages: ['sign', 'verify'],
      };
  }
}

export async function generateKeyPair(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  if (input.trim() === '') return fail('Input is empty');

  const type = String(options.type ?? 'rsa2048');
  if (!isKeyType(type)) {
    return fail(
      `Unsupported key type "${type}"; choose rsa2048, rsa4096, ed25519, or ecdsa`,
    );
  }

  try {
    const { algorithm, usages } = generationParams(type);
    const keyPair = (await crypto.subtle.generateKey(
      algorithm,
      true,
      usages,
    )) as CryptoKeyPair;
    const publicDer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const privateDer = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
    return {
      status: 'ok',
      output: [
        toPem('PUBLIC KEY', publicDer),
        '',
        toPem('PRIVATE KEY', privateDer),
      ].join('\n'),
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return fail(
      `Failed to generate a ${type} key pair: ${detail}. This algorithm may be unsupported in this browser or environment.`,
    );
  }
}

const tool: ToolModule = {
  id: 'key-pair-generator',
  name: 'Key Pair Generator',
  category: 'Encode & inspect',
  description:
    'Generate an RSA, ECDSA, or Ed25519 key pair locally with WebCrypto and export PUBLIC KEY / PRIVATE KEY (spki/pkcs8 PEM) blocks for signing. For convenience and testing only — not a substitute for secure key management; store private keys securely, not as secrets-at-rest in plain text.',
  keywords: ['key pair', 'rsa', 'ecdsa', 'ed25519', 'pem', 'public key', 'private key', 'ssh'],
  sample: 'generate a key pair for signing',
  outputExtension: '.pem',
  options: [
    {
      key: 'type',
      label: 'Key type',
      kind: 'select',
      choices: [
        { value: 'rsa2048', label: 'RSA 2048 (PSS, SHA-256)' },
        { value: 'rsa4096', label: 'RSA 4096 (PSS, SHA-256)' },
        { value: 'ed25519', label: 'Ed25519' },
        { value: 'ecdsa', label: 'ECDSA P-256 (SHA-256)' },
      ],
      default: 'rsa2048',
    },
  ],
  transform: generateKeyPair,
};

export default tool;
