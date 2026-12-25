import { describe, expect, test } from 'vitest';
import { csvToSql } from './csv-to-sql';

describe('csvToSql', () => {
  test('generates INSERTs from CSV rows', () => {
    const result = csvToSql('id,name\n1,Ada\n2,Lin', {
      table: 'people',
      createTable: false,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('INSERT INTO "people" ("id", "name") VALUES');
      expect(result.output).toContain("(1, 'Ada')");
    }
  });

  test('empty cells become NULL and quotes escape', () => {
    const result = csvToSql("id,note\n1,O'Brien\n2,", {
      table: 't',
      createTable: false,
    });
    if (result.status === 'ok') {
      expect(result.output).toContain("'O''Brien'");
      expect(result.output).toContain('(2, NULL)');
    }
  });

  test('missing header errors', () => {
    expect(csvToSql('justonecell', { table: 't' }).status).toBe('error');
    expect(csvToSql('  ', { table: 't' }).status).toBe('error');
  });

  test('strips BOM, preserves leading-zero and unsafe-integer strings, and handles __proto__ column', () => {
    const result = csvToSql(
      '\uFEFFid,zip,big,__proto__\n0,02138,9007199254740993,safe',
      { table: 't', createTable: true },
    );
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).not.toContain('\uFEFF');
      expect(result.output).toContain('"id" INTEGER');
      expect(result.output).toContain('"zip" TEXT');
      expect(result.output).toContain('"big" TEXT');
      expect(result.output).toContain("(0, '02138', '9007199254740993', 'safe')");
    }
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });
});
