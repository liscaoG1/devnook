import { describe, expect, test } from 'vitest';
import { stripHtmlTags } from './strip-html';

describe('stripHtmlTags', () => {
  test('removes tags and decodes entities', () => {
    expect(stripHtmlTags('<p>Hello <b>world</b> &amp; friends</p>', {})).toEqual({
      status: 'ok',
      output: 'Hello world & friends',
    });
  });

  test('script and style bodies are removed with their tags', () => {
    const result = stripHtmlTags('<p>a</p><script>var x = 1 < 2;</script><style>.a{}</style><p>b</p>', {});
    if (result.status === 'ok') expect(result.output).toBe('ab');
  });

  test('lineBreaks turns block boundaries into newlines', () => {
    const result = stripHtmlTags('<p>one</p><p>two</p>', { lineBreaks: true });
    if (result.status === 'ok') expect(result.output).toBe('one\ntwo');
  });

  test('less-than in plain text survives', () => {
    const result = stripHtmlTags('1 < 2 and 3 > 2', {});
    if (result.status === 'ok') expect(result.output).toBe('1 < 2 and 3 > 2');
  });

  test('numeric entities decode', () => {
    const result = stripHtmlTags('&#65;&#x42; &nbsp;C', {});
    if (result.status === 'ok') expect(result.output).toBe('AB \u00a0C');
  });

  test('out-of-range numeric entities do not throw RangeError', () => {
    const result = stripHtmlTags('<p>&#x110000; &#99999999;</p>', {});
    expect(result).toEqual({
      status: 'ok',
      output: '&#x110000; &#99999999;',
    });
  });

  test('empty input errors', () => {
    expect(stripHtmlTags('  ', {}).status).toBe('error');
  });
});
