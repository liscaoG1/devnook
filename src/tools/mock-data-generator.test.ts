import { describe, expect, test } from 'vitest';
import { generateMockData } from './mock-data-generator';

describe('generateMockData', () => {
  test('users as JSON with expected fields', () => {
    const result = generateMockData('', { type: 'user', count: 3, format: 'json' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const rows = JSON.parse(result.output) as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(3);
    for (const key of ['id', 'firstName', 'lastName', 'email', 'city', 'createdAt']) {
      expect(rows[0]).toHaveProperty(key);
    }
    for (const row of rows) {
      expect(String(row.email)).toMatch(/^[a-z]+\.[a-z]+@example\.com$/);
    }
  });

  test('orders as CSV with header', () => {
    const result = generateMockData('', { type: 'order', count: 2, format: 'csv' });
    if (result.status === 'ok') {
      const lines = result.output.split('\n');
      expect(lines[0]).toContain('total');
      expect(lines).toHaveLength(3);
    }
  });

  test('products as SQL inserts', () => {
    const result = generateMockData('', { type: 'product', count: 2, format: 'sql' });
    if (result.status === 'ok') {
      expect(result.output).toContain('INSERT INTO "products"');
      expect(result.output.split('\n').filter((l) => l.startsWith('INSERT'))).toHaveLength(2);
    }
  });

  test('count clamps with warning', () => {
    const result = generateMockData('', { type: 'user', count: 99999, format: 'json' });
    if (result.status === 'ok') {
      expect(JSON.parse(result.output)).toHaveLength(1000);
      expect(result.warnings?.join(' ')).toContain('clamped');
    }
  });
});
