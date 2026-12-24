import { describe, expect, test } from 'vitest';
import { jsonToSql } from './json-to-sql';

describe('jsonToSql', () => {
  test('generates INSERT for an array of objects, escaping quotes', () => {
    const result = jsonToSql(
      '[{"id":1,"name":"Ada"},{"id":2,"name":"O\'Brien"}]',
      { table: 'people', createTable: false },
    );
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('INSERT INTO "people" ("id", "name") VALUES');
      expect(result.output).toContain("(1, 'Ada')");
      expect(result.output).toContain("(2, 'O''Brien')");
    }
  });

  test('missing keys become NULL and booleans use TRUE/FALSE', () => {
    const result = jsonToSql('[{"a":1,"b":true},{"a":2}]', {
      table: 't',
      createTable: false,
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('(1, TRUE)');
      expect(result.output).toContain('(2, NULL)');
    }
  });

  test('CREATE TABLE infers types when enabled', () => {
    const result = jsonToSql('[{"id":1,"name":"x","price":1.5}]', {
      table: 'items',
      createTable: true,
    });
    if (result.status === 'ok') {
      expect(result.output).toContain('CREATE TABLE "items"');
      expect(result.output).toContain('"id" INTEGER');
      expect(result.output).toContain('"price" REAL');
    }
  });

  test('single object becomes one row; non-object array errors', () => {
    const single = jsonToSql('{"id":1}', { table: 't', createTable: false });
    if (single.status === 'ok') expect(single.output).toContain('INSERT INTO');
    expect(jsonToSql('[1,2]', { table: 't' }).status).toBe('error');
    expect(jsonToSql('42', { table: 't' }).status).toBe('error');
  });

  test('invalid JSON and empty input error', () => {
    expect(jsonToSql('{bad', { table: 't' }).status).toBe('error');
    expect(jsonToSql('  ', { table: 't' }).status).toBe('error');
  });

  test('handles missing Object.prototype-named columns without crashing', () => {
    const result = jsonToSql('[{"id":1},{"id":2,"toString":"ok"}]', {
      table: 't',
      createTable: true,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('"toString" TEXT');
      expect(result.output).toContain('(1, NULL)');
      expect(result.output).toContain("(2, 'ok')");
    }
  });
});
