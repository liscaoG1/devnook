import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const REPLACEMENTS: Record<string, string> = {
  // Curly / typographic single quotes and apostrophes.
  '\u2018': "'",
  '\u2019': "'",
  '\u201a': "'",
  '\u201b': "'",
  '\u2039': "'",
  '\u203a': "'",
  '\u2032': "'",
  // Curly double quotes.
  '\u201c': '"',
  '\u201d': '"',
  '\u201e': '"',
  '\u00ab': '"',
  '\u00bb': '"',
  '\u2033': '"',
  // Dashes.
  '\u2013': '-',
  '\u2014': '-',
  '\u2015': '-',
  '\u2212': '-',
  // Ellipsis.
  '\u2026': '...',
};

const SMART_CHARS = new RegExp(
  `[${Object.keys(REPLACEMENTS).join('')}]`,
  'g',
);

export function convertSmartQuotes(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const output = input.replace(SMART_CHARS, (ch) => REPLACEMENTS[ch] ?? ch);
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'smart-quotes',
  name: 'Smart Quotes to Straight',
  category: 'Text',
  description:
    'Replace curly quotes and apostrophes, en/em dashes, and ellipses with their ASCII equivalents.',
  keywords: ['smart quotes', 'curly', 'quotes', 'apostrophe', 'dash', 'ellipsis', 'typographic'],
  sample: '“Don’t worry,” she said—then paused… ‘It’ll be fine.’',
  outputExtension: '.txt',
  options: [],
  transform: convertSmartQuotes,
};

export default tool;
