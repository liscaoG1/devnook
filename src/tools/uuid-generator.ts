import type { ToolModule, ToolOptions, TransformResult } from './types';

const NANOID_ALPHABET =
  'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';

/** Uniform integer in [0, max) using rejection sampling over 32-bit draws. */
function randomInt(max: number): number {
  if (max <= 0) throw new Error('max must be positive');
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % max;
}

function clampInteger(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function formatUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

function uuidV4(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

function uuidV7(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let timestamp = Date.now();
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

function nanoid(size: number): string {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  let id = '';
  for (const byte of bytes) id += NANOID_ALPHABET[byte & 63];
  return id;
}

export function generateIds(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const kind = String(options.kind ?? 'uuid-v4');
  const count = clampInteger(options.count, 1, 1, 1000);
  const size = clampInteger(options.size, 21, 1, 256);

  const generator =
    kind === 'uuid-v7'
      ? uuidV7
      : kind === 'nanoid'
        ? () => nanoid(size)
        : uuidV4;

  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) ids.push(generator());
  return { status: 'ok', output: ids.join('\n') };
}

const tool: ToolModule = {
  id: 'uuid-generator',
  name: 'UUID & NanoID Generator',
  category: 'Generate',
  description: 'Generate UUID v4, UUID v7, and NanoID identifiers.',
  keywords: ['uuid', 'nanoid', 'guid', 'id', 'random'],
  sample: '',
  outputExtension: '.txt',
  options: [
    {
      key: 'kind',
      label: 'Identifier',
      kind: 'select',
      choices: [
        { value: 'uuid-v4', label: 'UUID v4 (random)' },
        { value: 'uuid-v7', label: 'UUID v7 (time-ordered)' },
        { value: 'nanoid', label: 'NanoID' },
      ],
      default: 'uuid-v4',
    },
    {
      key: 'count',
      label: 'How many',
      kind: 'number',
      default: 1,
    },
    {
      key: 'size',
      label: 'NanoID size',
      kind: 'number',
      default: 21,
    },
  ],
  transform: generateIds,
};

export default tool;
