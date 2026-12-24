import { formatDialect, sql } from 'sql-formatter';
import type { ToolModule, ToolOptions, TransformResult } from './types';

export function formatSql(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const uppercase = options.uppercase !== false;
  try {
    return {
      status: 'ok',
      output: formatDialect(input, {
        dialect: sql,
        keywordCase: uppercase ? 'upper' : 'lower',
      }),
    };
  } catch (error) {
    return {
      status: 'error',
      error: {
        message: error instanceof Error ? error.message : 'Could not format SQL',
      },
    };
  }
}

const tool: ToolModule = {
  id: 'sql-formatter',
  name: 'SQL Formatter',
  category: 'Format & convert',
  description:
    'Format SQL queries readably without touching string literals.',
  keywords: ['sql', 'format', 'formatter', 'query', 'database'],
  sample: "select id, name from users where active = true and note = 'a;b'",
  outputExtension: '.sql',
  options: [
    {
      key: 'uppercase',
      label: 'Uppercase keywords',
      kind: 'checkbox',
      default: true,
    },
  ],
  transform: formatSql,
};

export default tool;
