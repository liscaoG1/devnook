import { WORDS } from './wordlist';
import type { ToolModule, ToolOptions, TransformResult } from './types';

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.<>?/';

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

function shuffle(chars: string[]): string[] {
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [chars[index], chars[swap]] = [chars[swap], chars[index]];
  }
  return chars;
}

function randomChar(pool: string): string {
  return pool.charAt(randomInt(pool.length));
}

function makePassword(length: number, classes: string[]): string {
  const guaranteed = classes.map((pool) => randomChar(pool));
  const pool = classes.join('');
  const characters = [...guaranteed];
  while (characters.length < length) characters.push(randomChar(pool));
  return shuffle(characters).join('');
}

function makePassphrase(words: number, separator: string): string {
  const chosen: string[] = [];
  for (let index = 0; index < words; index += 1) {
    chosen.push(WORDS[randomInt(WORDS.length)]);
  }
  return chosen.join(separator);
}

function makeSecretKey(bytes: number): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

function formatBits(bits: number): string {
  return Number.isInteger(bits) ? String(bits) : bits.toFixed(2);
}

export function generatePasswords(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const kind = String(options.kind ?? 'password');
  const length = clampInteger(options.length, 20, 1, 1024);
  const count = clampInteger(options.count, 5, 1, 100);
  const values: string[] = [];
  let entropyBits: number;

  if (kind === 'secret-key') {
    for (let index = 0; index < count; index += 1) {
      values.push(makeSecretKey(length));
    }
    entropyBits = length * 8;
  } else if (kind === 'passphrase') {
    const words = clampInteger(options.words, 4, 1, 50);
    const separator = String(options.separator ?? '-');
    for (let index = 0; index < count; index += 1) {
      values.push(makePassphrase(words, separator));
    }
    entropyBits = words * Math.log2(WORDS.length);
  } else {
    const classes: string[] = [];
    if (options.lower === true) classes.push(LOWER);
    if (options.upper === true) classes.push(UPPER);
    if (options.digits === true) classes.push(DIGITS);
    if (options.symbols === true) classes.push(SYMBOLS);
    if (classes.length === 0) {
      return {
        status: 'error',
        error: {
          message: 'Select at least one character class (lower, upper, digits, symbols)',
        },
      };
    }
    if (length < classes.length) {
      return {
        status: 'error',
        error: {
          message: `Length must be at least ${classes.length} to include every selected class`,
        },
      };
    }
    for (let index = 0; index < count; index += 1) {
      values.push(makePassword(length, classes));
    }
    entropyBits = length * Math.log2(classes.join('').length);
  }

  return {
    status: 'ok',
    output: [
      ...values,
      `Entropy: ~${formatBits(entropyBits)} bits each`,
    ].join('\n'),
  };
}

const tool: ToolModule = {
  id: 'password-generator',
  name: 'Password, Passphrase & Secret Key Generator',
  category: 'Generate',
  description:
    'Generate crypto-random passwords, passphrases, and secret keys.',
  keywords: ['password', 'passphrase', 'secret', 'key', 'generate', 'entropy'],
  sample: '',
  outputExtension: '.txt',
  options: [
    {
      key: 'kind',
      label: 'Type',
      kind: 'select',
      choices: [
        { value: 'password', label: 'Password' },
        { value: 'passphrase', label: 'Passphrase' },
        { value: 'secret-key', label: 'Secret key (hex)' },
      ],
      default: 'password',
    },
    {
      key: 'length',
      label: 'Length (characters or bytes)',
      kind: 'number',
      default: 20,
    },
    {
      key: 'count',
      label: 'How many',
      kind: 'number',
      default: 5,
    },
    { key: 'lower', label: 'Lowercase', kind: 'checkbox', default: true },
    { key: 'upper', label: 'Uppercase', kind: 'checkbox', default: true },
    { key: 'digits', label: 'Digits', kind: 'checkbox', default: true },
    { key: 'symbols', label: 'Symbols', kind: 'checkbox', default: true },
    { key: 'words', label: 'Passphrase words', kind: 'number', default: 4 },
    {
      key: 'separator',
      label: 'Passphrase separator',
      kind: 'text',
      default: '-',
    },
  ],
  transform: generatePasswords,
};

export default tool;
