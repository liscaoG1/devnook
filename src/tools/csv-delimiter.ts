import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

const DELIMITER_WORDS: Record<string, string> = {
  comma: ',',
  semicolon: ';',
  tab: '\t',
  pipe: '|',
  ',': ',',
  ';': ';',
  '\t': '\t',
  '|': '|',
};

function resolveDelimiter(
  value: ToolOptions[string] | undefined,
  fallback: string,
): { delimiter: string } | { error: string } {
  const raw = String(value ?? fallback);
  const delimiter = DELIMITER_WORDS[raw] ?? DELIMITER_WORDS[raw.toLowerCase()];
  if (delimiter === undefined) {
    return {
      error: `Unknown delimiter "${raw}" (expected comma, semicolon, tab, or pipe)`,
    };
  }
  return { delimiter };
}

export function convertCsvDelimiter(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const from = resolveDelimiter(options.from, 'comma');
  if ('error' in from) return fail(from.error);
  const to = resolveDelimiter(options.to, 'semicolon');
  if ('error' in to) return fail(to.error);

  const parsed = Papa.parse<string[]>(stripBom(input), {
    delimiter: from.delimiter,
    skipEmptyLines: 'greedy',
  });
  if (parsed.errors.length > 0) {
    const [first] = parsed.errors;
    const row = typeof first.row === 'number' ? ` (row ${first.row + 1})` : '';
    return fail(`${first.message || first.code}${row}`);
  }
  if (parsed.data.length === 0) return fail('Input is empty');

  return {
    status: 'ok',
    output: Papa.unparse(parsed.data, {
      delimiter: to.delimiter,
      newline: '\n',
    }),
  };
}

const tool: ToolModule = {
  id: 'csv-delimiter',
  name: 'CSV Delimiter Converter',
  category: 'Format & convert',
  description:
    'Convert CSV between comma, semicolon, tab, and pipe delimiters (covers CSV to TSV and back).',
  keywords: ['csv', 'delimiter', 'tsv', 'semicolon', 'pipe', 'convert'],
  sample: 'name,score\nAda,30\nBob,20',
  outputExtension: '.csv',
  options: [
    {
      key: 'from',
      label: 'From delimiter',
      kind: 'select',
      choices: [
        { value: 'comma', label: 'Comma' },
        { value: 'semicolon', label: 'Semicolon' },
        { value: 'tab', label: 'Tab' },
        { value: 'pipe', label: 'Pipe' },
      ],
      default: 'comma',
    },
    {
      key: 'to',
      label: 'To delimiter',
      kind: 'select',
      choices: [
        { value: 'comma', label: 'Comma' },
        { value: 'semicolon', label: 'Semicolon' },
        { value: 'tab', label: 'Tab' },
        { value: 'pipe', label: 'Pipe' },
      ],
      default: 'semicolon',
    },
  ],
  transform: convertCsvDelimiter,
};

export default tool;
