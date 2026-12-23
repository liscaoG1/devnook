import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';
import { buildInsertStatements } from './json-to-sql';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function csvToSql(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = Papa.parse<Record<string, string>>(input, {
    header: true,
    skipEmptyLines: 'greedy',
  });
  const fields = parsed.meta.fields ?? [];
  if (fields.length < 2) {
    return fail('CSV needs a header row with at least two columns');
  }
  if (parsed.data.length === 0) {
    return fail('CSV has a header but no data rows');
  }
  const rows = parsed.data.map((row) => {
    const out: Record<string, unknown> = {};
    for (const field of fields) {
      const value = row[field];
      out[field] = value === '' || value === undefined ? null : value;
    }
    return out;
  });
  const numeric = (v: unknown): unknown =>
    typeof v === 'string' && /^-?\d+$/.test(v) ? Number(v) : v;
  const typed = rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) out[k] = numeric(v);
    return out;
  });
  const output = buildInsertStatements(typed, {
    table: String(options.table ?? 'data'),
    createTable: Boolean(options.createTable),
  });
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'csv-to-sql',
  name: 'CSV → SQL INSERT',
  category: 'Format & convert',
  description: 'Generate SQL INSERT statements (and optional CREATE TABLE) from CSV.',
  keywords: ['csv', 'sql', 'insert', 'create table'],
  sample: 'id,name\n1,Ada\n2,Lin',
  outputExtension: '.sql',
  options: [
    { key: 'table', label: 'Table name', kind: 'text', default: 'data' },
    { key: 'createTable', label: 'Include CREATE TABLE', kind: 'checkbox', default: false },
  ],
  transform: csvToSql,
};

export default tool;
