import { describe, expect, test } from 'vitest';
import tool, { markdownToHtml } from './markdown-to-html';

async function output(input: string): Promise<string> {
  const result = await markdownToHtml(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

describe('markdownToHtml', () => {
  test('converts the sample heading and bold text', async () => {
    const html = await output('# Title\n\nSome **bold** text.');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<p>Some <strong>bold</strong> text.</p>');
  });

  test('converts lists and links', async () => {
    const html = await output('- one\n- two\n\n[Example](https://example.com)');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<li>two</li>');
    expect(html).toContain('<a href="https://example.com">Example</a>');
  });

  test('errors on empty input', async () => {
    const result = await markdownToHtml('   ', {});
    expect(result).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('markdown-to-html tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('markdown-to-html');
    expect(tool.name).toBe('Markdown to HTML');
    expect(tool.category).toBe('Text');
    expect(tool.sample).toBe('# Title\n\nSome **bold** text.');
    expect(tool.options).toEqual([]);
  });
});
