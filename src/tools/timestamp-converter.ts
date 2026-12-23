import type { ToolModule, ToolOptions, TransformResult } from './types';

const AUTODETECT_MS_THRESHOLD = 1e11;

export function convertTimestamp(
  input: string,
  options: ToolOptions,
): TransformResult {
  const raw = input.trim();
  if (raw === '') {
    return { status: 'error', error: { message: 'Input is empty' } };
  }
  const unit = String(options.unit ?? 'auto');
  const inputKind = String(options.inputKind ?? 'unix');
  const zone = String(options.zone ?? 'utc');

  let milliseconds: number;
  if (inputKind === 'iso') {
    const parsed = Date.parse(raw);
    if (Number.isNaN(parsed)) {
      return {
        status: 'error',
        error: { message: `Could not parse "${raw}" as an ISO 8601 date` },
      };
    }
    milliseconds = parsed;
  } else {
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) {
      return {
        status: 'error',
        error: { message: `"${raw}" is not a valid Unix timestamp` },
      };
    }
    if (unit === 'milliseconds') milliseconds = numeric;
    else if (unit === 'seconds') milliseconds = numeric * 1000;
    else
      milliseconds =
        Math.abs(numeric) >= AUTODETECT_MS_THRESHOLD ? numeric : numeric * 1000;
  }

  const seconds = Math.floor(milliseconds / 1000);
  if (
    !Number.isFinite(milliseconds) ||
    Math.abs(milliseconds) > 8.64e15
  ) {
    return {
      status: 'error',
      error: {
        message: `"${raw}" is outside the representable date range`,
      },
    };
  }
  const lines = [
    `Unix seconds: ${seconds}`,
    `Unix milliseconds: ${milliseconds}`,
    `ISO 8601 (UTC): ${new Date(milliseconds).toISOString()}`,
  ];
  if (zone === 'local') {
    lines.push(`Local: ${new Date(milliseconds).toString()}`);
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'timestamp-converter',
  name: 'Timestamp Converter',
  category: 'Format & convert',
  description:
    'Convert between Unix timestamps (seconds/milliseconds) and ISO 8601.',
  keywords: ['timestamp', 'unix', 'epoch', 'iso8601', 'date', 'time'],
  sample: '1700000000',
  outputExtension: '.txt',
  options: [
    {
      key: 'unit',
      label: 'Unix unit',
      kind: 'select',
      choices: [
        { value: 'auto', label: 'Auto-detect' },
        { value: 'seconds', label: 'Seconds' },
        { value: 'milliseconds', label: 'Milliseconds' },
      ],
      default: 'auto',
    },
    {
      key: 'inputKind',
      label: 'Input',
      kind: 'select',
      choices: [
        { value: 'unix', label: 'Unix timestamp' },
        { value: 'iso', label: 'ISO 8601' },
      ],
      default: 'unix',
    },
    {
      key: 'zone',
      label: 'Extra zone',
      kind: 'select',
      choices: [
        { value: 'utc', label: 'UTC only' },
        { value: 'local', label: 'Also local time' },
      ],
      default: 'utc',
    },
  ],
  transform: convertTimestamp,
};

export default tool;
