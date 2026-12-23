import { describe, expect, test } from 'vitest';
import tool, { regexLibrary, regexPatternLibrary } from './regex-library';

const output = (input: string, pattern?: string): string => {
  const result = regexPatternLibrary(
    input,
    pattern === undefined ? {} : { pattern },
  );
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const EXPECTED_KEYS = [
  'email',
  'url',
  'ipv4',
  'ipv6',
  'uuidv4',
  'semver',
  'hex-color',
  'iso-date',
  'time-24h',
  'slug',
  'username',
  'hashtags',
  'mentions',
  'credit-card',
  'integer',
  'decimal',
  'html-tag',
  'json-string',
];

describe('regexLibrary', () => {
  test('contains exactly the 18 expected keys in order', () => {
    expect(Object.keys(regexLibrary)).toEqual(EXPECTED_KEYS);
  });

  test('every pattern compiles and has a one-line description', () => {
    for (const entry of Object.values(regexLibrary)) {
      expect(() => new RegExp(entry.pattern)).not.toThrow();
      expect(entry.pattern).not.toContain('\n');
      expect(entry.description).not.toContain('\n');
      expect(entry.description.length).toBeGreaterThan(0);
    }
  });

  test.each([
    ['email', 'user@example.com'],
    ['url', 'https://example.com/path?q=1'],
    ['ipv4', '192.168.0.1'],
    ['ipv6', '2001:0db8:85a3:0000:0000:8a2e:0370:7334'],
    ['ipv6', '2001:db8::1'],
    ['ipv6', '::1'],
    ['ipv6', 'fe80::1ff:fe23:4567:890a'],
    ['uuidv4', '550e8400-e29b-41d4-a716-446655440000'],
    ['semver', '1.2.3-beta.1+build.5'],
    ['semver', '0.0.0'],
    ['hex-color', '#1a2B3c'],
    ['hex-color', '#abc'],
    ['hex-color', '#abcd'],
    ['hex-color', '#11223344'],
    ['iso-date', '2026-12-14'],
    ['time-24h', '23:59:58'],
    ['time-24h', '00:00'],
    ['slug', 'hello-world-123'],
    ['username', 'ada_lovelace'],
    ['hashtags', 'love #coding'],
    ['mentions', 'thanks @ada_lovelace'],
    ['credit-card', '4111-1111-1111-1111'],
    ['credit-card', '4111 1111 1111 1111'],
    ['credit-card', '4111111111111111'],
    ['integer', '-42'],
    ['decimal', '-3.14'],
    ['decimal', '.5'],
    ['html-tag', '<div class="card">'],
    ['html-tag', '</div>'],
    ['html-tag', '<br/>'],
    ['json-string', '"hello \\"world\\""'],
  ])('%s matches %s', (key, sample) => {
    expect(new RegExp(regexLibrary[key].pattern).test(sample)).toBe(true);
  });

  test.each([
    ['email', 'not-an-email'],
    ['ipv4', '999.10.0.1'],
    ['ipv4', '192.168.0'],
    ['uuidv4', '123e4567-e89b-12d3-a456-426614174000'],
    ['semver', '1.2'],
    ['hex-color', '#12'],
    ['iso-date', '2026-13-01'],
    ['time-24h', '24:00'],
    ['slug', 'Hello World'],
    ['credit-card', '1234'],
    ['integer', '3.14'],
    ['decimal', '42'],
  ])('%s rejects %s', (key, sample) => {
    expect(new RegExp(regexLibrary[key].pattern).test(sample)).toBe(false);
  });

  test('extracts hashtags and mentions from text', () => {
    const tags = [...'#hello #world_2'.matchAll(new RegExp(regexLibrary.hashtags.pattern, 'g'))].map(
      (m) => m[0],
    );
    expect(tags).toEqual(['#hello', '#world_2']);
    const mentions = [...'hi @ada and @bob_1'.matchAll(new RegExp(regexLibrary.mentions.pattern, 'g'))].map(
      (m) => m[0],
    );
    expect(mentions).toEqual(['@ada', '@bob_1']);
  });
});

describe('regexPatternLibrary', () => {
  test('outputs pattern then one-line description', () => {
    const out = output('sample', 'email');
    const lines = out.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(regexLibrary.email.pattern);
    expect(lines[1]).toBe(regexLibrary.email.description);
  });

  test('defaults to email with no option', () => {
    expect(output('sample')).toBe(
      `${regexLibrary.email.pattern}\n${regexLibrary.email.description}`,
    );
  });

  test('falls back to email for an unknown key', () => {
    expect(output('sample', 'nope')).toBe(
      `${regexLibrary.email.pattern}\n${regexLibrary.email.description}`,
    );
  });

  test('errors on empty input', () => {
    expect(regexPatternLibrary('  ', { pattern: 'email' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('regex-library tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('regex-library');
    expect(tool.name).toBe('Regex Pattern Library');
    expect(tool.category).toBe('Test & compare');
    expect(tool.options).toHaveLength(1);
    const spec = tool.options[0];
    expect(spec.key).toBe('pattern');
    expect(spec.kind).toBe('select');
    if (spec.kind === 'select') {
      expect(spec.default).toBe('email');
      expect(spec.choices.map((c) => c.value)).toEqual(EXPECTED_KEYS);
    }
    expect(output(tool.sample)).toContain(regexLibrary.email.pattern);
  });
});
