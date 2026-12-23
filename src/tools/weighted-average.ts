import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

/** Round to 10 significant digits, trailing zeros trimmed. */
const fmt = (n: number): string => String(Number(n.toPrecision(10)));

export function calculateWeightedAverage(
  input: string,
  _options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const lines = input.split('\n').map((l) => l.trim()).filter(Boolean);
  let weightedSum = 0;
  let totalWeight = 0;
  let plainSum = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = line.split(':');
    if (parts.length !== 2) {
      return fail(`Line ${i + 1}: "${line}" is not in value:weight format`);
    }
    const value = Number(parts[0].trim());
    if (!Number.isFinite(value)) return fail(`Line ${i + 1}: value "${parts[0].trim()}" is not a number`);
    const weight = Number(parts[1].trim());
    if (!Number.isFinite(weight)) return fail(`Line ${i + 1}: weight "${parts[1].trim()}" is not a number`);
    weightedSum += value * weight;
    totalWeight += weight;
    plainSum += value;
  }
  if (totalWeight === 0) return fail('Total weight is zero');
  const weighted = weightedSum / totalWeight;
  const plain = plainSum / lines.length;
  return {
    status: 'ok',
    output: `Weighted average: ${fmt(weighted)}\nPlain average: ${fmt(plain)}`,
  };
}

const tool: ToolModule = {
  id: 'weighted-average',
  name: 'Weighted Average Calculator',
  category: 'Calculators',
  description:
    'Weighted mean from lines of "value:weight", plus the plain (unweighted) mean.',
  keywords: ['weighted average', 'mean', 'weights', 'average'],
  sample: '80:1\n90:3',
  outputExtension: '.txt',
  options: [],
  transform: calculateWeightedAverage,
};

export default tool;
