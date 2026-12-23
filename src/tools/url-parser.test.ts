import { describe, expect, test } from 'vitest';
import tool, { parseUrl } from './url-parser';

const output = (input: string): string => {
  const result = parseUrl(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('parseUrl', () => {
  test('dissects a full URL with decoded query pairs', () => {
    const input =
      'https://example.com:8080/search?q=hello%20world&page=2&tag=a&tag=b#results';
    expect(output(input)).toBe(
      [
        'Protocol: https:',
        'Host: example.com',
        'Port: 8080',
        'Path: /search',
        'Query:',
        '  q = hello world',
        '  page = 2',
        '  tag = a',
        '  tag = b',
        'Fragment: results',
      ].join('\n'),
    );
  });

  test('adds https:// when the scheme is missing', () => {
    expect(output('example.com/path?x=1')).toBe(
      [
        'Protocol: https:',
        'Host: example.com',
        'Path: /path',
        'Query:',
        '  x = 1',
        'Fragment:',
      ].join('\n'),
    );
  });

  test('handles a protocol-relative URL', () => {
    const out = output('//example.com/x');
    expect(out).toContain('Protocol: https:');
    expect(out).toContain('Host: example.com');
    expect(out).toContain('Path: /x');
  });

  test('treats host:port without slashes as scheme-less', () => {
    const out = output('localhost:3000/app');
    expect(out).toContain('Host: localhost');
    expect(out).toContain('Port: 3000');
    expect(out).toContain('Path: /app');
  });

  test('omits Port for a default port and Query when absent', () => {
    const out = output('https://example.com:443/a#frag');
    expect(out).not.toContain('Port:');
    expect(out).not.toContain('Query:');
    expect(out).toContain('Fragment: frag');
  });

  test('decodes + and percent escapes in query values', () => {
    expect(output('https://example.com/?q=hello+world%21')).toContain(
      'q = hello world!',
    );
  });

  test('decodes query keys too', () => {
    expect(output('https://example.com/?a%20b=c')).toContain('a b = c');
  });

  test('defaults the path to /', () => {
    expect(output('https://example.com')).toContain('Path: /');
  });

  test('errors on unparseable URLs', () => {
    expect(parseUrl('https://', {})).toEqual({
      status: 'error',
      error: { message: 'Input is not a valid URL' },
    });
    expect(parseUrl('not a url', {})).toEqual({
      status: 'error',
      error: { message: 'Input is not a valid URL' },
    });
  });

  test('errors on empty input', () => {
    expect(parseUrl('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('url-parser tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('url-parser');
    expect(tool.name).toBe('URL Parser');
    expect(tool.category).toBe('Encode & inspect');
    expect(tool.options).toEqual([]);
    expect(output(tool.sample)).toContain('Protocol: https:');
  });
});
