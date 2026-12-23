import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed; -0 becomes 0. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

export function solveQuadratic(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
  const values: number[] = [];
  for (const token of tokens) {
    const value = Number(token);
    if (!Number.isFinite(value)) return fail(`"${token}" is not a number`);
    values.push(value);
  }
  if (values.length !== 3) {
    return fail('Enter exactly three numbers (a, b, c)');
  }
  const [a, b, c] = values;
  if (a === 0) return fail('Coefficient "a" cannot be zero (not a quadratic equation)');

  const discriminant = b * b - 4 * a * c;
  const realPart = -b / (2 * a);

  if (discriminant > 0) {
    const sqrtD = Math.sqrt(discriminant);
    const x1 = (-b + sqrtD) / (2 * a);
    const x2 = (-b - sqrtD) / (2 * a);
    return { status: 'ok', output: `x1 = ${fmt(x1)}\nx2 = ${fmt(x2)}` };
  }
  if (discriminant === 0) {
    return { status: 'ok', output: `x = ${fmt(realPart)}` };
  }
  // Complex conjugate pair: (real + imag i) and (real - imag i).
  const imag = Math.sqrt(-discriminant) / (2 * Math.abs(a));
  return {
    status: 'ok',
    output: `x1 = (${fmt(realPart)} + ${fmt(imag)}i)\nx2 = (${fmt(realPart)} - ${fmt(imag)}i)`,
  };
}

const tool: ToolModule = {
  id: 'quadratic-solver',
  name: 'Quadratic Equation Solver',
  category: 'Calculators',
  description:
    'Solve ax^2 + bx + c = 0 for three coefficients a, b, c (lines, commas, or spaces). Real roots are listed as x1/x2; complex roots as (real ± imag i).',
  keywords: ['quadratic', 'equation', 'discriminant', 'roots', 'solver'],
  sample: '1 -3 2',
  outputExtension: '.txt',
  options: [],
  transform: solveQuadratic,
};

export default tool;
