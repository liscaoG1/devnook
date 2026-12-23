import { marked } from 'marked';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export async function markdownToHtml(
  input: string,
  _options: ToolOptions,
): Promise<TransformResult> {
  if (input.trim() === '') return fail('Input is empty');
  try {
    const html = String(await marked.parse(input));
    return { status: 'ok', output: html };
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'Failed to convert Markdown');
  }
}

const tool: ToolModule = {
  id: 'markdown-to-html',
  name: 'Markdown to HTML',
  category: 'Text',
  description: 'Convert Markdown to an HTML string.',
  keywords: ['markdown', 'html', 'md', 'convert'],
  sample: '# Title\n\nSome **bold** text.',
  outputExtension: '.html',
  options: [],
  transform: markdownToHtml,
};

export default tool;
