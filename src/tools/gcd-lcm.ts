import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

export function calculateGcdLcm(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
  const values: bigint[] = [];
  for (const token of tokens) {
    if (!/^-?\d+$/.test(token)) return fail(`"${token}" is not an integer`);
    values.push(BigInt(token));
  }
  if (values.length < 2) {
    return fail('Enter at least two integers');
  }
  let g = values[0];
  let l = values[0];
  for (const value of values.slice(1)) {
    g = gcd(g, value);
    l = g === 0n || value === 0n || l === 0n ? 0n : (l / gcd(l, value)) * value;
    if (l < 0n) l = -l;
  }
  return { status: 'ok', output: `GCD: ${g}\nLCM: ${l}` };
}

const tool: ToolModule = {
  id: 'gcd-lcm',
  name: 'GCD & LCM Calculator',
  category: 'Calculators',
  description: 'Greatest common divisor and least common multiple of integers.',
  keywords: ['gcd', 'lcm', 'greatest common divisor', 'least common multiple'],
  sample: '12 18 30',
  outputExtension: '.txt',
  options: [],
  transform: calculateGcdLcm,
};

export default tool;
