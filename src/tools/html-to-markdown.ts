import TurndownService from 'turndown';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function htmlToMarkdown(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const headingStyle =
    String(options.headingStyle ?? 'atx') === 'setext' ? 'setext' : 'atx';
  try {
    const service = new TurndownService({ headingStyle });
    return { status: 'ok', output: service.turndown(input) };
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Failed to convert HTML');
  }
}

const tool: ToolModule = {
  id: 'html-to-markdown',
  name: 'HTML to Markdown',
  category: 'Text',
  description: 'Convert HTML to Markdown.',
  keywords: ['html', 'markdown', 'md', 'convert'],
  sample: '<h1>Title</h1><p>Some <strong>bold</strong> text.</p>',
  outputExtension: '.md',
  options: [
    {
      key: 'headingStyle',
      label: 'Heading style',
      kind: 'select',
      choices: [
        { value: 'atx', label: 'ATX (#)' },
        { value: 'setext', label: 'Setext (===)' },
      ],
      default: 'atx',
    },
  ],
  transform: htmlToMarkdown,
};

export default tool;
