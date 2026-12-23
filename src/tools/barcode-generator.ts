import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

// Rendering constants: 10-module quiet zones on both sides, 3px modules,
// 80px tall bars. EAN-13/UPC-A symbol modules: 95. Code 128-B modules:
// 11 (start) + 11 per char + 11 (checksum) + 13 (stop).
const MODULE_WIDTH = 3;
const HEIGHT = 80;
const QUIET_MODULES = 10;

// ---------------------------------------------------------------------------
// EAN-13 / UPC-A
// ---------------------------------------------------------------------------

// L/G/R 7-module digit patterns. R is the bitwise complement of L.
const EAN_L = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const EAN_G = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const EAN_R = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
// Parity (L/G) of the six left digits, indexed by the first EAN-13 digit.
const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

/** Check digit for the first 12 digits of an EAN-13 code. */
export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error('EAN-13 check digit requires 12 digits');
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(first12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

/** Check digit for the first 11 digits of a UPC-A code. */
export function upcCheckDigit(first11: string): number {
  if (!/^\d{11}$/.test(first11)) throw new Error('UPC check digit requires 11 digits');
  let sum = 0;
  for (let i = 0; i < 11; i += 1) {
    const digit = Number(first11[i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

/** Module bitstring (95 modules, 1 = bar) for a full 13-digit EAN-13 code. */
export function encodeEan13(digits13: string): string {
  if (!/^\d{13}$/.test(digits13)) throw new Error('EAN-13 encoding requires 13 digits');
  const parity = EAN_PARITY[Number(digits13[0])];
  let left = '';
  for (let i = 0; i < 6; i += 1) {
    const digit = Number(digits13[1 + i]);
    left += parity[i] === 'L' ? EAN_L[digit] : EAN_G[digit];
  }
  let right = '';
  for (let i = 0; i < 6; i += 1) {
    right += EAN_R[Number(digits13[7 + i])];
  }
  return `101${left}01010${right}101`;
}

/** Module bitstring (95 modules, 1 = bar) for a full 12-digit UPC-A code.
 * UPC-A encodes exactly like EAN-13 with a leading zero. */
export function encodeUpc(digits12: string): string {
  if (!/^\d{12}$/.test(digits12)) throw new Error('UPC encoding requires 12 digits');
  return encodeEan13(`0${digits12}`);
}

// ---------------------------------------------------------------------------
// Code 128-B
// Pattern widths table (ISO/IEC 15417): each entry is the 11-module
// bar/space pattern for a symbol value; index 106 is the stop symbol,
// rendered with its trailing 2-module bar (13 modules total).
// ---------------------------------------------------------------------------

export const CODE128_PATTERNS = [
  // 0-9
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  // 10-19
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  // 20-29
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  // 30-39
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  // 40-49
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  // 50-59
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  // 60-69
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  // 70-79
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  // 80-89
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  // 90-99
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  // 100-106 (code switches, Start A/B/C, stop symbol)
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '11000111010',
];

const CODE128_START_B = 104;
const CODE128_STOP = `${CODE128_PATTERNS[106]}11`; // 13 modules

/** Module bitstring for Code 128-B: Start B, data, checksum, stop.
 * Only printable ASCII (32-126) is accepted; value = char code - 32. */
export function encodeCode128B(text: string): string {
  const values: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code > 126) {
      throw new Error('Code 128-B supports printable ASCII (32-126) only');
    }
    values.push(code - 32);
  }
  let checksum = CODE128_START_B;
  values.forEach((value, index) => {
    checksum += value * (index + 1);
  });
  checksum %= 103;
  return (
    CODE128_PATTERNS[CODE128_START_B] +
    values.map((value) => CODE128_PATTERNS[value]).join('') +
    CODE128_PATTERNS[checksum] +
    CODE128_STOP
  );
}

// ---------------------------------------------------------------------------
// SVG rendering
// ---------------------------------------------------------------------------

function bitsToSvg(bits: string): string {
  const totalModules = bits.length + QUIET_MODULES * 2;
  const width = totalModules * MODULE_WIDTH;
  const rects: string[] = [
    `<rect x="0" y="0" width="${width}" height="${HEIGHT}" fill="#fff"/>`,
  ];
  let runStart = -1;
  for (let i = 0; i <= bits.length; i += 1) {
    const isBar = i < bits.length && bits[i] === '1';
    if (isBar && runStart === -1) runStart = i;
    if (!isBar && runStart !== -1) {
      const x = (runStart + QUIET_MODULES) * MODULE_WIDTH;
      const w = (i - runStart) * MODULE_WIDTH;
      rects.push(`<rect x="${x}" y="0" width="${w}" height="${HEIGHT}" fill="#000"/>`);
      runStart = -1;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" ` +
    `viewBox="0 0 ${width} ${HEIGHT}">${rects.join('')}</svg>`
  );
}

type BarcodeKind = 'ean13' | 'upc' | 'code128';

export function generateBarcode(input: string, options: ToolOptions): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const type = String(options.type ?? 'ean13').trim().toLowerCase() as BarcodeKind;

  if (type === 'code128') {
    const text = input.trim();
    for (const ch of text) {
      const code = ch.codePointAt(0) ?? 0;
      if (code < 32 || code > 126) {
        const hex = code.toString(16).toUpperCase().padStart(4, '0');
        return fail(
          `Code 128-B supports printable ASCII (32-126) only; character U+${hex} is not printable ASCII`,
        );
      }
    }
    return { status: 'ok', output: bitsToSvg(encodeCode128B(text)) };
  }

  if (type !== 'ean13' && type !== 'upc') {
    return fail(`Unknown barcode type "${String(options.type ?? '')}"`);
  }

  const label = type === 'ean13' ? 'EAN-13' : 'UPC-A';
  const shortLength = type === 'ean13' ? 12 : 11;
  const fullLength = shortLength + 1;
  const digits = input.replace(/\s+/g, '');

  if (/\D/.test(digits)) {
    return fail(`${label} input must contain digits only`);
  }
  if (digits.length !== shortLength && digits.length !== fullLength) {
    return fail(`${label} requires ${shortLength} or ${fullLength} digits; got ${digits.length}`);
  }

  const checkDigit =
    type === 'ean13'
      ? ean13CheckDigit(digits.slice(0, shortLength))
      : upcCheckDigit(digits.slice(0, shortLength));
  let fullDigits = digits;
  if (digits.length === shortLength) {
    fullDigits = `${digits}${checkDigit}`;
  } else if (Number(digits[fullLength - 1]) !== checkDigit) {
    return fail(
      `${label} check digit mismatch: expected ${checkDigit}, got ${digits[fullLength - 1]}`,
    );
  }

  const bits = type === 'ean13' ? encodeEan13(fullDigits) : encodeUpc(fullDigits);
  return { status: 'ok', output: bitsToSvg(bits) };
}

const tool: ToolModule = {
  id: 'barcode-generator',
  name: 'Barcode Generator',
  category: 'Design',
  description:
    'Generate a barcode as SVG: EAN-13, UPC-A, or Code 128-B. Check digits are computed or validated.',
  keywords: ['barcode', 'ean13', 'ean-13', 'upc', 'code128', 'code 128', 'svg'],
  sample: '5901234123457',
  outputExtension: '.svg',
  options: [
    {
      key: 'type',
      label: 'Barcode type',
      kind: 'select',
      choices: [
        { value: 'ean13', label: 'EAN-13' },
        { value: 'upc', label: 'UPC-A' },
        { value: 'code128', label: 'Code 128-B' },
      ],
      default: 'ean13',
    },
  ],
  transform: generateBarcode,
};

export default tool;
