import type { ToolModule, ToolOptions, TransformResult } from './types';

const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
type Algorithm = (typeof ALGORITHMS)[number];

function isAlgorithm(value: string): value is Algorithm {
  return (ALGORITHMS as readonly string[]).includes(value);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function hashInput(
  input: string,
  options: ToolOptions,
): Promise<TransformResult> {
  const algorithm = String(options.algorithm ?? 'SHA-256');
  if (!isAlgorithm(algorithm)) {
    return {
      status: 'error',
      error: { message: `Unsupported algorithm "${algorithm}"` },
    };
  }
  const encoding = String(options.encoding ?? 'hex');
  const secret = String(options.secret ?? '');
  const data = new TextEncoder().encode(input);

  let digest: Uint8Array;
  let label: string = algorithm;
  try {
    if (secret !== '') {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        { name: 'HMAC', hash: algorithm },
        false,
        ['sign'],
      );
      digest = new Uint8Array(
        await crypto.subtle.sign('HMAC', key, data),
      );
      label = `HMAC-${algorithm}`;
    } else {
      digest = new Uint8Array(
        await crypto.subtle.digest(algorithm, data),
      );
    }
  } catch (error) {
    return {
      status: 'error',
      error: {
        message:
          error instanceof Error ? error.message : 'Hashing is unavailable',
      },
    };
  }

  const encoded =
    encoding === 'base64' ? bytesToBase64(digest) : bytesToHex(digest);
  return { status: 'ok', output: `${label}: ${encoded}` };
}

const tool: ToolModule = {
  id: 'hash-generator',
  name: 'Hash & HMAC Generator',
  category: 'Encode & inspect',
  description:
    'Generate SHA-1/SHA-256/SHA-384/SHA-512 hashes and HMACs locally.',
  keywords: ['hash', 'hmac', 'sha', 'sha256', 'digest'],
  sample: 'hello',
  outputExtension: '.txt',
  options: [
    {
      key: 'algorithm',
      label: 'Algorithm',
      kind: 'select',
      choices: ALGORITHMS.map((value) => ({ value, label: value })),
      default: 'SHA-256',
    },
    {
      key: 'secret',
      label: 'HMAC secret (empty = plain hash)',
      kind: 'text',
      default: '',
    },
    {
      key: 'encoding',
      label: 'Output encoding',
      kind: 'select',
      choices: [
        { value: 'hex', label: 'Hex' },
        { value: 'base64', label: 'Base64' },
      ],
      default: 'hex',
    },
  ],
  transform: hashInput,
};

export default tool;
