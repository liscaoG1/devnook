import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DIGEST_ALGORITHMS,
  computeDigests,
  computeSha256,
  hexEncode,
  matchExpectedHash,
  normalizeExpectedHash,
  type DigestSet,
} from './checksum';

const ABC_SHA256 =
  'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const ABC_SHA384 =
  'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7';
const ABC_SHA512 =
  'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f';

function abcDigests(overrides: Partial<DigestSet> = {}): DigestSet {
  return {
    'SHA-256': ABC_SHA256,
    'SHA-384': ABC_SHA384,
    'SHA-512': ABC_SHA512,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hexEncode', () => {
  it('encodes bytes as lowercase hex', () => {
    expect(hexEncode(new Uint8Array([]))).toBe('');
    expect(hexEncode(new Uint8Array([0x00, 0x0f, 0x10, 0xab, 0xff]))).toBe(
      '000f10abff',
    );
  });
});

describe('normalizeExpectedHash', () => {
  it('removes all whitespace and lowercases, leaving other characters intact', () => {
    expect(normalizeExpectedHash('  BA78 16BF\n8F01\tcfea  ')).toBe(
      'ba7816bf8f01cfea',
    );
    expect(normalizeExpectedHash('ZZ-not-hex!!')).toBe('zz-not-hex!!');
    expect(normalizeExpectedHash('   \n\t ')).toBe('');
  });
});

describe('matchExpectedHash', () => {
  const digests = abcDigests();

  it('matches each algorithm regardless of case or internal whitespace', () => {
    expect(matchExpectedHash(ABC_SHA256, digests)).toEqual({
      status: 'match',
      algorithm: 'SHA-256',
    });
    expect(matchExpectedHash(` ${ABC_SHA384.toUpperCase()} `, digests)).toEqual({
      status: 'match',
      algorithm: 'SHA-384',
    });
    expect(
      matchExpectedHash(ABC_SHA512.slice(0, 64) + '\n' + ABC_SHA512.slice(64), digests),
    ).toEqual({ status: 'match', algorithm: 'SHA-512' });
  });

  it('returns empty for empty or whitespace-only input', () => {
    expect(matchExpectedHash('', digests)).toEqual({ status: 'empty' });
    expect(matchExpectedHash('   \n\t ', digests)).toEqual({ status: 'empty' });
  });

  it('reports mismatches with the expected length and likely algorithms', () => {
    expect(matchExpectedHash('0'.repeat(64), digests)).toEqual({
      status: 'mismatch',
      expectedLength: 64,
      likelyAlgorithms: ['SHA-256'],
    });
    expect(matchExpectedHash('0'.repeat(96), digests)).toEqual({
      status: 'mismatch',
      expectedLength: 96,
      likelyAlgorithms: ['SHA-384'],
    });
    expect(matchExpectedHash('0'.repeat(128), digests)).toEqual({
      status: 'mismatch',
      expectedLength: 128,
      likelyAlgorithms: ['SHA-512'],
    });
    expect(matchExpectedHash('abc', digests)).toEqual({
      status: 'mismatch',
      expectedLength: 3,
      likelyAlgorithms: [],
    });
    expect(matchExpectedHash('0'.repeat(64) + 'abc', digests)).toEqual({
      status: 'mismatch',
      expectedLength: 67,
      likelyAlgorithms: [],
    });
  });

  it('does not match non-hex characters or MD5-length input', () => {
    expect(matchExpectedHash('z'.repeat(64), digests)).toEqual({
      status: 'mismatch',
      expectedLength: 64,
      likelyAlgorithms: ['SHA-256'],
    });
    expect(matchExpectedHash('0'.repeat(32), digests)).toEqual({
      status: 'mismatch',
      expectedLength: 32,
      likelyAlgorithms: [],
    });
  });

  it('does not match when digests have not been computed', () => {
    const notComputed: DigestSet = { 'SHA-256': '', 'SHA-384': '', 'SHA-512': '' };
    expect(matchExpectedHash('', notComputed)).toEqual({ status: 'empty' });
    expect(matchExpectedHash(ABC_SHA256, notComputed)).toEqual({
      status: 'mismatch',
      expectedLength: 64,
      likelyAlgorithms: ['SHA-256'],
    });
    expect(
      matchExpectedHash('0'.repeat(64), { ...notComputed, 'SHA-256': '0'.repeat(64) }),
    ).toEqual({ status: 'match', algorithm: 'SHA-256' });
  });
});

describe('computeDigests', () => {
  it('computes SHA-256, SHA-384 and SHA-512 vectors for "abc"', async () => {
    const digests = await computeDigests(new TextEncoder().encode('abc'));
    expect(DIGEST_ALGORITHMS).toEqual(['SHA-256', 'SHA-384', 'SHA-512']);
    expect(digests).toEqual(abcDigests());
    expect(Object.keys(digests)).toEqual([...DIGEST_ALGORITHMS]);
  });

  it('computes the empty-input vectors', async () => {
    const digests = await computeDigests(new Uint8Array());
    expect(digests['SHA-256']).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(digests['SHA-384']).toBe(
      '38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b',
    );
    expect(digests['SHA-512']).toBe(
      'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
    );
  });

  it('reads only the bytes view range', async () => {
    const buffer = new Uint8Array([0x78, 0x61, 0x62, 0x63, 0x79]);
    const view = buffer.subarray(1, 4);
    const digests = await computeDigests(view);
    expect(digests['SHA-256']).toBe(ABC_SHA256);
  });

  it('throws a descriptive error when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', undefined);
    await expect(computeDigests(new Uint8Array())).rejects.toThrow(
      'Web Crypto is unavailable in this browser.',
    );
  });
});

describe('computeSha256', () => {
  it('computes only the SHA-256 vector for "abc"', async () => {
    await expect(computeSha256(new TextEncoder().encode('abc'))).resolves.toBe(
      ABC_SHA256,
    );
  });

  it('throws a descriptive error when Web Crypto is unavailable', async () => {
    vi.stubGlobal('crypto', undefined);
    await expect(computeSha256(new Uint8Array())).rejects.toThrow(
      'Web Crypto is unavailable in this browser.',
    );
  });
});
