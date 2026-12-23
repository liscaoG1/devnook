import { MAX_HASH_BYTES, checkSize, type GuardResult } from './guards';

export const DIGEST_ALGORITHMS = ['SHA-256', 'SHA-384', 'SHA-512'] as const;

export type DigestAlgorithm = (typeof DIGEST_ALGORITHMS)[number];

export type DigestSet = Record<DigestAlgorithm, string>;

export type ExpectedHashMatch =
  | { status: 'empty' }
  | { status: 'match'; algorithm: DigestAlgorithm }
  | { status: 'mismatch'; expectedLength: number; likelyAlgorithms: DigestAlgorithm[] };

const HEX_DIGITS = '0123456789abcdef';

/** Hex digest lengths for each supported algorithm. */
export const DIGEST_HEX_LENGTHS: Record<DigestAlgorithm, number> = {
  'SHA-256': 64,
  'SHA-384': 96,
  'SHA-512': 128,
};

/** Checks a file byte length against the shared hashing limit. */
export function checkHashFileSize(bytes: number): GuardResult {
  return checkSize(bytes, MAX_HASH_BYTES, 'The file');
}

/** Encodes bytes as lowercase hexadecimal. */
export function hexEncode(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index] ?? 0;
    output += HEX_DIGITS[(byte >> 4) & 0x0f] ?? '0';
    output += HEX_DIGITS[byte & 0x0f] ?? '0';
  }
  return output;
}

/** Trims, removes internal whitespace and lowercases an expected hash. */
export function normalizeExpectedHash(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase();
}

/**
 * Compares an expected hash with computed digests. Never throws: unknown
 * characters simply mismatch, and uncomputed (empty) digests never match a
 * non-empty expected value.
 */
export function matchExpectedHash(
  expected: string,
  digests: DigestSet,
): ExpectedHashMatch {
  const normalized = normalizeExpectedHash(expected);
  if (normalized === '') return { status: 'empty' };

  for (const algorithm of DIGEST_ALGORITHMS) {
    const digest = digests[algorithm];
    if (typeof digest === 'string' && digest !== '' && digest.toLowerCase() === normalized) {
      return { status: 'match', algorithm };
    }
  }

  const expectedLength = normalized.length;
  const likelyAlgorithms = DIGEST_ALGORITHMS.filter(
    (algorithm) => DIGEST_HEX_LENGTHS[algorithm] === expectedLength,
  );

  return { status: 'mismatch', expectedLength, likelyAlgorithms };
}

function requireSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto is unavailable in this browser.');
  }
  return subtle;
}

async function digestToHex(
  subtle: SubtleCrypto,
  algorithm: DigestAlgorithm,
  bytes: Uint8Array,
): Promise<string> {
  const digest = await subtle.digest(algorithm, bytes as unknown as BufferSource);
  return hexEncode(new Uint8Array(digest));
}

/** Computes only the SHA-256 hex digest locally with Web Crypto. */
export async function computeSha256(bytes: Uint8Array): Promise<string> {
  return digestToHex(requireSubtle(), 'SHA-256', bytes);
}

/**
 * Computes SHA-256, SHA-384 and SHA-512 hex digests with Web Crypto. The bytes
 * are processed locally by the browser and never sent anywhere.
 */
export async function computeDigests(bytes: Uint8Array): Promise<DigestSet> {
  const subtle = requireSubtle();
  const [sha256, sha384, sha512] = await Promise.all([
    digestToHex(subtle, 'SHA-256', bytes),
    digestToHex(subtle, 'SHA-384', bytes),
    digestToHex(subtle, 'SHA-512', bytes),
  ]);

  return {
    'SHA-256': sha256,
    'SHA-384': sha384,
    'SHA-512': sha512,
  };
}
