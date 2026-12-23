import type { ToolModule, ToolOptions, TransformResult } from './types';

const MAX_N = 10000;

export function calculateFactorial(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
  const lines: string[] = [];
  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return {
        status: 'error',
        error: { message: `"${token}" is not a non-negative integer` },
      };
    }
    const n = Number(token);
    if (n > MAX_N) {
      return {
        status: 'error',
        error: { message: `${token} exceeds the maximum of ${MAX_N}` },
      };
    }
    let result = 1n;
    for (let i = 2; i <= n; i += 1) result *= BigInt(i);
    lines.push(`${n}! = ${result}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'factorial-calculator',
  name: 'Factorial Calculator',
  category: 'Calculators',
  description: 'Exact n! for large integers, one per line.',
  keywords: ['factorial', 'math', 'big integer', 'permutation'],
  sample: '5',
  outputExtension: '.txt',
  options: [],
  transform: calculateFactorial,
};

export default tool;
