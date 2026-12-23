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

export function findDuplicateRows(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);
  const { fields, rows } = parsed;
  const mode = String(options.mode ?? 'report');

  const counts = new Map<string, number>();
  const firstRowByKey = new Map<string, string[]>();
  const deduped: string[][] = [];
  for (const row of rows) {
    const key = JSON.stringify(row);
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count === 1) {
      firstRowByKey.set(key, row);
      deduped.push(row);
    }
  }

  if (mode === 'clean') {
    return {
      status: 'ok',
      output: Papa.unparse([fields, ...deduped], {
        header: false,
        newline: '\n',
      }),
    };
  }

  const lines: string[] = [];
  for (const [key, count] of counts) {
    if (count < 2) continue;
    const row = firstRowByKey.get(key) ?? [];
    const csvLine = Papa.unparse([row], { header: false, newline: '\n' });
    lines.push(`row ×${count}: ${csvLine}`);
  }

  return {
    status: 'ok',
    output: lines.length > 0 ? lines.join('\n') : 'No duplicate rows',
  };
}

const tool: ToolModule = {
  id: 'csv-duplicates',
  name: 'Duplicate Row Finder',
  category: 'Format & convert',
  description:
    'Find duplicated rows in a CSV and report each with its count, or output a cleaned CSV keeping only the first occurrence of every row.',
  keywords: [
    'csv',
    'duplicates',
    'duplicate rows',
    'dedupe',
    'unique',
    'find repeats',
    'spreadsheet',
  ],
  sample: 'name,city\nAda,Paris\nLin,Oslo\nAda,Paris\nAda,Paris',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'report', label: 'Report duplicates' },
        { value: 'clean', label: 'Clean (dedupe CSV)' },
      ],
      default: 'report',
    },
  ],
  transform: findDuplicateRows,
};

export default tool;
