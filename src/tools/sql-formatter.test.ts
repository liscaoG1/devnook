import { describe, expect, test } from 'vitest';
import { formatSql } from './sql-formatter';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  uppercase: true,
  ...overrides,
});

describe('formatSql', () => {
  test('uppercases keywords, breaks lines before FROM and keeps string literals', () => {
    const result = formatSql("select a,b from t where x='a;b'", opts());
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('SELECT');
    expect(result.output).toContain('\nFROM');
    expect(result.output).toContain("'a;b'");
  });

  test('lowercases keywords when uppercase is false', () => {
    const result = formatSql('SELECT a FROM t', opts({ uppercase: false }));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('select');
    expect(result.output).not.toContain('SELECT');
  });

  test('errors on empty input', () => {
    expect(formatSql('   ', opts()).status).toBe('error');
  });
});
