import type { ToolModule, ToolOptions, TransformResult } from './types';
import { parseDuration } from './duration-converter';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const fmt = (n: number): string => String(Number(n.toPrecision(10)));

const HUMAN_UNITS: Array<[string, number]> = [
  ['y', 31536000],
  ['d', 86400],
  ['h', 3600],
  ['m', 60],
  ['s', 1],
];

function toHuman(totalSeconds: number): string {
  if (totalSeconds === 0) return '0s';
  let remaining = totalSeconds;
  const parts: string[] = [];
  for (const [unit, seconds] of HUMAN_UNITS) {
    if (unit === 's') break;
    const value = Math.floor(remaining / seconds);
    if (value > 0) {
      parts.push(`${value}${unit}`);
      remaining -= value * seconds;
    }
  }
  if (remaining > 0 || parts.length === 0) parts.push(`${fmt(remaining)}s`);
  return parts.join(' ');
}

export function calculateTime(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  if (secondary === undefined || secondary.trim() === '') {
    return fail('Second input is empty');
  }
  const first = parseDuration(input.trim());
  if (typeof first !== 'number') return fail(first.error);
  const second = parseDuration(secondary.trim());
  if (typeof second !== 'number') return fail(second.error);

  const operation = String(options.operation ?? 'add');
  const total = operation === 'subtract' ? first - second : first + second;
  if (operation === 'subtract' && total < 0) {
    return fail('Result cannot be negative');
  }
  const rounded = Math.round(total * 1000) / 1000;
  return {
    status: 'ok',
    output: `Total seconds: ${fmt(rounded)}\nHuman: ${toHuman(total)}`,
  };
}

const tool: ToolModule = {
  id: 'time-calculator',
  name: 'Time Calculator',
  category: 'Calculators',
  description:
    'Add or subtract two durations (e.g. 1h30m, 01:30:00, 90s). Output is total seconds plus a human-readable form.',
  keywords: ['time', 'duration', 'add', 'subtract', 'seconds', 'elapsed'],
  sample: '1h',
  secondarySample: '30m',
  outputExtension: '.txt',
  options: [
    {
      key: 'operation',
      label: 'Operation',
      kind: 'select',
      choices: [
        { value: 'add', label: 'Add (first + second)' },
        { value: 'subtract', label: 'Subtract (first - second)' },
      ],
      default: 'add',
    },
  ],
  transform: calculateTime,
};

export default tool;
