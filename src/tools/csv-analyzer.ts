import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

type Parsed =
  | { ok: true; fields: string[]; rows: string[][] }
  | { ok: false; error: string };

function parseCsv(input: string): Parsed {
  const stripped = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const parsed = Papa.parse<Record<string, string>>(stripped, {
    header: true,
    skipEmptyLines: 'greedy',
  });
  const quoteError = parsed.errors.find((e) => e.code === 'MissingQuotes');
  if (quoteError) {
    const row = typeof quoteError.row === 'number' ? ` (row ${quoteError.row + 1})` : '';
    return { ok: false, error: `${quoteError.message}${row}` };
  }
  const fields = parsed.meta.fields ?? [];
  if (fields.length === 0 || fields.every((f) => f.trim() === '')) {
    return { ok: false, error: 'CSV needs a header row' };
  }
  const rows = parsed.data.map((row) =>
    fields.map((field) => {
      const value = row[field];
      return value === undefined || value === null ? '' : String(value);
    }),
  );
  return { ok: true, fields, rows };
}

const INTEGER_RE = /^[+-]?\d+$/;
const NUMBER_RE = /^[+-]?(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?$/;
const BOOLEAN_RE = /^(true|false)$/i;

function formatNumber(value: number): string {
  return String(Math.round(value * 10000) / 10000);
}

type ColumnType = 'integer' | 'number' | 'boolean' | 'string';

function inferType(values: string[]): ColumnType {
  if (values.length === 0) return 'string';
  if (values.every((v) => BOOLEAN_RE.test(v))) return 'boolean';
  if (values.every((v) => INTEGER_RE.test(v))) return 'integer';
  if (
    values.every((v) => NUMBER_RE.test(v) && Number.isFinite(Number(v)))
  ) {
    return 'number';
  }
  return 'string';
}

export function analyzeCsv(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);
  const { fields, rows } = parsed;
  if (rows.length === 0) return fail('CSV has a header but no data rows');

  const lines = [`Rows: ${rows.length}`, `Columns: ${fields.length}`];
  fields.forEach((field, columnIndex) => {
    const rawValues = rows.map((row) => row[columnIndex] ?? '');
    const values = rawValues
      .map((v) => v.trim())
      .filter((v) => v !== '');
    const missing = rows.length - values.length;
    const distinct = new Set(values).size;
    const type = inferType(values);
    let line = `${field}: type=${type}, missing=${missing}, distinct=${distinct}`;
    if (type === 'integer' || type === 'number') {
      const numbers = values.map(Number).sort((a, b) => a - b);
      const min = numbers[0];
      const max = numbers[numbers.length - 1];
      const mean =
        numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
      const middle = Math.floor(numbers.length / 2);
      const median =
        numbers.length % 2 === 1
          ? numbers[middle]
          : (numbers[middle - 1] + numbers[middle]) / 2;
      line += `, min=${formatNumber(min)}, max=${formatNumber(max)}, mean=${formatNumber(mean)}, median=${formatNumber(median)}`;
    }
    lines.push(line);
  });

  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'csv-analyzer',
  name: 'CSV Analyzer',
  category: 'Format & convert',
  description:
    'Inspect a CSV: per-column inferred type (integer, number, boolean, string), missing and distinct counts, and min/max/mean/median for numeric columns.',
  keywords: [
    'csv',
    'analyze',
    'statistics',
    'column types',
    'infer',
    'missing',
    'distinct',
    'spreadsheet',
  ],
  sample: 'name,age,city\nAda,36,Paris\nLin,,Oslo',
  outputExtension: '.txt',
  options: [],
  transform: analyzeCsv,
};

export default tool;
