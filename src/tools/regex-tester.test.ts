import { describe, expect, test } from 'vitest';
import { testRegex } from './regex-tester';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  pattern: '',
  flags: 'g',
  replacement: '',
  ...overrides,
});

type MatchEntry = {
  match: string;
  index: number;
  groups: Record<string, string | null>;
};

const sections = (
  result: ReturnType<typeof testRegex>,
): { matches: MatchEntry[]; replaced: string } => {
  expect(result.status).toBe('ok');
  if (result.status !== 'ok') return { matches: [], replaced: '' };
  const matchesStart = result.output.indexOf('Matches:');
  const replacedStart = result.output.indexOf('Replaced:');
  const raw = result.output
    .slice(matchesStart + 'Matches:'.length, replacedStart)
    .trim();
  return {
    matches: JSON.parse(raw) as MatchEntry[],
    replaced: result.output.slice(replacedStart + 'Replaced:'.length).trim(),
  };
};

describe('testRegex', () => {
  test('lists every match with its index', () => {
    const { matches } = sections(testRegex('a12 b3', opts({ pattern: '\\d+' })));
    expect(matches).toHaveLength(2);
    expect(matches[0]).toMatchObject({ match: '12', index: 1 });
    expect(matches[1]).toMatchObject({ match: '3', index: 5 });
  });

  test('captures named and numbered groups', () => {
    const { matches } = sections(
      testRegex('2024-01', opts({ pattern: '(?<y>\\d{4})-' })),
    );
    expect(matches[0].groups.y).toBe('2024');
    expect(matches[0].groups['0']).toBe('2024-');
  });

  test('applies a replacement with group references', () => {
    const { replaced } = sections(
      testRegex(
        'user@host',
        opts({ pattern: '(\\w+)@(\\w+)', replacement: '$2@$1' }),
      ),
    );
    expect(replaced).toBe('host@user');
  });

  test('errors on an invalid pattern', () => {
    const result = testRegex('abc', opts({ pattern: '(' }));
    expect(result.status).toBe('error');
  });

  test('errors on an invalid flag', () => {
    const result = testRegex('abc', opts({ pattern: 'a', flags: 'gz' }));
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toContain('z');
  });
});
