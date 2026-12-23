import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function parseBigInt(text: string | undefined, label: string): bigint | TransformResult {
  if (text === undefined || text.trim() === '') return fail(`${label} is empty`);
  const trimmed = text.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return fail(`"${trimmed}" is not an integer`);
  return BigInt(trimmed);
}

export function calculateModulo(
  input: string,
  _options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const dividend = parseBigInt(input, 'Dividend');
  if (typeof dividend !== 'bigint') return dividend;
  const divisor = parseBigInt(secondary, 'Divisor');
  if (typeof divisor !== 'bigint') return divisor;
  if (divisor === 0n) return fail('Divisor cannot be zero');
  // BigInt division truncates toward zero, so the remainder takes the
  // sign of the dividend (e.g. -17 % 5 === -2n, quotient -3n).
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  return {
    status: 'ok',
    output: `Quotient: ${quotient}\nRemainder: ${remainder}`,
  };
}

const tool: ToolModule = {
  id: 'modulo-calculator',
  name: 'Modulo Calculator',
  category: 'Calculators',
  description:
    'Integer quotient and remainder with truncation-toward-zero semantics: the remainder takes the sign of the dividend (e.g. -17 mod 5 = -2). Exact for big integers.',
  keywords: ['modulo', 'mod', 'remainder', 'quotient', 'division'],
  sample: '17',
  secondarySample: '5',
  outputExtension: '.txt',
  options: [],
  transform: calculateModulo,
};

export default tool;
