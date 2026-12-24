import { describe, expect, test } from 'vitest';
import { formatXml } from './xml-formatter';

const format = { mode: 'format', indent: 2 };
const minify = { mode: 'minify', indent: 2 };

describe('formatXml', () => {
  test('pretty-prints nested elements', () => {
    const result = formatXml(
      '<root><item id="1">hello</item><item id="2"><sub>x</sub></item></root>',
      format,
    );
    expect(result).toEqual({
      status: 'ok',
      output:
        '<root>\n  <item id="1">hello</item>\n  <item id="2">\n    <sub>x</sub>\n  </item>\n</root>',
    });
  });

  test('keeps an element with only text inline', () => {
    const result = formatXml('<a>\n  some text\n</a>', format);
    expect(result).toEqual({ status: 'ok', output: '<a>some text</a>' });
  });

  test('preserves CDATA and comments verbatim', () => {
    const result = formatXml('<a><!-- note --><![CDATA[<raw>]]></a>', format);
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('<!-- note -->');
      expect(result.output).toContain('<![CDATA[<raw>]]>');
    }
  });

  test('minify removes inter-tag whitespace', () => {
    const result = formatXml('<root>\n  <a> x </a>\n  <b/>\n</root>', minify);
    expect(result).toEqual({
      status: 'ok',
      output: '<root><a>x</a><b/></root>',
    });
  });

  test('self-closing tags stay on their own line', () => {
    const result = formatXml('<root><br/><hr/></root>', format);
    expect(result).toEqual({
      status: 'ok',
      output: '<root>\n  <br/>\n  <hr/>\n</root>',
    });
  });

  test('mismatched closing tag errors naming the tag', () => {
    const result = formatXml('<root><a></b></root>', format);
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toContain('b');
    }
  });

  test('unclosed tag errors at end of input', () => {
    const result = formatXml('<root><a>text</a>', format);
    expect(result.status).toBe('error');
  });

  test('handles > inside double- and single-quoted attributes and self-closing tags', () => {
    const input = '<root><item expr="a > b" alt=\'x > y\'>ok</item><flag cond="1 > 0"/></root>';
    const formatted = formatXml(input, format);
    expect(formatted).toEqual({
      status: 'ok',
      output: '<root>\n  <item expr="a > b" alt=\'x > y\'>ok</item>\n  <flag cond="1 > 0"/>\n</root>',
    });
    const minified = formatXml('<root>\n  <item expr="a > b" alt=\'x > y\'> ok </item>\n  <flag cond="1 > 0"/>\n</root>', minify);
    expect(minified).toEqual({
      status: 'ok',
      output: '<root><item expr="a > b" alt=\'x > y\'>ok</item><flag cond="1 > 0"/></root>',
    });
  });

  test('handles > inside declarations and DOCTYPE internal subsets', () => {
    const input = '<!DOCTYPE root [ <!ENTITY gt ">"> ]><root><a title="1 > 2">x</a></root>';
    const result = formatXml(input, format);
    expect(result).toEqual({
      status: 'ok',
      output: '<!DOCTYPE root [ <!ENTITY gt ">"> ]>\n<root>\n  <a title="1 > 2">x</a>\n</root>',
    });
  });

  test('unterminated quotes in tags or declarations error loudly', () => {
    const badTag = formatXml('<root><item expr="a > b></root>', format);
    expect(badTag.status).toBe('error');
    if (badTag.status === 'error') {
      expect(badTag.error.message).toContain('Unterminated tag');
    }

    const badDecl = formatXml('<!DOCTYPE root [ <!ENTITY gt "> ]><root/>', format);
    expect(badDecl.status).toBe('error');
    if (badDecl.status === 'error') {
      expect(badDecl.error.message).toContain('Unterminated declaration');
    }
  });

  test('empty input errors', () => {
    expect(formatXml('  ', format)).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('reports accurate 1-based line number on multi-line syntax errors', () => {
    const result = formatXml('<root>\n  <a>1</a>\n  <b>2</b>\n  <!-- unterminated', format);
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.line).toBe(4);
    }
  });
});
