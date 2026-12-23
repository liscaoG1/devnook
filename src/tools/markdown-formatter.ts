import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const BULLETS = ['-', '*', '+'] as const;

export function markdownFormatter(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');

  const bulletOption = String(options.bullet ?? '-');
  const bullet = (BULLETS as readonly string[]).includes(bulletOption)
    ? bulletOption
    : '-';

  const lines = input
    .split(/\r?\n/)
    // Heading space: `#{1,6}` directly followed by a non-space, non-# char.
    // The (?![#]) guard also stops `##` alone from becoming `# #`.
    .map((line) => line.replace(/^(\s{0,3}#{1,6})(?![#\s])(\S)/, '$1 $2'))
    // Convert leading list markers, preserving indentation.
    .map((line) => line.replace(/^(\s*)[-*+]\s+/, `$1${bullet} `))
    // Trim trailing whitespace per line.
    .map((line) => line.replace(/[ \t]+$/, ''));

  // Collapse 3+ consecutive blank lines down to 2.
  const collapsed: string[] = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line === '') {
      blankRun += 1;
      if (blankRun > 2) continue;
    } else {
      blankRun = 0;
    }
    collapsed.push(line);
  }

  return { status: 'ok', output: collapsed.join('\n').trimEnd() };
}

const tool: ToolModule = {
  id: 'markdown-formatter',
  name: 'Markdown Formatter',
  category: 'Text',
  description:
    'Normalise Markdown: fix heading spacing, unify bullets, trim trailing spaces and collapse blank lines.',
  keywords: ['markdown', 'formatter', 'lint', 'headings', 'bullets'],
  sample: '#Title\n\nSome body text   \n\n\n\n* item one\n* item two',
  outputExtension: '.md',
  options: [
    {
      key: 'bullet',
      label: 'Bullet',
      kind: 'select',
      choices: [
        { value: '-', label: '-' },
        { value: '*', label: '*' },
        { value: '+', label: '+' },
      ],
      default: '-',
    },
  ],
  transform: markdownFormatter,
};

export default tool;
