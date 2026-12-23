import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function decodeUtf8(bytes: Uint8Array): TransformResult | string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail('Decoded bytes are not valid UTF-8 text');
  }
}

// --- Base32 (RFC 4648) ---

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 5) {
    const chunk = bytes.slice(i, i + 5);
    let bits = 0n;
    for (let j = 0; j < 5; j += 1) {
      bits = (bits << 8n) | BigInt(chunk[j] ?? 0);
    }
    const symbols = Math.ceil((chunk.length * 8) / 5);
    for (let c = 0; c < 8; c += 1) {
      if (c >= symbols) {
        out += '=';
      } else {
        const shift = BigInt(35 - c * 5);
        out += B32_ALPHABET[Number((bits >> shift) & 31n)];
      }
    }
  }
  return out;
}

function decodeBase32(text: string): Uint8Array | { error: string } {
  const cleaned = text.replace(/=+$/, '').toUpperCase();
  if (!/^[A-Z2-7]*$/.test(cleaned)) {
    return { error: 'Invalid Base32 characters' };
  }
  const bytes: number[] = [];
  let buffer = 0;
  let bitsLeft = 0;
  for (const ch of cleaned) {
    buffer = (buffer << 5) | B32_ALPHABET.indexOf(ch);
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bitsLeft -= 8;
      bytes.push((buffer >>> bitsLeft) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

// --- Morse ---

const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.',
  H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.',
  O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-',
  V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--',
  '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
  ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-',
  '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
};
const MORSE_REVERSE = new Map(Object.entries(MORSE).map(([k, v]) => [v, k]));

// --- Roman ---

const ROMAN_TABLE: Array<[number, string]> = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'],
  [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'],
  [4, 'IV'], [1, 'I'],
];

function toRoman(value: number): string {
  let remaining = value;
  let out = '';
  for (const [n, symbol] of ROMAN_TABLE) {
    while (remaining >= n) {
      out += symbol;
      remaining -= n;
    }
  }
  return out;
}

function fromRoman(text: string): number | null {
  const upper = text.toUpperCase();
  if (!/^[IVXLCDM]+$/.test(upper)) return null;
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < upper.length; i += 1) {
    const current = values[upper[i]];
    const next = i + 1 < upper.length ? values[upper[i + 1]] : 0;
    total += current < next ? -current : current;
  }
  if (total < 1 || total > 3999 || toRoman(total) !== upper) return null;
  return total;
}

function rot13(text: string): string {
  return text.replace(/[a-zA-Z]/g, (ch) => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(base + ((ch.charCodeAt(0) - base + 13) % 26));
  });
}

