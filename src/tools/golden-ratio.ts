import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

const PHI = (1 + Math.sqrt(5)) / 2;

export function calculateGoldenRatio(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const text = input.trim();
  const value = Number(text);
  if (!Number.isFinite(value)) return fail(`"${text}" is not a number`);
  if (value <= 0) return fail('Value must be greater than zero');

  const lines = [
    `Larger part: ${fmt(value)}`,
    `Smaller part: ${fmt(value / PHI)}`,
  ];
  for (let k = -2; k <= 3; k++) {
    lines.push(`value × φ^${k}: ${fmt(value * Math.pow(PHI, k))}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'golden-ratio',
  name: 'Golden Ratio Calculator',
  category: 'Calculators',
  description:
    'Golden-ratio split of a value: the smaller part (value/φ) and φ-scale steps from φ^-2 to φ^3.',
  keywords: ['golden ratio', 'phi', 'fibonacci', 'proportion'],
  sample: '10',
  outputExtension: '.txt',
  options: [],
  transform: calculateGoldenRatio,
};

export default tool;
