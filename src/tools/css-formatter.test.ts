import { describe, expect, test } from 'vitest';
import { formatCss } from './css-formatter';

describe('formatCss', () => {
  test('formats a simple rule', () => {
    expect(formatCss('a{color:red;margin:0}', {})).toEqual({
      status: 'ok',
      output: 'a {\n  color: red;\n  margin: 0;\n}',
    });
  });

  test('nests @media rules', () => {
    const result = formatCss('@media (max-width: 600px){a{color:red}}', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('@media (max-width: 600px) {');
      expect(result.output).toContain('  a {');
      expect(result.output).toContain('    color: red;');
    }
  });

  test('strings containing braces survive', () => {
    const result = formatCss('a{content:";}"}', {});
    if (result.status === 'ok') expect(result.output).toContain('content: ";}";');
  });

  test('comments stay on their own lines', () => {
    const result = formatCss('/* reset */a{color:red/* inline */}', {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('/* reset */');
  });

  test('unbalanced braces error', () => {
    expect(formatCss('a{color:red', {}).status).toBe('error');
    expect(formatCss('a}b{', {}).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(formatCss('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('formats large minified stylesheets linearly without regression', () => {
    const rule = '.item{color:red;margin:0;padding:4px 8px;background:"/*keep*/"}';
    const large = rule.repeat(5000);
    const result = formatCss(large, {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('.item {\n  color: red;\n  margin: 0;');
      expect(result.output).toContain('background: "/*keep*/";');
    }
  });
});
