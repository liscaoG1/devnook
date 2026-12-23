import { describe, expect, test } from 'vitest';
import { convertQueryString } from './query-string';

describe('convertQueryString parse', () => {
  test('parses a full URL into decoded pairs', () => {
    expect(
      convertQueryString('https://ex.com/p?q=hello+world&page=2#frag', {
        direction: 'parse',
      }),
    ).toEqual({ status: 'ok', output: 'q = hello world\npage = 2' });
  });

  test('parses bare query strings and repeated keys', () => {
    const result = convertQueryString('?a=1&a=2&b=%26x', { direction: 'parse' });
    expect(result).toEqual({ status: 'ok', output: 'a = 1\na = 2\nb = &x' });
  });

  test('flag without value yields empty string', () => {
    expect(convertQueryString('debug', { direction: 'parse' })).toEqual({
      status: 'ok',
      output: 'debug = ',
    });
  });
});

describe('convertQueryString build', () => {
  test('builds from key=value lines', () => {
    expect(
      convertQueryString('q = hello world\npage = 2', { direction: 'build' }),
    ).toEqual({ status: 'ok', output: 'q=hello%20world&page=2' });
  });

  test('builds from a JSON object', () => {
    expect(
      convertQueryString('{"q":"a&b","n":2,"ok":true}', { direction: 'build' }),
    ).toEqual({ status: 'ok', output: 'q=a%26b&n=2&ok=true' });
  });

  test('empty input errors', () => {
    expect(convertQueryString('  ', { direction: 'parse' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
