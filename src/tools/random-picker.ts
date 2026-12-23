import type { ToolModule, ToolOptions, TransformResult } from './types';
import { randomInt } from './random-number';

export function pickRandom(input: string, options: ToolOptions): TransformResult {
  const items = input.split('\n').filter((l) => l.trim() !== '');
  if (items.length === 0) {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  let count = Math.trunc(Number(options.count ?? 1));
  if (!Number.isFinite(count) || count < 1) count = 1;
  const warnings: string[] = [];
  if (count > items.length) {
    count = items.length;
    warnings.push(`Count clamped to ${count} (the number of lines).`);
  }
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    status: 'ok',
    output: pool.slice(0, count).join('\n'),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'random-picker',
  name: 'Random Picker',
  category: 'Generate',
  description: 'Pick random lines fairly, without repetition.',
  keywords: ['random', 'picker', 'choose', 'shuffle', 'winner'],
  sample: 'ana\nbo\ncy\ndee',
  outputExtension: '.txt',
  options: [{ key: 'count', label: 'How many to pick', kind: 'number', default: 1 }],
  transform: pickRandom,
};

export default tool;
