import type { ToolModule, ToolOptions, TransformResult } from './types';

export function transformLines(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const mode = String(options.mode ?? 'dedupe');
  let lines = input.replace(/\r\n?/g, '\n').split('\n');
  // A trailing newline does not create a real final line.
  if (lines[lines.length - 1] === '') lines = lines.slice(0, -1);

  switch (mode) {
    case 'dedupe':
      lines = [...new Set(lines)];
      break;
    case 'sort': {
      const ci = Boolean(options.caseInsensitive);
      const descending = Boolean(options.descending);
      lines.sort((a, b) => {
        const x = ci ? a.toLowerCase() : a;
        const y = ci ? b.toLowerCase() : b;
        const cmp = x < y ? -1 : x > y ? 1 : 0;
        return descending ? -cmp : cmp;
      });
      break;
    }
    case 'reverse':
      lines.reverse();
      break;
    case 'remove-empty':
      lines = lines.filter((l) => l.trim() !== '');
      break;
    case 'trim':
      lines = lines.map((l) => l.trim());
      break;
    case 'shuffle': {
      for (let i = lines.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [lines[i], lines[j]] = [lines[j], lines[i]];
      }
      break;
    }
    case 'number':
      lines = lines.map((l, i) => `${i + 1}. ${l}`);
      break;
    case 'unnumber':
      lines = lines.map((l) => l.replace(/^\s*\d+[.)]\s+/, '').replace(/^\s*\d+:\s+/, ''));
      break;
    default:
      return { status: 'error', error: { message: `Unknown mode "${mode}"` } };
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'line-tools',
  name: 'Line Tools',
  category: 'Text',
  description: 'Dedupe, sort, reverse, trim, shuffle, or number lines of text.',
  keywords: ['lines', 'dedupe', 'sort', 'reverse', 'shuffle', 'trim', 'number'],
  sample: 'banana\nApple\nbanana\ncherry',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'dedupe', label: 'Remove duplicates' },
        { value: 'sort', label: 'Sort lines' },
        { value: 'reverse', label: 'Reverse lines' },
        { value: 'remove-empty', label: 'Remove empty lines' },
        { value: 'trim', label: 'Trim whitespace' },
        { value: 'shuffle', label: 'Shuffle lines' },
        { value: 'number', label: 'Add line numbers' },
        { value: 'unnumber', label: 'Remove line numbers' },
      ],
      default: 'dedupe',
    },
    { key: 'descending', label: 'Descending (sort)', kind: 'checkbox', default: false },
    { key: 'caseInsensitive', label: 'Case-insensitive (sort)', kind: 'checkbox', default: false },
  ],
  transform: transformLines,
};

export default tool;
