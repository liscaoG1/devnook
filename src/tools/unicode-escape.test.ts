import { describe, expect, test } from 'vitest';
import { convertUnicodeEscape } from './unicode-escape';

const decode = { mode: 'decode', asciiOnly: false };
const encode = { mode: 'encode', asciiOnly: false };

describe('convertUnicodeEscape', () => {
  test('decodes \\u, \\x and standard escapes', () => {
    expect(convertUnicodeEscape(String.raw`caf\u00e9 \n \x41`, decode)).toEqual({
      status: 'ok',
      output: 'café \n A',
    });
  });

  test('decodes surrogate pairs', () => {
    expect(convertUnicodeEscape(String.raw`\ud83d\ude00`, decode)).toEqual({
      status: 'ok',
      output: '😀',
    });
  });

  test('malformed \\u escape errors', () => {
    const result = convertUnicodeEscape(String.raw`bad \u12`, decode);
    expect(result.status).toBe('error');
  });

  test('unknown escape errors', () => {
    expect(convertUnicodeEscape(String.raw`bad \q`, decode).status).toBe('error');
  });

  test('encode escapes non-ASCII as \\uXXXX', () => {
    expect(convertUnicodeEscape('café', encode)).toEqual({
      status: 'ok',
      output: String.raw`caf\u00e9`,
    });
  });

  test('encode escapes newlines and backslashes', () => {
    expect(convertUnicodeEscape('a\nb\\c', encode)).toEqual({
      status: 'ok',
      output: String.raw`a\nb\\c`,
    });
  });

  test('asciiOnly also escapes quotes', () => {
    expect(convertUnicodeEscape(`say "hi"`, { mode: 'encode', asciiOnly: true })).toEqual({
      status: 'ok',
      output: String.raw`say \"hi\"`,
    });
  });

  test('empty input errors', () => {
    expect(convertUnicodeEscape('  ', decode)).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
