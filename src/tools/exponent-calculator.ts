import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

export function calculateExponent(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const baseText = input.trim();
  const base = Number(baseText);
  if (!Number.isFinite(base)) return fail(`"${baseText}" is not a number`);

  const operation = String(options.operation ?? 'pow');
  const exponent = Number(options.exponent ?? 2);
  if (!Number.isFinite(exponent)) return fail('Exponent is not a number');

  if (operation === 'root') {
    if (exponent === 0) return fail('Root index cannot be zero');
    let result: number;
    if (base < 0) {
      if (!Number.isInteger(exponent)) {
        return fail('Cannot take a non-integer root of a negative number');
      }
      if (exponent % 2 === 0) {
        return fail('Cannot take an even root of a negative number');
      }
      // Odd integer root of a negative base is a real negative number.
      result = -Math.pow(-base, 1 / exponent);
    } else {
      result = Math.pow(base, 1 / exponent);
    }
    if (Number.isNaN(result)) return fail('Result is not a real number');
    if (!Number.isFinite(result)) return fail('Result is not finite');
    return { status: 'ok', output: fmt(result) };
  }

  // pow: exact BigInt path for integer bases and non-negative integer
  // exponents up to 1000.
  if (
    /^[+-]?\d+$/.test(baseText) &&
    Number.isInteger(exponent) &&
    exponent >= 0 &&
    exponent <= 1000
  ) {
    return { status: 'ok', output: (BigInt(baseText) ** BigInt(exponent)).toString() };
  }

  const result = Math.pow(base, exponent);
  if (Number.isNaN(result)) return fail('Result is not a real number');
  if (!Number.isFinite(result)) return fail('Result is not finite');
  return { status: 'ok', output: fmt(result) };
}

const tool: ToolModule = {
  id: 'exponent-calculator',
  name: 'Exponent & Root Calculator',
  category: 'Calculators',
  description:
    'Raise a number to a power or take its root. Non-negative integer powers (exponent up to 1000) on integer bases are exact via BigInt.',
  keywords: ['exponent', 'power', 'root', 'square', 'cube', 'pow', 'nth root'],
  sample: '2',
  outputExtension: '.txt',
  options: [
    {
      key: 'operation',
      label: 'Operation',
      kind: 'select',
      choices: [
        { value: 'pow', label: 'Power (base ^ exponent)' },
        { value: 'root', label: 'Root (exponent-th root of base)' },
      ],
      default: 'pow',
    },
    {
      key: 'exponent',
      label: 'Exponent / root index',
      kind: 'number',
      default: 2,
    },
  ],
  transform: calculateExponent,
};

export default tool;
