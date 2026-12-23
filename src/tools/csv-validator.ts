import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

/**
 * Validate CSV text and report every issue found as text lines.
 * "Rows" in the valid summary counts data rows (header excluded).
 */
export function validateCsv(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const parsed = Papa.parse<string[]>(stripBom(input), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  const rows = parsed.data;
  if (rows.length === 0) return fail('Input is empty');

  const issues: string[] = [];

  for (const error of parsed.errors) {
    const line = typeof error.row === 'number' ? error.row + 1 : 1;
    const detail = error.message || error.code || 'Parse error';
    issues.push(`Line ${line}: ${detail} (${error.code})`);
  }

  const [header, ...dataRows] = rows;
  const seen = new Map<string, number>();
  header.forEach((cell, index) => {
    const name = cell.trim();
    if (name === '') {
      issues.push(`Line 1: empty header at column ${index + 1}`);
      return;
    }
    if (seen.has(name)) {
      issues.push(`Line 1: duplicate header "${name}" at column ${index + 1}`);
    } else {
      seen.set(name, index + 1);
    }
  });

  dataRows.forEach((row, index) => {
    if (row.length !== header.length) {
      issues.push(
        `Line ${index + 2}: expected ${header.length} field(s), found ${row.length}`,
      );
    }
  });

  if (issues.length === 0) {
    return {
      status: 'ok',
      output: `Valid CSV: ${dataRows.length} rows, ${header.length} columns`,
    };
  }
  return {
    status: 'ok',
    output: [
      `Invalid CSV: ${issues.length} issue(s) found`,
      ...issues,
    ].join('\n'),
  };
}

const tool: ToolModule = {
  id: 'csv-validator',
  name: 'CSV Validator',
  category: 'Format & convert',
  description:
    'Validate CSV text and report ragged rows, duplicate or empty headers, and parser errors; a clean CSV gets a rows/columns summary.',
  keywords: ['csv', 'validate', 'check', 'ragged', 'headers', 'lint'],
  sample: 'name,score\nAda,30\nBob,20',
  outputExtension: '.txt',
  options: [],
  transform: validateCsv,
};

export default tool;
