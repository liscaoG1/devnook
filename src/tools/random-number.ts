import type { ToolModule, ToolOptions, TransformResult } from './types';

export function randomInt(min: number, max: number): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
    throw new RangeError('Min and max must be safe integers with min <= max');
  }
  const range = max - min + 1;
  if (!Number.isSafeInteger(range) || range <= 0) {
    throw new RangeError('Range exceeds maximum safe integer');
  }
  if (range === 1) return min;
  if (range <= 0x1_0000_0000) {
    const bits = new Uint32Array(1);
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    let value = limit;
    while (value >= limit) {
      crypto.getRandomValues(bits);
      value = bits[0];
    }
    return min + (value % range);
  }
  const words = new Uint32Array(2);
  const rangeBig = BigInt(range);
  const limit = ((1n << 64n) / rangeBig) * rangeBig;
  let value = limit;
  while (value >= limit) {
    crypto.getRandomValues(words);
    value = (BigInt(words[0]) << 32n) | BigInt(words[1]);
  }
  return min + Number(value % rangeBig);
}

export function randomNumbers(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const min = Math.trunc(Number(options.min ?? 1));
  const max = Math.trunc(Number(options.max ?? 100));
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    return { status: 'error', error: { message: 'Min and max must be safe integers' } };
  }
  if (min > max) {
    return { status: 'error', error: { message: 'Min must be <= max' } };
  }
  const range = max - min + 1;
  if (!Number.isSafeInteger(range) || range <= 0) {
    return {
      status: 'error',
      error: { message: 'Range exceeds maximum safe integer' },
    };
  }
  const warnings: string[] = [];
  let count = Math.trunc(Number(options.count ?? 10));
  if (!Number.isFinite(count) || count < 1) count = 1;
  if (count > 10000) {
    count = 10000;
    warnings.push('Count clamped to 10000.');
  }
  const unique = Boolean(options.unique);
  if (unique && range < count) {
    return {
      status: 'error',
      error: {
        message: `Cannot pick ${count} unique values from a range of ${range}`,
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
