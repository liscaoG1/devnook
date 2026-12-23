import { describe, expect, test } from 'vitest';
import {
  MAX_DIFF_EDITS,
  MAX_DIFF_LINES,
  diffLines,
  diffText,
} from './diff-checker';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  jsonMode: false,
  ...overrides,
});

describe('diffLines', () => {
  test('marks common, removed, and added lines in order', () => {
    expect(diffLines(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'remove', text: 'b' },
      { type: 'add', text: 'x' },
      { type: 'common', text: 'c' },
    ]);
  });

  test('marks identical texts as entirely common', () => {
    expect(diffLines(['a', 'b'], ['a', 'b'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'common', text: 'b' },
    ]);
  });
});

describe('diffText', () => {
  test('prefixes output lines by diff type', () => {
    const result = diffText('a\nb\nc', opts(), 'a\nx\nc');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output.split('\n')).toContain('-b');
    expect(result.output.split('\n')).toContain('+x');
  });

  test('JSON mode sorts keys and reports changed values', () => {
    const result = diffText(
      '{"b":1,"a":2}',
      opts({ jsonMode: true }),
      '{"a":2,"b":3}',
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const lines = result.output.split('\n');
    expect(lines.some((line) => line.startsWith('-') && line.includes('"b": 1'))).toBe(
      true,
    );
    expect(lines.some((line) => line.startsWith('+') && line.includes('"b": 3'))).toBe(
      true,
    );
    expect(lines.filter((line) => line.startsWith('-'))).toHaveLength(1);
  });

  test('errors when JSON mode receives invalid JSON and names the side', () => {
    const result = diffText('{oops', opts({ jsonMode: true }), '{}');
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/left/i);
  });

  test('rejects inputs above the line cap', () => {
    const tooMany = Array.from(
      { length: MAX_DIFF_LINES + 1 },
      (_, index) => `line ${index}`,
    ).join('\n');
    const result = diffText(tooMany, opts(), 'x');
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/line limit/i);
    expect(result.error.message).toContain(String(MAX_DIFF_LINES));
  });

  test('diffs 10,000-line inputs with localized edits quickly using Myers diff', () => {
    const base = Array.from({ length: 10_000 }, (_, i) => `row-${i}`);
    const changed = [...base];
    changed[1234] = 'row-1234-updated';
    changed.splice(7500, 0, 'inserted-line');
    const start = performance.now();
    const result = diffText(base.join('\n'), opts(), changed.join('\n'));
    const elapsed = performance.now() - start;
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(elapsed).toBeLessThan(1000);
    const out = result.output.split('\n');
    expect(out).toContain('-row-1234');
    expect(out).toContain('+row-1234-updated');
    expect(out).toContain('+inserted-line');
  });

  test('guards against pathological edit distances cleanly', () => {
    const a = Array.from({ length: 500 }, (_, i) => `left-${i}`);
    const b = Array.from({ length: 500 }, (_, i) => `right-${i}`);
    expect(() => diffLines(a, b, 20)).toThrow(/differ by more than/i);
    expect(MAX_DIFF_EDITS).toBeGreaterThanOrEqual(4000);
  });

  test('handles empty, insert-only, delete-only, and reorder edits', () => {
    expect(diffLines([], ['a', 'b'])).toEqual([
      { type: 'add', text: 'a' },
      { type: 'add', text: 'b' },
    ]);
    expect(diffLines(['a', 'b'], [])).toEqual([
      { type: 'remove', text: 'a' },
      { type: 'remove', text: 'b' },
    ]);
    expect(diffLines(['a', 'b', 'c', 'd'], ['a', 'x', 'y', 'd'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'remove', text: 'b' },
      { type: 'remove', text: 'c' },
      { type: 'add', text: 'x' },
      { type: 'add', text: 'y' },
      { type: 'common', text: 'd' },
    ]);
  });
});
