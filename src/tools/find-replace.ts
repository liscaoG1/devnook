import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function escapeRegExpLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findReplace(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const find = String(options.find ?? '');
  if (find === '') return fail('Find text is empty; set the Find option');
  const replacement = String(options.replace ?? '');
  const useRegex = Boolean(options.regex);
  const caseSensitive = options.caseSensitive !== false;

  let regex: RegExp;
  try {
    regex = useRegex
      ? new RegExp(find, `g${caseSensitive ? '' : 'i'}`)
      : new RegExp(
          escapeRegExpLiteral(find),
          `g${caseSensitive ? '' : 'i'}`,
        );
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid regular expression');
  }

  const counter = new RegExp(regex.source, regex.flags);
  const count = [...input.matchAll(counter)].length;
  const output = useRegex
    ? input.replace(regex, replacement)
    : input.replace(regex, () => replacement);
  return {
    status: 'ok',
    output,
    warnings: [`${count} replacement(s) made`],
  };
}

const tool: ToolModule = {
  id: 'find-replace',
  name: 'Find & Replace',
  category: 'Text',
  description: 'Find and replace text with plain or regex search.',
  keywords: ['find', 'replace', 'search', 'regex', 'substitute'],
  sample: 'hello world, hello devnook',
  outputExtension: '.txt',
  options: [
    { key: 'find', label: 'Find', kind: 'text', default: 'hello' },
    { key: 'replace', label: 'Replace with', kind: 'text', default: 'hi' },
    { key: 'regex', label: 'Regular expression', kind: 'checkbox', default: false },
    { key: 'caseSensitive', label: 'Case sensitive', kind: 'checkbox', default: true },
  ],
  transform: findReplace,
};

export default tool;
