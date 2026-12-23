import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function titleCaseWord(word: string): string {
  const lower = word.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function formatHashtags(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const preserveCase = Boolean(options.preserveCase);

  const hashtags: string[] = [];
  for (const line of input.split('\n')) {
    if (line.trim() === '') continue;
    const words = line
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map((word) => (preserveCase ? word : titleCaseWord(word)));
    if (words.length === 0) continue;
    hashtags.push(`#${words.join('')}`);
  }

  if (hashtags.length === 0) {
    return fail('No valid topics found in input');
  }
  return { status: 'ok', output: hashtags.join('\n') };
}

const tool: ToolModule = {
  id: 'hashtag-formatter',
  name: 'Hashtag Formatter',
  category: 'Text',
  description:
    'Turn each line of topics into a CamelCase hashtag, stripping spaces and punctuation.',
  keywords: ['hashtag', 'tag', 'camelcase', 'topics', 'social'],
  sample: 'open source\nmachine learning\nhello, world!',
  outputExtension: '.txt',
  options: [
    {
      key: 'preserveCase',
      label: 'Preserve original word casing',
      kind: 'checkbox',
      default: false,
    },
  ],
  transform: formatHashtags,
};

export default tool;
