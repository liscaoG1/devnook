import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export type SqlQuoteStyle = 'single' | 'double' | 'none';

export function quoteSqlValue(value: string, style: SqlQuoteStyle): string {
  switch (style) {
    case 'double':
      return `"${value.replace(/"/g, '""')}"`;
    case 'none':
      return value;
    case 'single':
    default:
      return `'${value.replace(/'/g, "''")}'`;
  }
}

function normaliseStyle(raw: unknown): SqlQuoteStyle {
  const value = String(raw ?? 'single');
  return value === 'double' || value === 'none' ? value : 'single';
}

export function sqlInClause(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');

  const values = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (values.length === 0) return fail('Input is empty');

  const style = normaliseStyle(options.quote);
  const rawChunk = Number(options.chunk ?? 0);
  const chunk = Number.isFinite(rawChunk) ? Math.floor(rawChunk) : 0;

  const formatted = values.map((value) => quoteSqlValue(value, style));
  const groups: string[] = [];
  if (chunk <= 0) {
    groups.push(`IN (${formatted.join(', ')})`);
  } else {
    for (let i = 0; i < formatted.length; i += chunk) {
      groups.push(`IN (${formatted.slice(i, i + chunk).join(', ')})`);
    }
  }
  return { status: 'ok', output: groups.join('\n') };
}

const tool: ToolModule = {
  id: 'sql-in-clause',
  name: 'SQL IN Clause Generator',
  category: 'Format & convert',
  description:
    'Turn a list of values (one per line) into SQL IN clauses, optionally chunked.',
  keywords: ['sql', 'in clause', 'list', 'quote', 'where'],
  sample: 'apple\nbanana\norange',
  outputExtension: '.sql',
  options: [
    {
      key: 'quote',
      label: 'Quote style',
      kind: 'select',
      choices: [
        { value: 'single', label: 'Single' },
        { value: 'double', label: 'Double' },
        { value: 'none', label: 'None' },
      ],
      default: 'single',
    },
    {
      key: 'chunk',
      label: 'Values per IN clause (0 = all)',
      kind: 'number',
      default: 0,
    },
  ],
  transform: sqlInClause,
};

export default tool;
