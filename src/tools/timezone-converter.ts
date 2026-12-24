import type { ToolModule, ToolOptions, TransformResult } from './types';

export const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Asia/Jerusalem',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Perth',
  'Australia/Sydney',
  'Pacific/Auckland',
] as const;

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function partsInZone(ms: number, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const out: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return out;
}

/** Offset (ms) of `timeZone` at instant `ms`: wallclock-as-UTC minus instant. */
function zoneOffsetMs(ms: number, timeZone: string): number {
  const p = partsInZone(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

function formatInZone(ms: number, timeZone: string): string {
  const p = partsInZone(ms, timeZone);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}

function formatOffsetDiff(ms: number): string {
  const sign = ms < 0 ? '-' : '+';
  const abs = Math.abs(ms);
  const hours = Math.floor(abs / 3_600_000);
  const minutes = Math.round((abs % 3_600_000) / 60_000);
  if (minutes === 0) return `${sign}${hours}h`;
  return `${sign}${hours}h ${minutes}m`;
}

export function convertTimezone(
  input: string,
  options: ToolOptions,
): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  if (!match) {
    return fail('Expected a date and time like 2026-01-15 12:00');
  }
  const fromZone = String(options.from ?? 'UTC');
  const toZone = String(options.to ?? 'UTC');
  if (!(TIMEZONES as readonly string[]).includes(fromZone)) {
    return fail(`Unknown source time zone "${fromZone}"`);
  }
  if (!(TIMEZONES as readonly string[]).includes(toZone)) {
    return fail(`Unknown target time zone "${toZone}"`);
  }

  const [, y, mo, d, h, mi, s] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s ?? 0);
  if (hour > 23 || minute > 59 || second > 59) {
    return fail(`Invalid time "${text}"`);
  }
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const wallCheck = new Date(wallAsUtc);
  if (
    !Number.isFinite(wallAsUtc) ||
    wallCheck.getUTCFullYear() !== year ||
    wallCheck.getUTCMonth() !== month - 1 ||
    wallCheck.getUTCDate() !== day
  ) {
    return fail(`Invalid date "${text}"`);
  }

  // Solve epoch such that formatInZone(epoch, fromZone) == wall time.
  let epoch = wallAsUtc - zoneOffsetMs(wallAsUtc, fromZone);
  const secondOffset = zoneOffsetMs(epoch, fromZone);
  const refined = wallAsUtc - secondOffset;
  if (refined !== epoch) epoch = refined;

  const diffMs = zoneOffsetMs(epoch, toZone) - zoneOffsetMs(epoch, fromZone);
  const output = [
    `From: ${formatInZone(epoch, fromZone)} (${fromZone})`,
    `To: ${formatInZone(epoch, toZone)} (${toZone})`,
    `Difference: ${formatOffsetDiff(diffMs)}`,
  ].join('\n');
  return { status: 'ok', output };
}

const zoneChoices = TIMEZONES.map((z) => ({ value: z, label: z }));

const tool: ToolModule = {
  id: 'timezone-converter',
  name: 'Timezone Converter',
  category: 'Calculators',
  description: 'Convert a local date-time between world time zones.',
  keywords: ['timezone', 'time zone', 'convert', 'world clock', 'utc'],
  sample: '2026-01-15 12:00',
  outputExtension: '.txt',
  options: [
    { key: 'from', label: 'From time zone', kind: 'select', choices: zoneChoices, default: 'America/New_York' },
    { key: 'to', label: 'To time zone', kind: 'select', choices: zoneChoices, default: 'Asia/Tokyo' },
  ],
  transform: convertTimezone,
};

export default tool;
