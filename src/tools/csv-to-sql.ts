import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';
import { buildInsertStatements } from './json-to-sql';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function coerceSqlValue(value: string | undefined): unknown {
  if (value === '' || value === undefined) return null;
  if (/^-?\d+$/.test(value) && !/^-?0\d/.test(value)) {
    const num = Number(value);
    if (Number.isSafeInteger(num)) return num;
  }
  return value;
}

export function csvToSql(input: string, options: ToolOptions): TransformResult {
  const cleaned = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  if (cleaned.trim() === '') return fail('Input is empty');
  const parsed = Papa.parse<string[]>(cleaned, {
    header: false,
    skipEmptyLines: 'greedy',
  });
  const [fields = [], ...dataRows] = parsed.data;
  if (fields.length < 2) {
    return fail('CSV needs a header row with at least two columns');
  }
  if (dataRows.length === 0) {
    return fail('CSV has a header but no data rows');
  }
  const typed = dataRows.map((row) => {
    const out = Object.create(null) as Record<string, unknown>;
    for (let i = 0; i < fields.length; i += 1) {
      Object.defineProperty(out, fields[i], {
        value: coerceSqlValue(row[i]),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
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
