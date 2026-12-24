import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const fmt = (n: number): string => String(Math.round(n * 10000) / 10000);

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const rank = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  const frac = rank - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

export function calculateStatistics(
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
  const sorted = [...values].sort((a, b) => a - b);
  const count = values.length;
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / count;
  const median = percentile(sorted, 50);

  const frequencies = new Map<number, number>();
  for (const v of values) frequencies.set(v, (frequencies.get(v) ?? 0) + 1);
  let maxFreq = 0;
  for (const freq of frequencies.values()) {
    if (freq > maxFreq) maxFreq = freq;
  }
  const modes = [...frequencies.entries()]
    .filter(([, c]) => c === maxFreq)
    .map(([v]) => v)
    .sort((a, b) => a - b);
  const modeText = maxFreq > 1 ? modes.map(fmt).join(', ') : 'none';

  const squared = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const popStd = Math.sqrt(squared / count);
  const sampleStd = count > 1 ? Math.sqrt(squared / (count - 1)) : 0;

  const output = [
    `Count: ${count}`,
    `Sum: ${fmt(sum)}`,
    `Mean: ${fmt(mean)}`,
    `Median: ${fmt(median)}`,
    `Mode: ${modeText}`,
    `Min: ${fmt(sorted[0])}`,
    `Max: ${fmt(sorted[sorted.length - 1])}`,
    `Range: ${fmt(sorted[sorted.length - 1] - sorted[0])}`,
    `Population variance: ${fmt(squared / count)}`,
    `Population stddev: ${fmt(popStd)}`,
    `Sample stddev: ${fmt(sampleStd)}`,
    `Q1: ${fmt(percentile(sorted, 25))}`,
    `Q3: ${fmt(percentile(sorted, 75))}`,
    `P10: ${fmt(percentile(sorted, 10))}`,
    `P90: ${fmt(percentile(sorted, 90))}`,
    `P95: ${fmt(percentile(sorted, 95))}`,
    `P99: ${fmt(percentile(sorted, 99))}`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'statistics-calculator',
  name: 'Statistics Calculator',
  category: 'Calculators',
  description: 'Mean, median, mode, variance, stddev, quartiles, and percentiles.',
  keywords: ['statistics', 'mean', 'median', 'mode', 'stddev', 'percentile'],
  sample: '2 4 4 4 5 5 7 9',
  outputExtension: '.txt',
  options: [],
  transform: calculateStatistics,
};

export default tool;
