import { describe, expect, test } from 'vitest';
import { convertHex } from './hex-codec';

describe('convertHex', () => {
  test('encodes text to spaced lowercase hex', () => {
    expect(convertHex('hi', { mode: 'encode', spaced: true, uppercase: false })).toEqual({
      status: 'ok',
      output: '68 69',
    });
  });

  test('encodes without spaces', () => {
    expect(
      convertHex('hi', { mode: 'encode', spaced: false, uppercase: false }),
    ).toEqual({ status: 'ok', output: '6869' });
  });

  test('encodes uppercase', () => {
    expect(
      convertHex('o', { mode: 'encode', spaced: false, uppercase: true }),
    ).toEqual({ status: 'ok', output: '6F' });
  });

  test('encodes unicode as UTF-8 bytes', () => {
    expect(
      convertHex('é', { mode: 'encode', spaced: false, uppercase: false }),
    ).toEqual({ status: 'ok', output: 'c3a9' });
  });

  test('decodes hex ignoring whitespace', () => {
    expect(convertHex('68 69\n6f', { mode: 'decode' })).toEqual({
      status: 'ok',
      output: 'hio',
    });
  });

  test('odd-length hex errors', () => {
    expect(convertHex('686', { mode: 'decode' }).status).toBe('error');
  });

  test('non-hex characters error', () => {
    expect(convertHex('zz', { mode: 'decode' }).status).toBe('error');
  });

  test('invalid UTF-8 byte sequence errors', () => {
    expect(convertHex('ff', { mode: 'decode' }).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(convertHex('  ', { mode: 'encode' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
