import type { ToolModule, TransformResult } from './types';

interface FieldSpec {
  label: string;
  min: number;
  max: number;
  names?: string[];
  dayNames?: string;
}

const FIELD_SPECS: FieldSpec[] = [
  { label: 'minute', min: 0, max: 59 },
  { label: 'hour', min: 0, max: 23 },
  { label: 'day of month', min: 1, max: 31 },
  {
    label: 'month',
    min: 1,
    max: 12,
    names: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
  },
  {
    label: 'day of week',
    min: 0,
    max: 7,
    names: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
    dayNames: 'weekday',
  },
];

const FULL_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface ParsedField {
  spec: FieldSpec;
  raw: string;
  values: Set<number>;
  restricted: boolean;
}

function parseValue(token: string, spec: FieldSpec): number | { error: string } {
  if (/^\d+$/.test(token)) {
    const n = Number(token);
    if (n < spec.min || n > spec.max) {
      return { error: `${spec.label} value ${n} is out of range (${spec.min}-${spec.max})` };
    }
    return n;
  }
  if (spec.names) {
    const idx = spec.names.indexOf(token.toUpperCase());
    if (idx !== -1) {
      // Month names are 1-based; weekday names 0-based (SUN=0).
      return spec.label === 'month' ? idx + 1 : idx;
    }
  }
  return { error: `Invalid ${spec.label} value "${token}"` };
}

function parseField(raw: string, spec: FieldSpec): ParsedField | { error: string } {
  const values = new Set<number>();
  for (const part of raw.split(',')) {
    if (part === '') return { error: `Empty list item in ${spec.label} field` };
    const [rangePart, stepPart] = part.split('/');
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) {
        return { error: `Invalid step "${stepPart}" in ${spec.label} field` };
      }
      step = Number(stepPart);
    }
    let lo: number;
    let hi: number;
    if (rangePart === '*') {
      lo = spec.min;
      hi = spec.max;
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-');
      const pa = parseValue(a, spec);
      if (typeof pa !== 'number') return pa;
      const pb = parseValue(b, spec);
      if (typeof pb !== 'number') return pb;
      if (pa > pb) return { error: `Range start exceeds range end in ${spec.label} field` };
      lo = pa;
      hi = pb;
    } else {
      const single = parseValue(rangePart, spec);
      if (typeof single !== 'number') return single;
      lo = single;
      // `5/2` in cron means 5-max/2.
      hi = stepPart !== undefined ? spec.max : single;
    }
    for (let v = lo; v <= hi; v += step) values.add(v);
  }
  if (values.size === 0) return { error: `No values in ${spec.label} field` };
  return { spec, raw, values, restricted: raw !== '*' };
}

function describeField(field: ParsedField): string {
  const { spec, raw, values } = field;
  if (raw === '*') return `every ${spec.label}`;
  const sorted = [...values].sort((a, b) => a - b);
  const named = (v: number): string => {
    if (spec.label === 'month') return FULL_MONTH_NAMES[v - 1];
    if (spec.label === 'day of week') return FULL_DAY_NAMES[v % 7];
    return String(v);
  };
  const stepMatch = /^\*\/(\d+)$/.exec(raw);
  if (stepMatch) return `every ${stepMatch[1]} ${spec.label}s`;
  if (/^[A-Za-z]+-[A-Za-z]+$/.test(raw)) {
    const [a, b] = raw.split('-');
    const va = parseValue(a, spec);
    const vb = parseValue(b, spec);
    if (typeof va === 'number' && typeof vb === 'number') {
      return `${named(va)} through ${named(vb)}`;
    }
  }
  if (/^\d^\d*/.test(raw) && raw.includes('-') && !raw.includes(',')) {
    return `${named(sorted[0])} through ${named(sorted[sorted.length - 1])}`;
  }
  if (sorted.length === 1) return `on ${named(sorted[0])}`;
  return `on ${sorted.map(named).join(', ')}`;
}

