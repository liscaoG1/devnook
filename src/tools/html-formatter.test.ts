import { describe, expect, test } from 'vitest';
import { formatHtml } from './html-formatter';

describe('formatHtml', () => {
  test('indents nested block elements', () => {
    const result = formatHtml('<div><p>hello</p><p>world</p></div>', {
      indent: 2,
    });
    expect(result).toEqual({
      status: 'ok',
      output: '<div>\n  <p>hello</p>\n  <p>world</p>\n</div>',
    });
  });

  test('inline content stays on one line', () => {
    const result = formatHtml('<p>hello <b>bold</b> again</p>', { indent: 2 });
    expect(result).toEqual({
      status: 'ok',
      output: '<p>hello <b>bold</b> again</p>',
    });
  });

  test('void elements need no closing tag', () => {
    const result = formatHtml('<div><img src="a.png"><br></div>', {
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('<img src="a.png">');
      expect(result.output).toContain('<br>');
    }
  });

  test('doctype and comments preserved', () => {
    const result = formatHtml('<!DOCTYPE html><!-- c --><html><body>x</body></html>', {
      indent: 2,
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('<!DOCTYPE html>');
      expect(result.output).toContain('<!-- c -->');
      expect(result.output).toContain('<body>x</body>');
    }
  });

  test('mismatched tags error', () => {
    expect(formatHtml('<div><p>x</div>', { indent: 2 }).status).toBe('error');
  });

  test('preserves > inside double- and single-quoted attributes including void elements', () => {
    const input = '<div data-expr="a > b" data-alt=\'x > y\'><input placeholder="1 > 0"><p>hi</p></div>';
    const result = formatHtml(input, { indent: 2 });
    expect(result).toEqual({
      status: 'ok',
      output: '<div><input placeholder="1 > 0">\n  <p>hi</p>\n</div>'.replace(
        '<div>',
        '<div data-expr="a > b" data-alt=\'x > y\'>',
      ),
    });
  });

  test('unterminated quote inside tag errors', () => {
    const result = formatHtml('<div title="unterminated></div>', { indent: 2 });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toContain('Unterminated tag');
    }
  });

  test('empty input errors', () => {
    expect(formatHtml('  ', { indent: 2 })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('preserves < inside script and style bodies', () => {
    const scriptRes = formatHtml('<script>if (a < b) run();</script>', { indent: 2 });
    expect(scriptRes).toEqual({
      status: 'ok',
      output: '<script>if (a < b) run();</script>',
    });

    const styleRes = formatHtml('<STYLE>.a > .b { content: "<"; }</STYLE>', { indent: 2 });
    expect(styleRes).toEqual({
      status: 'ok',
      output: '<STYLE>.a > .b { content: "<"; }</STYLE>',
    });
  });

  test('unclosed script or style returns descriptive error', () => {
    expect(formatHtml('<script>if (a < b) run();', { indent: 2 })).toEqual({
      status: 'error',
      error: { message: 'Unclosed element <script>' },
    });
    expect(formatHtml('<style>body { color: red; }', { indent: 2 })).toEqual({
      status: 'error',
      error: { message: 'Unclosed element <style>' },
    });
  });
});
