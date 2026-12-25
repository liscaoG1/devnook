import { describe, expect, test } from 'vitest';
import { minifyHtml } from './html-minifier';

describe('minifyHtml', () => {
  test('collapses whitespace and strips comments', () => {
    expect(minifyHtml('<div>\n  <!-- c -->\n  <p>  hello   world  </p>\n</div>', {})).toEqual({
      status: 'ok',
      output: '<div><p>hello world</p></div>',
    });
  });

  test('preserves pre content verbatim', () => {
    const result = minifyHtml('<pre>  a\n   b  </pre><p> x </p>', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('<pre>  a\n   b  </pre>');
      expect(result.output).toContain('<p>x</p>');
    }
  });

  test('keeps a single space between inline text runs', () => {
    const result = minifyHtml('<p>hello <b>bold</b> again</p>', {});
    if (result.status === 'ok') expect(result.output).toBe('<p>hello <b>bold</b> again</p>');
  });

  test('preserves > inside double- and single-quoted attributes while collapsing whitespace', () => {
    const result = minifyHtml(
      '<div data-a="1 > 0" data-b=\'2 > 1\'>\n  <img alt="a > b" src="x.png">\n  <p>  hi  </p>\n</div>',
      {},
    );
    expect(result).toEqual({
      status: 'ok',
      output: '<div data-a="1 > 0" data-b=\'2 > 1\'><img alt="a > b" src="x.png"><p>hi</p></div>',
    });
  });

  test('unterminated quote in tag errors', () => {
    const result = minifyHtml('<div data-a="unterminated></div>', {});
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toContain('Unterminated tag');
    }
  });

  test('empty input errors', () => {
    expect(minifyHtml('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('preserves < inside script and style bodies verbatim', () => {
    const result = minifyHtml('<div>\n  <script>if (a < b) run();</script>\n  <style>.a > .b { content: "<"; }</style>\n</div>', {});
    expect(result).toEqual({
      status: 'ok',
      output: '<div><script>if (a < b) run();</script><style>.a > .b { content: "<"; }</style></div>',
    });
  });

  test('unclosed script returns Unclosed element <script>', () => {
    expect(minifyHtml('<script>if (a < b) run();', {})).toEqual({
      status: 'error',
      error: { message: 'Unclosed element <script>' },
    });
  });
});
