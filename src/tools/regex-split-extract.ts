import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function regexSplitExtract(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const pattern = String(options.pattern ?? '');
  if (pattern.trim() === '') return fail('Pattern option is empty');
  const flagsRaw = String(options.flags ?? 'g');
  const flags = [...new Set(flagsRaw.split(''))].join('');
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Invalid regular expression');
  }
  const mode = String(options.mode ?? 'matches');

  if (mode === 'split') {
    return { status: 'ok', output: input.split(regex).join('\n') };
  }

  const globalRegex = regex.global
    ? regex
    : new RegExp(regex.source, `${regex.flags}g`);
  const matches = [...input.matchAll(globalRegex)];
  if (matches.length === 0) {
    return {
      status: 'ok',
      output: '',
      warnings: ['No matches found'],
    };
  }
  if (mode === 'groups') {
    const output = matches
      .map((m) => m.slice(1).map((g) => g ?? '').join('\t'))
      .join('\n');
    return { status: 'ok', output };
  }
  return { status: 'ok', output: matches.map((m) => m[0]).join('\n') };
}

const tool: ToolModule = {
  id: 'regex-split-extract',
  name: 'Regex Split & Extract',
  category: 'Test & compare',
  description: 'Split text on a regex, or pull every match / capture group into lines.',
  keywords: ['regex', 'split', 'extract', 'matches', 'capture'],
  sample: 'a1b22c333d',
  outputExtension: '.txt',
  options: [
    { key: 'pattern', label: 'Pattern', kind: 'text', default: '\\d+' },
    { key: 'flags', label: 'Flags', kind: 'text', default: 'g' },
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'matches', label: 'Matches' },
        { value: 'groups', label: 'Capture groups' },
        { value: 'split', label: 'Split' },
      ],
      default: 'matches',
    },
  ],
  transform: regexSplitExtract,
};

export default tool;
