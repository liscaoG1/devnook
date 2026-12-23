import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const trimNum = (n: number): string => String(Math.round(n * 10000) / 10000);

function parseNumber(text: string | undefined, label: string): number | TransformResult {
  if (text === undefined || text.trim() === '') return fail(`${label} is empty`);
  const value = Number(text.trim().replace(/%$/, '').replace(/,/g, ''));
  if (!Number.isFinite(value)) return fail(`${label} "${text}" is not a number`);
  return value;
}

export function calculatePercentage(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  const mode = String(options.mode ?? 'of');
  const first = parseNumber(input, 'First input');
  if (typeof first !== 'number') return first;
  const second = parseNumber(secondary, 'Second input');
  if (typeof second !== 'number') return second;

  if (mode === 'what-percent') {
    if (second === 0) return fail('Cannot calculate a percentage of zero');
    return {
      status: 'ok',
      output: `${trimNum((first / second) * 100)}%`,
    };
  }
  if (mode === 'change') {
    if (first === 0) return fail('Cannot calculate percentage change from zero');
    const change = ((second - first) / Math.abs(first)) * 100;
    const word = change > 0 ? 'increase' : change < 0 ? 'decrease' : 'no change';
    return {
      status: 'ok',
      output: `${word} of ${trimNum(Math.abs(change))}% (${trimNum(first)} → ${trimNum(second)})`,
    };
  }
  // of
  return {
    status: 'ok',
    output: `${trimNum(first)}% of ${trimNum(second)} = ${trimNum((first / 100) * second)}`,
  };
}

const tool: ToolModule = {
  id: 'percentage-calculator',
  name: 'Percentage Calculator',
  category: 'Calculators',
  description: 'Percent-of, what-percent, and percentage change between two numbers.',
  keywords: ['percentage', 'percent', 'change', 'calculator'],
  sample: '15',
  secondarySample: '200',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'of', label: '% of second input' },
        { value: 'what-percent', label: 'First as % of second' },
        { value: 'change', label: 'Percentage change' },
      ],
      default: 'of',
    },
  ],
  transform: calculatePercentage,
};

export default tool;
