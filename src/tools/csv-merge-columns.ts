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

function resolveColumn(
  token: string,
  fields: string[],
): { index: number } | { error: string } {
  if (/^\d+$/.test(token)) {
    const index = Number(token) - 1;
    if (index < 0 || index >= fields.length) {
      return {
        error: `Column index out of range: ${token} (CSV has ${fields.length} column(s))`,
      };
    }
    return { index };
  }
  const index = fields.indexOf(token);
  if (index === -1) return { error: `Column not found: ${token}` };
  return { index };
}

export function mergeCsvColumns(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);
  const { fields, rows } = parsed;

  const name = String(options.name ?? 'merged').trim();
  if (name === '') return fail('Name is required');
  const separator = String(options.separator ?? ' ');

  const tokens = String(options.columns ?? '1,2')
    .split(',')
    .map((token) => token.trim())
    .filter((token) => token !== '');
  if (tokens.length === 0) return fail('Columns option is required');

  const selected: number[] = [];
  for (const token of tokens) {
    const resolved = resolveColumn(token, fields);
    if ('error' in resolved) return fail(resolved.error);
    if (!selected.includes(resolved.index)) selected.push(resolved.index);
  }

  const position = Math.min(...selected);
  const selectedSet = new Set(selected);
  const keptIndexes = fields
    .map((_, index) => index)
    .filter((index) => !selectedSet.has(index));

  const newFields = [
    ...keptIndexes.slice(0, position).map((index) => fields[index]),
    name,
    ...keptIndexes.slice(position).map((index) => fields[index]),
  ];
  const newRows = rows.map((row) => {
    const merged = selected.map((index) => row[index] ?? '').join(separator);
    const kept = keptIndexes.map((index) => row[index] ?? '');
    return [...kept.slice(0, position), merged, ...kept.slice(position)];
  });

  return {
    status: 'ok',
    output: Papa.unparse([newFields, ...newRows], {
      header: false,
      newline: '\n',
    }),
  };
}

const tool: ToolModule = {
  id: 'csv-merge-columns',
  name: 'Column Merger',
  category: 'Format & convert',
  description:
    'Merge several CSV columns (by name or 1-based index) into one column joined with a separator, placed where the first source column was.',
  keywords: [
    'csv',
    'merge columns',
    'combine',
    'concatenate',
    'join',
    'join columns',
    'spreadsheet',
  ],
  sample: 'first,last,city\nAda,Lovelace,Paris\nLin,Zhang,Oslo',
  outputExtension: '.csv',
  options: [
    {
      key: 'columns',
      label: 'Columns (comma-separated names or 1-based indexes)',
      kind: 'text',
      default: '1,2',
    },
    { key: 'separator', label: 'Separator', kind: 'text', default: ' ' },
    { key: 'name', label: 'Merged column name', kind: 'text', default: 'merged' },
  ],
  transform: mergeCsvColumns,
};

export default tool;
