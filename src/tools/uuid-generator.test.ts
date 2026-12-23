import { describe, expect, test } from 'vitest';
import { generateIds } from './uuid-generator';
import type { ToolOptions } from './types';

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  kind: 'uuid-v4',
  count: 1,
  size: 21,
  ...overrides,
});

const lines = (result: ReturnType<typeof generateIds>): string[] => {
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output.split('\n') : [];
};

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('generateIds', () => {
  test('generates an RFC 4122 version 4 UUID', () => {
    const [id] = lines(generateIds('', opts()));
    expect(id).toMatch(UUID_SHAPE);
    expect(id[14]).toBe('4');
    expect('89ab').toContain(id[19]);
  });

  test('generates distinct version 7 UUIDs with non-decreasing timestamps', () => {
    const ids = lines(generateIds('', opts({ kind: 'uuid-v7', count: 2 })));
    expect(ids).toHaveLength(2);
    for (const id of ids) {
      expect(id).toMatch(UUID_SHAPE);
      expect(id[14]).toBe('7');
      expect('89ab').toContain(id[19]);
    }
    expect(ids[0]).not.toBe(ids[1]);
    const timestamp = (id: string): number =>
      Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
    expect(timestamp(ids[1])).toBeGreaterThanOrEqual(timestamp(ids[0]));
  });

  test('generates a 21-character URL-safe NanoID by default', () => {
    const [id] = lines(generateIds('', opts({ kind: 'nanoid' })));
    expect(id).toHaveLength(21);
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test('respects a custom NanoID size', () => {
    const [id] = lines(generateIds('', opts({ kind: 'nanoid', size: 8 })));
    expect(id).toHaveLength(8);
  });

  test('generates the requested count of unique ids', () => {
    const ids = lines(generateIds('', opts({ kind: 'uuid-v4', count: 100 })));
    expect(ids).toHaveLength(100);
    expect(new Set(ids).size).toBe(100);
  });

  test('clamps the count to 1–1000', () => {
    expect(lines(generateIds('', opts({ count: 0 })))).toHaveLength(1);
  });
});
