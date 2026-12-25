import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

/** Task 4 ruling: auto-detect by header width, then report ragged rows by row number. */
const DELIMITERS = [',', ';', '\t', '|'] as const;

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

function parseRows(
  input: string,
  delimiter: string,
  preview?: number,
): { rows: string[][]; error: string | null } {
  const result = Papa.parse<string[]>(input, {
    delimiter,
    skipEmptyLines: 'greedy',
    ...(preview !== undefined ? { preview } : {}),
  });
  if (result.errors.length > 0) {
    const [first] = result.errors;
    const row =
      typeof first.row === 'number' ? ` (row ${first.row + 1})` : '';
    return {
      rows: result.data,
      error: `${first.message || first.code}${row}`,
    };
  }
  return { rows: result.data, error: null };
}

function detectDelimiter(input: string): string | null {
  for (const candidate of DELIMITERS) {
    const rows = parseRows(input, candidate, 5).rows;
    if (rows.length > 0 && rows[0].length > 1) return candidate;
  }
  return null;
}

function validateRows(rows: string[][]): { ok: true } | { ok: false; message: string } {
  const width = rows[0].length;
  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i].length !== width) {
      return {
        ok: false,
        message: `Row ${i + 1} has ${rows[i].length} column(s); expected ${width}`,
      };
    }
  }
  return { ok: true };
}

function csvToJson(input: string, delimiterOption: string): TransformResult {
  const cleaned = stripBom(input);
  const delimiter =
    delimiterOption === 'auto' ? detectDelimiter(cleaned) : delimiterOption;
  if (!delimiter) {
    return {
      status: 'error',
      error: { message: 'Could not detect a delimiter' },
    };
  }
  const parsed = parseRows(cleaned, delimiter);
  if (parsed.error !== null) {
    return { status: 'error', error: { message: parsed.error } };
  }
  const rows = parsed.rows;
  if (rows.length === 0) {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const validation = validateRows(rows);
  if (!validation.ok) {
    return { status: 'error', error: { message: validation.message } };
  }
  const [header, ...dataRows] = rows;
  const records = dataRows.map((row) => {
    const record: Record<string, string> = {};
    header.forEach((key, index) => {
      Object.defineProperty(record, key, {
        value: row[index],
        enumerable: true,
        configurable: true,
        writable: true,
      });
    });
    return record;
  });
  return { status: 'ok', output: JSON.stringify(records, null, 2) };
}

function jsonToCsv(input: string): TransformResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (error) {
    return {
      status: 'error',
      error: { message: error instanceof Error ? error.message : 'Invalid JSON' },
    };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {
      status: 'error',
      error: { message: 'Expected a non-empty JSON array of objects' },
    };
  }
  const isObjectRow = (row: unknown): row is Record<string, unknown> =>
    typeof row === 'object' && row !== null && !Array.isArray(row);
  if (!parsed.every(isObjectRow)) {
    return {
      status: 'error',
      error: { message: 'Expected every array item to be an object' },
    };
  }
  return { status: 'ok', output: Papa.unparse(parsed) };
}

export function convertCsv(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const direction = String(options.direction ?? 'csv-to-json');
  if (direction === 'json-to-csv') return jsonToCsv(input);
  const delimiter = String(options.delimiter ?? 'auto');
  return csvToJson(input, delimiter);
}

const tool: ToolModule = {
  id: 'csv-json',
  name: 'CSV ⇄ JSON',
  category: 'Format & convert',
  description:
    'Convert CSV to JSON and JSON to CSV, preserving leading zeros.',
  keywords: ['csv', 'json', 'spreadsheet', 'comma', 'convert'],
  sample: 'id,name\n007,Ada\n008,Lin',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'csv-to-json', label: 'CSV → JSON' },
        { value: 'json-to-csv', label: 'JSON → CSV' },
      ],
      default: 'csv-to-json',
    },
    {
      key: 'delimiter',
      label: 'Delimiter',
      kind: 'select',
      choices: [
        { value: 'auto', label: 'Auto-detect' },
        { value: ',', label: 'Comma' },
        { value: ';', label: 'Semicolon' },
        { value: '\t', label: 'Tab' },
        { value: '|', label: 'Pipe' },
      ],
      default: 'auto',
    },
  ],
  transform: convertCsv,
};

export default tool;