function explain(fields: ParsedField[]): string {
  const [minute, hour, dom, month, dow] = fields;
  if (fields.every((f) => !f.restricted)) return 'Every minute.';
  const stepMatch = /^\*\/(\d+)$/.exec(minute.raw);
  if (stepMatch && hour.raw === '*' && dom.raw === '*' && month.raw === '*' && dow.raw === '*') {
    return `Every ${stepMatch[1]} minutes.`;
  }
  const parts: string[] = [];
  const timeIsSimple =
    minute.values.size === 1 && hour.values.size === 1;
  const minuteText =
    minute.raw === '*' ? 'every minute' : describeField(minute).replace(/^every minute$/, 'every minute');
  const hourText = hour.raw === '*' ? 'every hour' : describeField(hour);

  if (dow.restricted) parts.push(describeField(dow));
  if (dom.restricted) parts.push(describeField(dom));
  if (month.restricted) parts.push(describeField(month));

  let timeText: string;
  if (timeIsSimple) {
    const m = [...minute.values][0];
    const h = [...hour.values][0];
    timeText = `at ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  } else {
    timeText = `${minuteText}, ${hourText}`;
  }
  const prefix = parts.length > 0 ? `${parts.join(', ')} — ` : '';
  return `${prefix}${timeText.charAt(0).toUpperCase()}${timeText.slice(1)}.`.replace('— At', '— at');
}

function formatDateTime(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function explainCron(input: string): TransformResult {
  const text = input.trim();
  if (text === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const parts = text.split(/\s+/);
  if (parts.length !== 5) {
    return {
      status: 'error',
      error: { message: `Cron expression must have 5 fields (minute hour day month weekday); got ${parts.length}` },
    };
  }
  const fields: ParsedField[] = [];
  for (let i = 0; i < 5; i += 1) {
    const parsed = parseField(parts[i], FIELD_SPECS[i]);
    if ('error' in parsed) {
      return { status: 'error', error: { message: parsed.error } };
    }
    fields.push(parsed);
  }
  const [minute, hour, dom, month, dow] = fields;
  // Normalize weekday 7 → 0 (Sunday).
  if (dow.values.has(7)) {
    dow.values.delete(7);
    dow.values.add(0);
  }

  const dayMatches = (d: Date): boolean => {
    const domMatch = dom.values.has(d.getDate());
    const dowMatch = dow.values.has(d.getDay());
    if (dom.restricted && dow.restricted) return domMatch || dowMatch;
    return domMatch && dowMatch;
  };

  const sortedMonths = [...month.values].sort((a, b) => a - b);
  const sortedHours = [...hour.values].sort((a, b) => a - b);
  const sortedMinutes = [...minute.values].sort((a, b) => a - b);

  const nextGreater = (sorted: number[], current: number): number | undefined => {
    for (const v of sorted) {
      if (v > current) return v;
    }
    return undefined;
  };

  const now = new Date();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes() + 1, 0);
  const limit = new Date(now.getFullYear() + 4, now.getMonth(), now.getDate());
  const nextRuns: string[] = [];
  while (cursor <= limit && nextRuns.length < 5) {
    const m = cursor.getMonth() + 1;
    if (!month.values.has(m)) {
      const nextMonth = nextGreater(sortedMonths, m);
      if (nextMonth !== undefined) {
        cursor.setFullYear(cursor.getFullYear(), nextMonth - 1, 1);
      } else {
        cursor.setFullYear(cursor.getFullYear() + 1, sortedMonths[0] - 1, 1);
      }
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    if (!dayMatches(cursor)) {
      cursor.setFullYear(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
      cursor.setHours(0, 0, 0, 0);
      continue;
    }

    const h = cursor.getHours();
    if (!hour.values.has(h)) {
      const nextHour = nextGreater(sortedHours, h);
      if (nextHour !== undefined) {
        cursor.setHours(nextHour, 0, 0, 0);
      } else {
        cursor.setFullYear(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
        cursor.setHours(0, 0, 0, 0);
      }
      continue;
    }

    const min = cursor.getMinutes();
    if (!minute.values.has(min)) {
      const nextMin = nextGreater(sortedMinutes, min);
      const delta = nextMin !== undefined ? nextMin - min : 60 - min;
      cursor.setMinutes(cursor.getMinutes() + delta, 0, 0);
      continue;
    }

    nextRuns.push(formatDateTime(cursor));
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  const lines = [explain(fields), '', 'Next runs (local time):'];
  if (nextRuns.length === 0) {
    lines.push('(none in the next 4 years)');
  } else {
    lines.push(...nextRuns);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'cron-explainer',
  name: 'Cron Explainer',
  category: 'Calculators',
  description: 'Explain a cron expression in English and list its next runs.',
  keywords: ['cron', 'schedule', 'crontab', 'explainer', 'next run'],
  sample: '*/15 9-17 * * MON-FRI',
  outputExtension: '.txt',
  options: [],
  transform: (input: string) => explainCron(input),
};

export default tool;
