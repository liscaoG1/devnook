import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

function isTrue(value: ToolOptions[string] | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value === 'true';
  return Boolean(value);
}

export function formatCsv(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const quote = String(options.quote ?? 'minimal');
  if (quote !== 'minimal' && quote !== 'all') {
    return fail(`Unknown quote option "${quote}" (expected minimal or all)`);
  }
  const lineEnding = String(options.lineEnding ?? 'lf');
  if (lineEnding !== 'lf' && lineEnding !== 'crlf') {
    return fail(
      `Unknown lineEnding option "${lineEnding}" (expected lf or crlf)`,
    );
  }

  const parsed = Papa.parse<string[]>(stripBom(input), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  if (parsed.errors.length > 0) {
    const [first] = parsed.errors;
    const row = typeof first.row === 'number' ? ` (row ${first.row + 1})` : '';
    return fail(`${first.message || first.code}${row}`);
  }
  const rows = parsed.data;
  if (rows.length === 0) return fail('Input is empty');

  const trimCells = isTrue(options.trimCells, true);
  const normalized = trimCells
    ? rows.map((row) => row.map((cell) => cell.trim()))
    : rows;

  return {
    status: 'ok',
    output: Papa.unparse(normalized, {
      newline: lineEnding === 'crlf' ? '\r\n' : '\n',
      quotes: quote === 'all',
    }),
  };
}

const tool: ToolModule = {
  id: 'csv-formatter',
  name: 'CSV Formatter',
  category: 'Format & convert',
  description:
    'Re-emit CSV with normalized quoting, optional cell trimming, and LF or CRLF line endings.',
  keywords: ['csv', 'format', 'quote', 'trim', 'normalize', 'line endings'],
  sample: ' name , score \nAda,30\nBob,20',
  outputExtension: '.csv',
  options: [
    {
      key: 'quote',
      label: 'Quoting',
      kind: 'select',
      choices: [
        { value: 'minimal', label: 'Minimal' },
        { value: 'all', label: 'All' },
      ],
      default: 'minimal',
    },
    {
      key: 'trimCells',
      label: 'Trim cells',
      kind: 'checkbox',
      default: true,
    },
    {
      key: 'lineEnding',
      label: 'Line ending',
      kind: 'select',
      choices: [
        { value: 'lf', label: 'LF' },
        { value: 'crlf', label: 'CRLF' },
      ],
      default: 'lf',
    },
  ],
  transform: formatCsv,
};

export default tool;
