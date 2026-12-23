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

export function analyzeMissingValues(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);
  const { fields, rows } = parsed;
  if (rows.length === 0) return fail('CSV has a header but no data rows');

  const lines = [`Rows: ${rows.length}`];
  fields.forEach((field, columnIndex) => {
    const missing = rows.filter(
      (row) => (row[columnIndex] ?? '').trim() === '',
    ).length;
    const percentage = ((missing / rows.length) * 100).toFixed(1);
    lines.push(`${field}: missing=${missing} (${percentage}%)`);
  });

  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'csv-missing',
  name: 'Missing Value Analyzer',
  category: 'Format & convert',
  description:
    'Count missing (empty) values per CSV column and show each as a count and percentage of all rows.',
  keywords: [
    'csv',
    'missing values',
    'nulls',
    'empty cells',
    'completeness',
    'data quality',
    'spreadsheet',
  ],
  sample: 'name,age,city\nAda,36,Paris\nLin,,Oslo',
  outputExtension: '.txt',
  options: [],
  transform: analyzeMissingValues,
};

export default tool;
