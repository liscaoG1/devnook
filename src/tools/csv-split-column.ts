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

export function splitCsvColumn(
  input: string,
  options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const parsed = parseCsv(input);
  if (!parsed.ok) return fail(parsed.error);
  const { fields, rows } = parsed;
  if (rows.length === 0) return fail('CSV has a header but no data rows');

  const columnToken = String(options.column ?? '2').trim();
  if (columnToken === '') return fail('Column is required');
  const resolved = resolveColumn(columnToken, fields);
  if ('error' in resolved) return fail(resolved.error);
  const columnIndex = resolved.index;

  const delimiter = String(options.delimiter ?? '|');
  if (delimiter === '') return fail('Delimiter is required');

  const splitRows = rows.map((row) =>
    (row[columnIndex] ?? '').split(delimiter),
  );
  let partCount = 1;
  for (const parts of splitRows) {
    if (parts.length > partCount) partCount = parts.length;
  }
  const base = fields[columnIndex].trim() || 'col';
  const newFields = [
    ...fields.slice(0, columnIndex),
    ...Array.from({ length: partCount }, (_, i) => `${base}_${i + 1}`),
    ...fields.slice(columnIndex + 1),
  ];
  const newRows = rows.map((row, rowIndex) => {
    const parts = splitRows[rowIndex];
    const padded = Array.from(
      { length: partCount },
      (_, i) => parts[i] ?? '',
    );
    return [
      ...row.slice(0, columnIndex),
      ...padded,
      ...row.slice(columnIndex + 1),
    ];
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
  id: 'csv-split-column',
  name: 'Column Splitter',
  category: 'Format & convert',
  description:
    'Split one CSV column (by name or 1-based index) on a delimiter into suffixed columns such as name_1, name_2, replacing the original column.',
  keywords: [
    'csv',
    'split column',
    'delimiter',
    'explode',
    'unnest',
    'separate',
    'spreadsheet',
  ],
  sample: 'id,contact\n1,Ada|Paris\n2,Lin|Oslo',
  outputExtension: '.csv',
  options: [
    {
      key: 'column',
      label: 'Column (name or 1-based index)',
      kind: 'text',
      default: '2',
    },
    { key: 'delimiter', label: 'Delimiter', kind: 'text', default: '|' },
  ],
  transform: splitCsvColumn,
};

export default tool;
