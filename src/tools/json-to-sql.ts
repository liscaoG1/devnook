import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export interface SqlInsertOptions {
  table: string;
  createTable: boolean;
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : 'NULL';
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
  const json = JSON.stringify(value) ?? 'null';
  return `'${json.replace(/'/g, "''")}'`;
}

function columnType(values: unknown[]): string {
  const present = values.filter((v) => v !== null && v !== undefined);
  if (present.length === 0) return 'TEXT';
  if (present.every((v) => typeof v === 'boolean')) return 'BOOLEAN';
  if (present.every((v) => typeof v === 'number' && Number.isInteger(v))) return 'INTEGER';
  if (present.every((v) => typeof v === 'number')) return 'REAL';
  return 'TEXT';
}

export function buildInsertStatements(
  rows: Array<Record<string, unknown>>,
  options: SqlInsertOptions,
): string {
  const table = options.table.trim() === '' ? 'data' : options.table.trim();
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  const lines: string[] = [];
  if (options.createTable) {
    const defs = columns.map(
      (col) =>
        `  ${quoteIdent(col)} ${columnType(
          rows.map((r) => (Object.hasOwn(r, col) ? r[col] : null)),
        )}`,
    );
    lines.push(`CREATE TABLE ${quoteIdent(table)} (\n${defs.join(',\n')}\n);`);
    lines.push('');
  }
  const colList = columns.map(quoteIdent).join(', ');
  for (const row of rows) {
    const values = columns
      .map((col) => sqlLiteral(Object.hasOwn(row, col) ? row[col] : null))
      .join(', ');
    lines.push(`INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${values});`);
  }
  return lines.join('\n');
}

export function jsonToSql(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  let data: unknown;
  try {
    data = JSON.parse(input);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid JSON');
  }
  const rows: unknown[] = Array.isArray(data) ? data : [data];
  if (
    rows.length === 0 ||
    rows.some((r) => r === null || typeof r !== 'object' || Array.isArray(r))
  ) {
    return fail('Expected a JSON object or an array of objects');
  }
  const output = buildInsertStatements(
    rows as Array<Record<string, unknown>>,
    {
      table: String(options.table ?? 'data'),
      createTable: Boolean(options.createTable),
    },
  );
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'json-to-sql',
  name: 'JSON → SQL INSERT',
  category: 'Format & convert',
  description: 'Generate SQL INSERT statements (and optional CREATE TABLE) from JSON.',
  keywords: ['json', 'sql', 'insert', 'create table'],
  sample: '[{"id":1,"name":"Ada"},{"id":2,"name":"Lin"}]',
  outputExtension: '.sql',
  options: [
    { key: 'table', label: 'Table name', kind: 'text', default: 'data' },
    { key: 'createTable', label: 'Include CREATE TABLE', kind: 'checkbox', default: false },
  ],
  transform: jsonToSql,
};

export default tool;
