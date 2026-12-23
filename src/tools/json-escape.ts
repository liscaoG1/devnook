import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function escapeJson(input: string, options: ToolOptions): TransformResult {
  if (input === '') return fail('Input is empty');
  const direction = String(options.direction ?? 'escape');

  if (direction === 'unescape') {
    let data: unknown;
    try {
      data = JSON.parse(input);
    } catch {
      return fail('Input is not a valid JSON string literal');
    }
    if (typeof data !== 'string') {
      return fail('Input must be a JSON string literal (a quoted string)');
    }
    // JSON.parse accepts leading/trailing whitespace only around the value;
    // ensure nothing but whitespace surrounds the literal.
    return { status: 'ok', output: data };
  }

  return { status: 'ok', output: JSON.stringify(input) };
}

const tool: ToolModule = {
  id: 'json-escape',
  name: 'JSON Escape ⇄ Unescape',
  category: 'Format & convert',
  description: 'Turn text into a JSON string literal or decode one back to text.',
  keywords: ['json', 'escape', 'unescape', 'string', 'literal'],
  sample: 'say "hi"',
  outputExtension: '.txt',
  options: [
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'escape', label: 'Escape to JSON string' },
        { value: 'unescape', label: 'Unescape JSON string' },
      ],
      default: 'escape',
    },
  ],
  transform: escapeJson,
};

export default tool;
