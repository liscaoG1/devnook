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
  // Keep empty lines here: dropEmptyRows must be able to preserve them when off.
  const parsed = Papa.parse<Record<string, string>>(stripped, {
    header: true,
    skipEmptyLines: false,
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
  // With skipEmptyLines: false, a trailing newline yields a spurious empty row.
  if (
    stripped.endsWith('\n') &&
    rows.length > 0 &&
    rows[rows.length - 1].every((cell) => cell === '')
  ) {
    rows.pop();
  }
  return { ok: true, fields, rows };
}

function boolOption(
  options: ToolOptions,
  key: string,
  fallback: boolean,
): boolean {
  const value = options[key];
  if (value === undefined) return fallback;
  if (typeof value === 'string') return value !== 'false' && value !== '0';
  return Boolean(value);
}

export function cleanCsv(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);

  const trimCells = boolOption(options, 'trimCells', true);
  const dedupeRows = boolOption(options, 'dedupeRows', true);
  const dropEmptyRows = boolOption(options, 'dropEmptyRows', true);
  const dropEmptyColumns = boolOption(options, 'dropEmptyColumns', false);

  let fields = trimCells ? parsed.fields.map((f) => f.trim()) : [...parsed.fields];
  let rows = trimCells
    ? parsed.rows.map((row) => row.map((cell) => cell.trim()))
    : parsed.rows.map((row) => [...row]);

  if (dropEmptyRows) {
    rows = rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  }

  if (dedupeRows) {
    const seen = new Set<string>();
    rows = rows.filter((row) => {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  if (dropEmptyColumns && rows.length > 0) {
    const keptIndexes = fields
      .map((_, index) => index)
      .filter((index) => rows.some((row) => (row[index] ?? '').trim() !== ''));
    // Never drop every column: keep the original shape instead.
    if (keptIndexes.length > 0) {
      fields = keptIndexes.map((index) => fields[index]);
      rows = rows.map((row) => keptIndexes.map((index) => row[index] ?? ''));
    }
  }

  return {
    status: 'ok',
    output: Papa.unparse([fields, ...rows], { header: false, newline: '\n' }),
  };
}

const tool: ToolModule = {
  id: 'csv-cleaner',
  name: 'CSV Cleaner',
  category: 'Format & convert',
  description:
    'Clean a CSV: trim cell whitespace, remove duplicate and empty rows, and optionally drop fully-empty columns.',
  keywords: [
    'csv',
    'clean',
    'trim',
    'dedupe',
    'remove duplicates',
    'empty rows',
    'empty columns',
    'spreadsheet',
  ],
  sample: 'name, age ,city\n Ada ,36,Paris\nAda,36,Paris\n,,\nLin,,Oslo',
  outputExtension: '.csv',
  options: [
    { key: 'trimCells', label: 'Trim cell whitespace', kind: 'checkbox', default: true },
    { key: 'dedupeRows', label: 'Remove duplicate rows', kind: 'checkbox', default: true },
    { key: 'dropEmptyRows', label: 'Drop empty rows', kind: 'checkbox', default: true },
    { key: 'dropEmptyColumns', label: 'Drop empty columns', kind: 'checkbox', default: false },
  ],
  transform: cleanCsv,
};

export default tool;
