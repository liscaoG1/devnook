import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

function parseRows(
  input: string,
): { rows: string[][]; error: string | null } {
  const result = Papa.parse<string[]>(stripBom(input), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  if (result.errors.length > 0) {
    const [first] = result.errors;
    const row = typeof first.row === 'number' ? ` (row ${first.row + 1})` : '';
    return {
      rows: result.data,
      error: `${first.message || first.code}${row}`,
    };
  }
  return { rows: result.data, error: null };
}

const NUMERIC_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function isNumeric(value: string): boolean {
  return NUMERIC_RE.test(value.trim());
}

/**
 * Resolve a column option (header name or 1-based index) to a 0-based
 * index. Header names match exactly first, then case-insensitively.
 */
function resolveColumn(
  header: string[],
  option: string,
): { index: number } | { error: string } {
  const wanted = option.trim();
  if (wanted === '') {
    return { error: 'Sort column is required' };
  }
  if (/^\d+$/.test(wanted)) {
    const index = Number(wanted) - 1;
    if (index < 0 || index >= header.length) {
      return {
        error: `Column index ${wanted} is out of range (header has ${header.length} column(s))`,
      };
    }
    return { index };
  }
  const exact = header.indexOf(wanted);
  if (exact !== -1) return { index: exact };
  const lowered = wanted.toLowerCase();
  const insensitive = header.findIndex(
    (cell) => cell.trim().toLowerCase() === lowered,
  );
  if (insensitive !== -1) return { index: insensitive };
  return { error: `Column "${wanted}" not found in header` };
}

function isTrue(value: ToolOptions[string] | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value === 'true';
  return Boolean(value);
}

export function sortFilterCsv(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const parsed = parseRows(input);
  if (parsed.error !== null) return fail(parsed.error);
  const rows = parsed.rows;
  if (rows.length === 0) return fail('Input is empty');

  const [header, ...dataRows] = rows;
  const columnOption = String(options.column ?? '1');
  const resolved = resolveColumn(header, columnOption);
  if ('error' in resolved) return fail(resolved.error);
  const col = resolved.index;

  const contains = String(options.contains ?? '').trim();
  const filtered =
    contains === ''
      ? dataRows
      : dataRows.filter((row) =>
          row.join(',').toLowerCase().includes(contains.toLowerCase()),
        );

  const descending = isTrue(options.descending, false);
  const numeric =
    filtered.length > 0 &&
    filtered.every((row) => isNumeric(row[col] ?? ''));
  const direction = descending ? -1 : 1;
  const sorted = [...filtered].sort((a, b) => {
    const av = a[col] ?? '';
    const bv = b[col] ?? '';
    const cmp = numeric
      ? Number(av.trim()) - Number(bv.trim())
      : av.localeCompare(bv);
    return cmp * direction;
  });

  return {
    status: 'ok',
    output: Papa.unparse([header, ...sorted], { newline: '\n' }),
  };
}

const tool: ToolModule = {
  id: 'csv-sort-filter',
  name: 'CSV Sort & Filter',
  category: 'Format & convert',
  description:
    'Sort CSV rows by a column (header name or 1-based index), with numeric-aware ordering and an optional case-insensitive contains filter.',
  keywords: ['csv', 'sort', 'filter', 'spreadsheet', 'rows', 'order'],
  sample: 'name,score\nCharlie,10\nAda,30\nBob,20',
  outputExtension: '.csv',
  options: [
    {
      key: 'column',
      label: 'Sort column (header name or 1-based index)',
      kind: 'text',
      default: '1',
    },
    {
      key: 'descending',
      label: 'Descending',
      kind: 'checkbox',
      default: false,
    },
    {
      key: 'contains',
      label: 'Contains (filter, case-insensitive)',
      kind: 'text',
      default: '',
    },
  ],
  transform: sortFilterCsv,
};

export default tool;
