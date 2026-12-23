import { describe, expect, test } from 'vitest';
import { convertTextEncoding } from './text-encodings';

const enc = (mode: string) => ({ mode, direction: 'encode' });
const dec = (mode: string) => ({ mode, direction: 'decode' });

describe('text-encodings', () => {
  test('base32 RFC4648 vectors', () => {
    expect(convertTextEncoding('foo', enc('base32'))).toEqual({
      status: 'ok',
      output: 'MZXW6===',
    });
    expect(convertTextEncoding('MZXW6===', dec('base32'))).toEqual({
      status: 'ok',
      output: 'foo',
    });
    expect(convertTextEncoding('mzxw6', dec('base32'))).toEqual({
      status: 'ok',
      output: 'foo',
    });
  });

  test('binary encode/decode', () => {
    expect(convertTextEncoding('Hi', enc('binary'))).toEqual({
      status: 'ok',
      output: '01001000 01101001',
    });
    expect(convertTextEncoding('01001000 01101001', dec('binary'))).toEqual({
      status: 'ok',
      output: 'Hi',
    });
    expect(convertTextEncoding('012', dec('binary')).status).toBe('error');
  });

  test('ascii decimal codes', () => {
    expect(convertTextEncoding('AB', enc('ascii'))).toEqual({
      status: 'ok',
      output: '65 66',
    });
    expect(convertTextEncoding('65, 66', dec('ascii'))).toEqual({
      status: 'ok',
      output: 'AB',
    });
    expect(convertTextEncoding('999', dec('ascii')).status).toBe('error');
  });

  test('octal byte codes', () => {
    expect(convertTextEncoding('AB', enc('octal'))).toEqual({
      status: 'ok',
      output: '101 102',
    });
    expect(convertTextEncoding('101 102', dec('octal'))).toEqual({
      status: 'ok',
      output: 'AB',
    });
  });

  test('code points U+ notation', () => {
    expect(convertTextEncoding('Aé😀', enc('codepoints'))).toEqual({
      status: 'ok',
      output: 'U+0041 U+00E9 U+1F600',
    });
    expect(convertTextEncoding('U+0041 U+00E9', dec('codepoints'))).toEqual({
      status: 'ok',
      output: 'Aé',
    });
  });

  test('rot13 is its own inverse', () => {
    const once = convertTextEncoding('Hello, World!', enc('rot13'));
    expect(once).toEqual({ status: 'ok', output: 'Uryyb, Jbeyq!' });
    if (once.status === 'ok') {
      expect(convertTextEncoding(once.output, enc('rot13'))).toEqual({
        status: 'ok',
        output: 'Hello, World!',
      });
    }
  });

  test('morse round trip', () => {
    expect(convertTextEncoding('SOS', enc('morse'))).toEqual({
      status: 'ok',
      output: '... --- ...',
    });
    expect(convertTextEncoding('... --- ...', dec('morse'))).toEqual({
      status: 'ok',
      output: 'SOS',
    });
    expect(convertTextEncoding('... --- ... / -', dec('morse')).status).toBe('ok');
    expect(convertTextEncoding('.-.-x', dec('morse')).status).toBe('error');
  });

  test('roman numerals', () => {
    expect(convertTextEncoding('1994', enc('roman'))).toEqual({
      status: 'ok',
      output: 'MCMXCIV',
    });
    expect(convertTextEncoding('MCMXCIV', dec('roman'))).toEqual({
      status: 'ok',
      output: '1994',
    });
    expect(convertTextEncoding('4000', enc('roman')).status).toBe('error');
    expect(convertTextEncoding('IIII', dec('roman')).status).toBe('error');
    expect(convertTextEncoding('0', enc('roman')).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(convertTextEncoding('  ', enc('base32'))).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
