import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

const UNIT_SECONDS: Record<string, number> = {
  ms: 0.001,
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
  y: 31536000,
};

const HUMAN_UNITS: Array<[string, string, number]> = [
  ['y', 'y', UNIT_SECONDS.y],
  ['d', 'd', UNIT_SECONDS.d],
  ['h', 'h', UNIT_SECONDS.h],
  ['m', 'm', UNIT_SECONDS.m],
  ['s', 's', 1],
];

export function parseDuration(text: string): number | { error: string } {
  if (/^\d+:\d{1,2}(:\d{1,2}(\.\d+)?)?$/.test(text)) {
    const parts = text.split(':').map(Number);
    const [h, m = 0, s = 0] = parts;
    return h * 3600 + m * 60 + s;
  }
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return Number(text);
  }
  const unitPattern = /(\d+(?:\.\d+)?)\s*([a-zA-Z]+)/g;
  let rest = text.replace(/\s+/g, ' ');
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;
  const consumed: Array<[number, number]> = [];
  while ((match = unitPattern.exec(text)) !== null) {
    matched = true;
    consumed.push([match.index, match.index + match[0].length]);
    const unit = match[2].toLowerCase();
    // Normalize common aliases.
    const canonical =
      unit === 'sec' || unit === 'secs' || unit === 'second' || unit === 'seconds'
        ? 's'
        : unit === 'min' || unit === 'mins' || unit === 'minute' || unit === 'minutes'
          ? 'm'
          : unit === 'hr' || unit === 'hrs' || unit === 'hour' || unit === 'hours'
            ? 'h'
            : unit === 'day' || unit === 'days'
              ? 'd'
              : unit;
    const seconds = UNIT_SECONDS[canonical];
    if (seconds === undefined) {
      return { error: `Unknown duration unit "${match[2]}"` };
    }
    total += Number(match[1]) * seconds;
  }
  rest = rest.trim();
  if (!matched) return { error: `Could not parse duration "${text}"` };
  // Ensure the whole string was units and separators (spaces/commas).
  let rebuilt = '';
  let last = 0;
  for (const [a, b] of consumed) {
    rebuilt += text.slice(last, a);
    last = b;
  }
  rebuilt += text.slice(last);
  if (!/^[\s,]*$/.test(rebuilt)) {
    return { error: `Could not parse duration "${text}"` };
  }
  return total;
}

function toHuman(totalSeconds: number): string {
  if (totalSeconds === 0) return '0s';
  let remaining = Math.round(totalSeconds);
  const parts: string[] = [];
  for (const [, , seconds] of HUMAN_UNITS) {
    if (remaining >= seconds) {
      const value = Math.floor(remaining / seconds);
      parts.push(`${value}${HUMAN_UNITS.find((u) => u[2] === seconds)?.[1]}`);
      remaining -= value * seconds;
      if (parts.length === 2) break;
    }
  }
  return parts.length > 0 ? parts.join(' ') : '0s';
}

function toClock(totalSeconds: number): string {
  const rounded = Math.round(totalSeconds);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(s)}`;
}

export function convertDuration(
  input: string,
  options: ToolOptions,
): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  if (text.startsWith('-')) return fail('Negative durations are not supported');
  const seconds = parseDuration(text);
  if (typeof seconds !== 'number') return fail(seconds.error);

  const to = String(options.to ?? 'human');
  let output: string;
  if (to === 'seconds') output = String(Math.round(seconds * 1000) / 1000);
  else if (to === 'milliseconds') output = String(Math.round(seconds * 1000));
  else if (to === 'clock') output = toClock(seconds);
  else output = toHuman(seconds);
  return { status: 'ok', output };
}

const tool: ToolModule = {
  id: 'duration-converter',
  name: 'Duration Converter',
  category: 'Calculators',
  description: 'Convert durations like 1h30m or 01:30:00 between units and formats.',
  keywords: ['duration', 'time', 'seconds', 'elapsed', 'convert'],
  sample: '1h30m',
  outputExtension: '.txt',
  options: [
    {
      key: 'to',
      label: 'Convert to',
      kind: 'select',
      choices: [
        { value: 'human', label: 'Human (1h 30m)' },
        { value: 'seconds', label: 'Seconds' },
        { value: 'milliseconds', label: 'Milliseconds' },
        { value: 'clock', label: 'Clock (01:30:00)' },
      ],
      default: 'human',
    },
  ],
  transform: convertDuration,
};

export default tool;