export function convertTextEncoding(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') return fail('Input is empty');
  const mode = String(options.mode ?? 'base32');
  const direction = String(options.direction ?? 'encode');
  const encoder = new TextEncoder();

  switch (mode) {
    case 'base32': {
      if (direction === 'decode') {
        const decoded = decodeBase32(input.trim());
        if (decoded instanceof Uint8Array === false && 'error' in decoded) {
          return fail(decoded.error);
        }
        const text = decodeUtf8(decoded as Uint8Array);
        return typeof text === 'string' ? { status: 'ok', output: text } : text;
      }
      return { status: 'ok', output: encodeBase32(encoder.encode(input)) };
    }
    case 'binary': {
      if (direction === 'decode') {
        const cleaned = input.replace(/\s/g, '');
        if (!/^[01]*$/.test(cleaned) || cleaned.length % 8 !== 0) {
          return fail('Binary input must be groups of 8 bits (0/1)');
        }
        const bytes = new Uint8Array(cleaned.length / 8);
        for (let i = 0; i < bytes.length; i += 1) {
          bytes[i] = parseInt(cleaned.slice(i * 8, i * 8 + 8), 2);
        }
        const text = decodeUtf8(bytes);
        return typeof text === 'string' ? { status: 'ok', output: text } : text;
      }
      return {
        status: 'ok',
        output: [...encoder.encode(input)]
          .map((b) => b.toString(2).padStart(8, '0'))
          .join(' '),
      };
    }
    case 'ascii': {
      if (direction === 'decode') {
        const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
        const bytes: number[] = [];
        for (const token of tokens) {
          if (!/^\d+$/.test(token) || Number(token) > 255) {
            return fail(`Invalid ASCII code "${token}" (expected 0-255)`);
          }
          bytes.push(Number(token));
        }
        const text = decodeUtf8(new Uint8Array(bytes));
        return typeof text === 'string' ? { status: 'ok', output: text } : text;
      }
      return { status: 'ok', output: [...encoder.encode(input)].join(' ') };
    }
    case 'octal': {
      if (direction === 'decode') {
        const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
        const bytes: number[] = [];
        for (const token of tokens) {
          if (!/^[0-7]+$/.test(token) || parseInt(token, 8) > 255) {
            return fail(`Invalid octal byte "${token}"`);
          }
          bytes.push(parseInt(token, 8));
        }
        const text = decodeUtf8(new Uint8Array(bytes));
        return typeof text === 'string' ? { status: 'ok', output: text } : text;
      }
      return {
        status: 'ok',
        output: [...encoder.encode(input)]
          .map((b) => b.toString(8).padStart(3, '0'))
          .join(' '),
      };
    }
    case 'codepoints': {
      if (direction === 'decode') {
        const tokens = input.trim().split(/\s+/).filter(Boolean);
        let out = '';
        for (const token of tokens) {
          const match = /^U\+([0-9A-Fa-f]{1,6})$/i.exec(token);
          if (!match) return fail(`Invalid code point "${token}" (expected U+XXXX)`);
          const code = parseInt(match[1], 16);
          if (code > 0x10ffff) return fail(`Code point out of range "${token}"`);
          out += String.fromCodePoint(code);
        }
        return { status: 'ok', output: out };
      }
      return {
        status: 'ok',
        output: [...input]
          .map((ch) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`)
          .join(' '),
      };
    }
    case 'rot13':
      return { status: 'ok', output: rot13(input) };
    case 'morse': {
      if (direction === 'decode') {
        const normalized = input
          .replace(/[•·]/g, '.')
          .replace(/[−–—]/g, '-')
          .trim();
        const words = normalized.split(/\s*\/\s*/);
        const decodedWords: string[] = [];
        for (const word of words) {
          if (word.trim() === '') continue;
          let decodedWord = '';
          for (const token of word.trim().split(/\s+/)) {
            const ch = MORSE_REVERSE.get(token);
            if (ch === undefined) return fail(`Unknown Morse code "${token}"`);
            decodedWord += ch;
          }
          decodedWords.push(decodedWord);
        }
        return { status: 'ok', output: decodedWords.join(' ') };
      }
      const words = input.toUpperCase().split(/\s+/).filter(Boolean);
      const encodedWords: string[] = [];
      for (const word of words) {
        let encoded = '';
        for (const ch of word) {
          const code = MORSE[ch];
          if (code === undefined) return fail(`No Morse code for "${ch}"`);
          encoded += `${code} `;
        }
        encodedWords.push(encoded.trim());
      }
      return { status: 'ok', output: encodedWords.join(' / ') };
    }
    case 'roman': {
      if (direction === 'decode') {
        const value = fromRoman(input.trim());
        if (value === null) return fail('Not a valid canonical Roman numeral (1-3999)');
        return { status: 'ok', output: String(value) };
      }
      const trimmed = input.trim();
      if (!/^\d+$/.test(trimmed)) return fail('Enter a whole number between 1 and 3999');
      const value = Number(trimmed);
      if (value < 1 || value > 3999) return fail('Roman numerals support 1-3999');
      return { status: 'ok', output: toRoman(value) };
    }
    default:
      return fail(`Unknown mode "${mode}"`);
  }
}

const tool: ToolModule = {
  id: 'text-encodings',
  name: 'Text Encodings',
  category: 'Encode & inspect',
  description: 'Base32, binary, ASCII/octal codes, code points, ROT13, Morse, and Roman numerals.',
  keywords: ['base32', 'binary', 'ascii', 'octal', 'codepoints', 'rot13', 'morse', 'roman'],
  sample: 'Hello',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Encoding',
      kind: 'select',
      choices: [
        { value: 'base32', label: 'Base32' },
        { value: 'binary', label: 'Binary' },
        { value: 'ascii', label: 'ASCII codes' },
        { value: 'octal', label: 'Octal codes' },
        { value: 'codepoints', label: 'Code points (U+…)' },
        { value: 'rot13', label: 'ROT13' },
        { value: 'morse', label: 'Morse code' },
        { value: 'roman', label: 'Roman numerals' },
      ],
      default: 'base32',
    },
    {
      key: 'direction',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'encode', label: 'Encode' },
        { value: 'decode', label: 'Decode' },
      ],
      default: 'encode',
    },
  ],
  transform: convertTextEncoding,
};

export default tool;
