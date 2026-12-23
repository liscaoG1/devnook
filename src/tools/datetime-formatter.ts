import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

function parseInput(text: string): Date | null {
  const trimmed = text.trim();
  if (/^-?\d+$/.test(trimmed)) {
    const value = Number(trimmed);
    if (!Number.isFinite(value)) return null;
    // >= 1e12 looks like milliseconds; smaller magnitudes are seconds.
    const ms = Math.abs(value) >= 1e12 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - day + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const ftDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ftDay + 3);
  return 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - start) / 86_400_000);
}

function relative(date: Date): string {
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const units: Array<[number, string]> = [
    [31_536_000, 'year'],
    [2_592_000, 'month'],
    [604_800, 'week'],
    [86_400, 'day'],
    [3_600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ];
  for (const [size, label] of units) {
    if (abs >= size) {
      const value = Math.floor(abs / size);
      const word = `${value} ${label}${value === 1 ? '' : 's'}`;
      return diffSeconds < 0 ? `${word} ago` : `in ${word}`;
    }
  }
  return 'just now';
}

export function formatDateTime(input: string, _options: ToolOptions): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const date = parseInput(input);
  if (!date) {
    return fail(`Could not parse "${input.trim()}" as a date or Unix timestamp`);
  }
  const seconds = Math.floor(date.getTime() / 1000);
  const output = [
    `ISO 8601 UTC: ${date.toISOString()}`,
    `RFC 2822: ${date.toUTCString()}`,
    `Unix seconds: ${seconds}`,
    `Unix milliseconds: ${date.getTime()}`,
    `Relative: ${relative(date)}`,
    `Weekday: ${WEEKDAYS[date.getUTCDay()]}`,
    `ISO week: ${isoWeek(date)}`,
    `Day of year: ${dayOfYear(date)}`,
  ].join('\n');
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'datetime-formatter',
  name: 'DateTime Formatter',
  category: 'Calculators',
  description: 'Expand a date or Unix timestamp into ISO, RFC 2822, relative, and week formats.',
  keywords: ['datetime', 'iso8601', 'unix', 'format', 'week number'],
  sample: '1768435200',
  outputExtension: '.txt',
  options: [],
  transform: formatDateTime,
};

export default tool;
