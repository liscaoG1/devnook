import type { ToolModule, ToolOptions, TransformResult } from './types';

export function randomInt(min: number, max: number): number {
  const range = max - min + 1;
  const bits = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  let value = limit;
  while (value >= limit) {
    crypto.getRandomValues(bits);
    value = bits[0];
  }
  return min + (value % range);
}

export function randomNumbers(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const min = Math.trunc(Number(options.min ?? 1));
  const max = Math.trunc(Number(options.max ?? 100));
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { status: 'error', error: { message: 'Min and max must be numbers' } };
  }
  if (min > max) {
    return { status: 'error', error: { message: 'Min must be <= max' } };
  }
  const warnings: string[] = [];
  let count = Math.trunc(Number(options.count ?? 10));
  if (!Number.isFinite(count) || count < 1) count = 1;
  if (count > 10000) {
    count = 10000;
    warnings.push('Count clamped to 10000.');
  }
  const unique = Boolean(options.unique);
  if (unique && max - min + 1 < count) {
    return {
      status: 'error',
      error: {
        message: `Cannot pick ${count} unique values from a range of ${max - min + 1}`,
      },
    };
  }
  const values: number[] = [];
  const seen = new Set<number>();
  while (values.length < count) {
    const v = randomInt(min, max);
    if (unique && seen.has(v)) continue;
    seen.add(v);
    values.push(v);
  }
  return {
    status: 'ok',
    output: values.join('\n'),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'random-number',
  name: 'Random Number Generator',
  category: 'Generate',
  description: 'Secure random integers in any range, optionally unique.',
  keywords: ['random', 'number', 'generator', 'integers', 'dice'],
  sample: 'Generate numbers',
  outputExtension: '.txt',
  options: [
    { key: 'min', label: 'Minimum', kind: 'number', default: 1 },
    { key: 'max', label: 'Maximum', kind: 'number', default: 100 },
    { key: 'count', label: 'Count', kind: 'number', default: 10 },
    { key: 'unique', label: 'Unique values only', kind: 'checkbox', default: false },
  ],
  transform: randomNumbers,
};

export default tool;
