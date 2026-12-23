import { describe, expect, test } from 'vitest';
import { generatePasswords } from './password-generator';
import { WORDS } from './wordlist';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  kind: 'password',
  length: 20,
  count: 1,
  lower: true,
  upper: true,
  digits: true,
  symbols: true,
  words: 4,
  separator: '-',
  ...overrides,
});

const lines = (result: ReturnType<typeof generatePasswords>): string[] => {
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output.split('\n') : [];
};

const values = (result: ReturnType<typeof generatePasswords>): string[] => {
  const all = lines(result);
  return all.slice(0, -1);
};

describe('WORDS', () => {
  test('has at least 200 unique lowercase entries', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(200);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    for (const word of WORDS) expect(word).toBe(word.toLowerCase());
  });
});

describe('generatePasswords: password', () => {
  test('honours the requested length exactly', () => {
    const [value] = values(generatePasswords('', opts({ length: 24 })));
    expect(value).toHaveLength(24);
  });

  test('includes at least one character from every selected class', () => {
    const [value] = values(generatePasswords('', opts({ length: 32 })));
    expect(value).toMatch(/[a-z]/);
    expect(value).toMatch(/[A-Z]/);
    expect(value).toMatch(/\d/);
    expect(value).toMatch(/[^A-Za-z0-9]/);
  });

  test('omits symbols when the symbols class is disabled', () => {
    const [value] = values(generatePasswords('', opts({ symbols: false })));
    expect(value).toMatch(/^[A-Za-z0-9]+$/);
  });

  test('errors when every character class is disabled', () => {
    const result = generatePasswords(
      '',
      opts({ lower: false, upper: false, digits: false, symbols: false }),
    );
    expect(result.status).toBe('error');
  });

  test('honours the requested count', () => {
    expect(values(generatePasswords('', opts({ count: 3 })))).toHaveLength(3);
  });
});

describe('generatePasswords: passphrase', () => {
  test('joins the requested number of wordlist words with the separator', () => {
    const [value] = values(
      generatePasswords(
        '',
        opts({ kind: 'passphrase', words: 4, separator: '_' }),
      ),
    );
    const parts = value.split('_');
    expect(parts).toHaveLength(4);
    expect(value.split('_')).toHaveLength(4);
    for (const part of parts) expect(WORDS).toContain(part);
    expect(value.split('_').length - 1).toBe(3);
  });
});

describe('generatePasswords: secret-key', () => {
  test('renders the requested number of random bytes as hex', () => {
    const [value] = values(
      generatePasswords('', opts({ kind: 'secret-key', length: 32 })),
    );
    expect(value).toHaveLength(64);
    expect(value).toMatch(/^[0-9a-f]+$/);
  });
});

describe('generatePasswords: entropy footer', () => {
  test('ends with a numeric entropy line', () => {
    const all = lines(generatePasswords('', opts()));
    expect(all.at(-1)).toMatch(/^Entropy: ~\d+(\.\d+)? bits each$/);
  });

  test('reports passphrase entropy from the wordlist size', () => {
    const all = lines(
      generatePasswords('', opts({ kind: 'passphrase', words: 4 })),
    );
    const match = all.at(-1)?.match(/^Entropy: ~(\d+(?:\.\d+)?) bits each$/);
    expect(match).not.toBeNull();
    const expected = 4 * Math.log2(WORDS.length);
    expect(Number(match?.[1])).toBeCloseTo(expected, 1);
  });
});
