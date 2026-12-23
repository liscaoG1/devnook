import { describe, expect, test } from 'vitest';
import {
  generateBarcode,
  ean13CheckDigit,
  upcCheckDigit,
  encodeEan13,
  encodeUpc,
  encodeCode128B,
} from './barcode-generator';
import tool from './barcode-generator';
import { defaultOptions } from './types';

const ok = (input: string, options: Record<string, string>): string => {
  const result = generateBarcode(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const svgWidth = (svg: string): number => {
  const match = /<svg[^>]*\bwidth="(\d+)"/.exec(svg);
  expect(match).not.toBeNull();
  return Number(match?.[1]);
};

/** Rebuild the module bitstring (1 = black) from the SVG bar rects. */
const bitsFromSvg = (svg: string): string => {
  const total = svgWidth(svg) / 3;
  expect(Number.isInteger(total)).toBe(true);
  expect(svg).toContain('height="80"');
  const bits = Array<string>(total).fill('0');
  const rects = [
    ...svg.matchAll(/<rect x="(\d+)" y="0" width="(\d+)" height="80" fill="#000"\/>/g),
  ];
  for (const rect of rects) {
    const x = Number(rect[1]) / 3;
    const w = Number(rect[2]) / 3;
    expect(Number.isInteger(x)).toBe(true);
    expect(Number.isInteger(w)).toBe(true);
    for (let i = x; i < x + w; i += 1) bits[i] = '1';
  }
  return bits.join('');
};

const blackRectCount = (svg: string): number =>
  [...svg.matchAll(/<rect[^>]*fill="#000"\/>/g)].length;

// Standard EAN-13 digit patterns, duplicated here to decode-check the encoder.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

const decodeEan13 = (bits: string): string => {
  expect(bits).toHaveLength(95);
  expect(bits.slice(0, 3)).toBe('101');
  expect(bits.slice(45, 50)).toBe('01010');
  expect(bits.slice(92)).toBe('101');
  const left: string[] = [];
  let parity = '';
  for (let i = 0; i < 6; i += 1) {
    const chunk = bits.slice(3 + i * 7, 10 + i * 7);
    if (L.includes(chunk)) {
      left.push(String(L.indexOf(chunk)));
      parity += 'L';
    } else {
      expect(G.includes(chunk)).toBe(true);
      left.push(String(G.indexOf(chunk)));
      parity += 'G';
    }
  }
  const first = String(PARITY.indexOf(parity));
  expect(first).not.toBe('-1');
  const right: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const chunk = bits.slice(50 + i * 7, 57 + i * 7);
    expect(R.includes(chunk)).toBe(true);
    right.push(String(R.indexOf(chunk)));
  }
  return first + left.join('') + right.join('');
};

describe('check digits', () => {
  test('EAN-13 check digit (590123412345 -> 7)', () => {
    expect(ean13CheckDigit('590123412345')).toBe(7);
    expect(ean13CheckDigit('400638133393')).toBe(1);
    expect(ean13CheckDigit('978316148410')).toBe(0);
  });

  test('UPC-A check digit (03600029145 -> 2)', () => {
    expect(upcCheckDigit('03600029145')).toBe(2);
  });
});

describe('EAN-13', () => {
  test('12-digit input computes the check digit (same SVG as 13-digit)', () => {
    expect(ok('590123412345', { type: 'ean13' })).toBe(ok('5901234123457', { type: 'ean13' }));
  });

  test('whitespace-separated digits are accepted', () => {
    expect(ok('5901 2341 2345 7', { type: 'ean13' })).toBe(ok('5901234123457', { type: 'ean13' }));
  });

  test('renders 95 modules with 10-module quiet zones (width 345)', () => {
    const svg = ok('5901234123457', { type: 'ean13' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<rect x="0" y="0" width="345" height="80" fill="#fff"/>');
    expect(svgWidth(svg)).toBe(345);
    expect(blackRectCount(svg)).toBeGreaterThan(20);
    const bits = bitsFromSvg(svg);
    expect(bits).toHaveLength(115);
    expect(bits.slice(0, 10)).toBe('0000000000');
    expect(bits.slice(-10)).toBe('0000000000');
    expect(bits.slice(10, -10)).toBe(encodeEan13('5901234123457'));
  });

  test('round-trip decodes to the input for several first digits', () => {
    for (const code of ['5901234123457', '4006381333931', '9783161484100']) {
      expect(decodeEan13(encodeEan13(code))).toBe(code);
      const svg = ok(code, { type: 'ean13' });
      expect(decodeEan13(bitsFromSvg(svg).slice(10, -10))).toBe(code);
    }
  });

  test('rejects a wrong check digit, bad lengths and non-digits', () => {
    const wrong = generateBarcode('5901234123458', { type: 'ean13' });
    expect(wrong.status).toBe('error');
    if (wrong.status === 'error') {
      expect(wrong.error.message).toMatch(/check digit/i);
      expect(wrong.error.message).toContain('7');
    }
    expect(generateBarcode('59012341234', { type: 'ean13' }).status).toBe('error'); // 11
    expect(generateBarcode('59012341234570', { type: 'ean13' }).status).toBe('error'); // 14
    expect(generateBarcode('59012341234a7', { type: 'ean13' }).status).toBe('error');
    expect(generateBarcode('59012341234-7', { type: 'ean13' }).status).toBe('error');
  });
});

describe('UPC-A', () => {
  test('11-digit input computes the check digit (same SVG as 12-digit)', () => {
    expect(ok('03600029145', { type: 'upc' })).toBe(ok('036000291452', { type: 'upc' }));
  });

  test('UPC-A is EAN-13 with a leading zero', () => {
    expect(encodeUpc('036000291452')).toBe(encodeEan13('0036000291452'));
    const svg = ok('036000291452', { type: 'upc' });
    expect(svgWidth(svg)).toBe(345);
    expect(bitsFromSvg(svg).slice(10, -10)).toBe(encodeUpc('036000291452'));
  });

  test('rejects a wrong check digit and bad lengths', () => {
    const wrong = generateBarcode('036000291453', { type: 'upc' });
    expect(wrong.status).toBe('error');
    if (wrong.status === 'error') expect(wrong.error.message).toMatch(/check digit/i);
    expect(generateBarcode('0360002914', { type: 'upc' }).status).toBe('error'); // 10
    expect(generateBarcode('0360002914522', { type: 'upc' }).status).toBe('error'); // 13
    expect(generateBarcode('03600029145a', { type: 'upc' }).status).toBe('error');
  });
});

describe('Code 128-B', () => {
  // Start B = 104, A = 33, B = 34, checksum for "AB" = (104 + 33*1 + 34*2) % 103 = 102.
  const START_B = '11010010000';
  const STOP = '1100011101011';
  const PATTERN_A = '10100011000'; // value 33
  const PATTERN_B = '10001011000'; // value 34
  const PATTERN_102 = '11110101110'; // value 102 (FNC1)

  test('encodes start, data, checksum and stop symbols', () => {
    expect(encodeCode128B('AB')).toBe(START_B + PATTERN_A + PATTERN_B + PATTERN_102 + STOP);
    expect(encodeCode128B('A')).toBe(START_B + PATTERN_A + PATTERN_B + STOP);
  });

  test('encodes space (value 0) and tilde (value 94)', () => {
    const bits = encodeCode128B('A ~');
    expect(bits.slice(11, 22)).toBe(PATTERN_A);
    expect(bits.slice(22, 33)).toBe('11011001100'); // space
    expect(bits.slice(33, 44)).toBe('10001011110'); // ~
    expect(bits.slice(0, 11)).toBe(START_B);
    expect(bits.endsWith(STOP)).toBe(true);
  });

  test('SVG width follows the module count incl. quiet zones', () => {
    const svg = ok('Hello-123', { type: 'code128' });
    // 20 quiet + 11 start + 9*11 data + 11 checksum + 13 stop = 154 modules
    expect(svgWidth(svg)).toBe(154 * 3);
    expect(blackRectCount(svg)).toBeGreaterThan(20);
    const bits = bitsFromSvg(svg);
    expect(bits.slice(0, 10)).toBe('0000000000');
    expect(bits.slice(-10)).toBe('0000000000');
    expect(bits.slice(10, -10)).toBe(encodeCode128B('Hello-123'));
  });

  test('rejects non-printable-ASCII input', () => {
    expect(generateBarcode('café', { type: 'code128' }).status).toBe('error');
    expect(generateBarcode('A\tB', { type: 'code128' }).status).toBe('error');
    expect(generateBarcode('A\x7fB', { type: 'code128' }).status).toBe('error');
    expect(generateBarcode('A\x01B', { type: 'code128' }).status).toBe('error');
    const bad = generateBarcode('€', { type: 'code128' });
    expect(bad.status).toBe('error');
    if (bad.status === 'error') expect(bad.error.message).toMatch(/ASCII/i);
  });
});

describe('generateBarcode', () => {
  test('errors on empty input and unknown type', () => {
    expect(generateBarcode('   ', { type: 'ean13' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(generateBarcode('123456789012', { type: 'qr' }).status).toBe('error');
  });

  test('tool metadata: Design category and working sample', async () => {
    expect(tool.id).toBe('barcode-generator');
    expect(tool.category).toBe('Design');
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    expect(tool.keywords.length).toBeGreaterThan(0);
  });
});
