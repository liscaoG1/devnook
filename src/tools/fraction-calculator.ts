import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

interface Fraction {
  num: bigint;
  den: bigint; // always > 0, fraction fully reduced
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

function makeFraction(num: bigint, den: bigint): Fraction {
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  if (n === 0n) return { num: 0n, den: 1n };
  const g = gcd(n, d);
  return { num: n / g, den: d / g };
}

function parseFraction(text: string): Fraction | string {
  const t = text.trim();
  // Mixed number: w n/d, sign applies to the whole value.
  let m = /^([+-]?\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (m) {
    const whole = BigInt(m[1]);
    const n = BigInt(m[2]);
    const d = BigInt(m[3]);
    if (d === 0n) return `Zero denominator in "${t}"`;
    const sign = whole < 0n ? -1n : 1n;
    const absWhole = whole < 0n ? -whole : whole;
    return makeFraction(sign * (absWhole * d + n), d);
  }
  m = /^([+-]?\d+)\/([+-]?\d+)$/.exec(t);
  if (m) {
    const d = BigInt(m[2]);
    if (d === 0n) return `Zero denominator in "${t}"`;
    return makeFraction(BigInt(m[1]), d);
  }
  if (/^[+-]?\d+$/.test(t)) return makeFraction(BigInt(t), 1n);
  return `"${t}" is not a valid fraction`;
}

/** Decimal rounded to 10 places using BigInt scaled division, trailing zeros trimmed. */
function fmtDecimal(f: Fraction): string {
  if (f.num === 0n) return '0';
  const negative = f.num < 0n;
  const absNum = negative ? -f.num : f.num;
  const scale = 10_000_000_000n; // 10^10
  const scaledNumerator = absNum * scale;
  let q = scaledNumerator / f.den;
  const rem = scaledNumerator % f.den;
  if (rem * 2n >= f.den) {
    q += 1n;
  }
  if (q === 0n) return '0';
  const intPart = q / scale;
  const fracPart = q % scale;
  const sign = negative ? '-' : '';
  if (fracPart === 0n) return `${sign}${intPart}`;
  const fracStr = fracPart.toString().padStart(10, '0').replace(/0+$/, '');
  return `${sign}${intPart}.${fracStr}`;
}

function formatFraction(f: Fraction): string {
  const frac = f.den === 1n ? `${f.num}` : `${f.num}/${f.den}`;
  return `${frac} (${fmtDecimal(f)})`;
}

export function calculateFraction(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  if (secondary === undefined || secondary.trim() === '') {
    return fail('Second input is empty');
  }
  const a = parseFraction(input);
  if (typeof a === 'string') return fail(a);
  const b = parseFraction(secondary);
  if (typeof b === 'string') return fail(b);

  const operation = String(options.operation ?? 'add');
  let result: Fraction;
  switch (operation) {
    case 'subtract':
      result = makeFraction(a.num * b.den - b.num * a.den, a.den * b.den);
      break;
    case 'multiply':
      result = makeFraction(a.num * b.num, a.den * b.den);
      break;
    case 'divide':
      if (b.num === 0n) return fail('Cannot divide by a zero fraction');
      result = makeFraction(a.num * b.den, a.den * b.num);
      break;
    case 'add':
    default:
      result = makeFraction(a.num * b.den + b.num * a.den, a.den * b.den);
      break;
  }
  return { status: 'ok', output: formatFraction(result) };
}

const tool: ToolModule = {
  id: 'fraction-calculator',
  name: 'Fraction Calculator',
  category: 'Calculators',
  description:
    'Add, subtract, multiply, and divide fractions (a/b, mixed w n/d, or integers). Output is the simplified fraction plus its decimal value.',
  keywords: ['fraction', 'add', 'subtract', 'multiply', 'divide', 'mixed number'],
  sample: '1/2',
  secondarySample: '1/3',
  outputExtension: '.txt',
  options: [
    {
      key: 'operation',
      label: 'Operation',
      kind: 'select',
      choices: [
        { value: 'add', label: 'Add' },
        { value: 'subtract', label: 'Subtract (second from first)' },
        { value: 'multiply', label: 'Multiply' },
        { value: 'divide', label: 'Divide (first by second)' },
      ],
      default: 'add',
    },
  ],
  transform: calculateFraction,
};

export default tool;
