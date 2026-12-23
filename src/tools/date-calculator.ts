import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const DAY_MS = 86_400_000;

function parseDate(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
}

function formatDate(date: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
    date.getUTCDay()
  ];
  return `${date.getUTCFullYear()}-${p(date.getUTCMonth() + 1)}-${p(date.getUTCDate())} (${weekday})`;
}

function businessDaysBetween(start: Date, end: Date): number {
  if (start.getTime() === end.getTime()) return 0;
  const direction = end.getTime() > start.getTime() ? 1 : -1;
  let count = 0;
  let cursor = new Date(start.getTime());
  while (cursor.getTime() !== end.getTime()) {
    cursor = new Date(cursor.getTime() + direction * DAY_MS);
    const day = cursor.getUTCDay();
    if (day >= 1 && day <= 5) count += 1;
  }
  return direction === 1 ? count : -count;
}

export function calculateDate(
  input: string,
  options: ToolOptions,
  secondary?: string,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const start = parseDate(input);
  if (!start) return fail(`Invalid date "${input.trim()}"; expected YYYY-MM-DD`);
  const mode = String(options.mode ?? 'difference');

  if (mode === 'add-days') {
    const daysRaw = Number(options.days ?? 0);
    const days = Number.isFinite(daysRaw) ? Math.trunc(daysRaw) : 0;
    const shifted = new Date(start.getTime() + days * DAY_MS);
    return { status: 'ok', output: formatDate(shifted) };
  }

  if (secondary === undefined || secondary.trim() === '') {
    return fail('Second input is empty; provide the end date');
  }
  const end = parseDate(secondary);
  if (!end) return fail(`Invalid end date "${secondary.trim()}"; expected YYYY-MM-DD`);

  const diffDays = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  const business = businessDaysBetween(start, end);
  if (mode === 'working-days') {
    return { status: 'ok', output: `Business days: ${business}` };
  }
  const weeks = Math.round((diffDays / 7) * 100) / 100;
  return {
    status: 'ok',
    output: [
      `${diffDays} days`,
      `${weeks} weeks`,
      `Business days: ${business}`,
    ].join('\n'),
  };
}

const tool: ToolModule = {
  id: 'date-calculator',
  name: 'Date Calculator',
  category: 'Calculators',
  description: 'Differences, business days, and adding or subtracting days between dates.',
  keywords: ['date', 'difference', 'business days', 'add days', 'calculator'],
  sample: '2026-01-16',
  secondarySample: '2026-01-19',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'difference', label: 'Difference (second date)' },
        { value: 'working-days', label: 'Working days (second date)' },
        { value: 'add-days', label: 'Add/subtract days' },
      ],
      default: 'difference',
    },
    { key: 'days', label: 'Days to add/subtract', kind: 'number', default: 7 },
  ],
  transform: calculateDate,
};

export default tool;
