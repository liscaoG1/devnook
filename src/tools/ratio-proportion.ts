import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmtSig = (n: number): string => String(Number(n.toPrecision(10)));

/** Decimal rounded to 10 places, trailing zeros trimmed. */
function fmtDecimal(n: number): string {
  let s = n.toFixed(10);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

interface DecimalTerm {
  scaled: bigint; // value * 10^places
  places: number;
}

function parseDecimalTerm(text: string): DecimalTerm | string {
  const t = text.trim();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) {
    return `"${t}" is not a number`;
  }
  const places = (m[3] ?? '').length;
  const digits = `${m[2] || '0'}${m[3] ?? ''}`.replace(/^0+(?=\d)/, '');
  const scaled = BigInt(digits === '' ? '0' : digits) * (m[1] === '-' ? -1n : 1n);
  return { scaled, places };
}

function simplifyRatio(input: string): TransformResult {
  const parts = input.split(':');
  if (parts.length !== 2) return fail('Enter a ratio as "a:b"');
  const first = parseDecimalTerm(parts[0]);
  if (typeof first === 'string') return fail(first);
  const second = parseDecimalTerm(parts[1]);
  if (typeof second === 'string') return fail(second);

  // Bring both terms to a common scale, then reduce as integers.
  const maxPlaces = Math.max(first.places, second.places);
  let a = first.scaled * 10n ** BigInt(maxPlaces - first.places);
  let b = second.scaled * 10n ** BigInt(maxPlaces - second.places);
  if (b === 0n) return fail('Second number in the ratio cannot be zero');
  if (a === 0n) {
    return { status: 'ok', output: '0:1 (0)' };
  }
  const g = gcd(a, b);
  a /= g;
  b /= g;
  if (b < 0n) {
    a = -a;
    b = -b;
  }
  const decimal = Number(a) / Number(b);
  return { status: 'ok', output: `${a}:${b} (${fmtDecimal(decimal)})` };
}

function solveProportion(input: string): TransformResult {
  const parts = input.split(':');
  if (parts.length !== 3) return fail('Enter three numbers as "a:b:c"');
  const values: number[] = [];
  for (const part of parts) {
    const term = part.trim();
    const value = Number(term);
    if (term === '' || !Number.isFinite(value)) return fail(`"${term}" is not a number`);
    values.push(value);
  }
  const [a, b, c] = values;
  if (b === 0) return fail('Second number (b) cannot be zero');
  if (a === 0) return fail('First number (a) cannot be zero');
  const x = (b * c) / a;
  if (!Number.isFinite(x)) return fail('Result is not finite');
  return { status: 'ok', output: `x = ${fmtSig(x)}` };
}

export function calculateRatioProportion(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const mode = String(options.mode ?? 'simplify');
  return mode === 'solve' ? solveProportion(input) : simplifyRatio(input);
}

const tool: ToolModule = {
  id: 'ratio-proportion',
  name: 'Ratio & Proportion Calculator',
  category: 'Calculators',
  description:
    'Simplify a ratio a:b to lowest terms (with its decimal value), or solve a/b = c/x for x given a:b:c.',
  keywords: ['ratio', 'proportion', 'simplify', 'solve', 'compare'],
  sample: '12:18',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'simplify', label: 'Simplify ratio a:b' },
        { value: 'solve', label: 'Solve proportion a:b:c (a/b = c/x)' },
      ],
      default: 'simplify',
    },
  ],
  transform: calculateRatioProportion,
};

export default tool;
