import { describe, expect, test } from 'vitest';
import tool, { htmlToMarkdown } from './html-to-markdown';
import type { ToolOptions } from './types';

const output = (input: string, options: ToolOptions = {}): string => {
  const result = htmlToMarkdown(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const sample = '<h1>Title</h1><p>Some <strong>bold</strong> text.</p>';

describe('htmlToMarkdown', () => {
  test('uses ATX headings by default', () => {
    expect(output(sample)).toBe('# Title\n\nSome **bold** text.');
    expect(output(sample, { headingStyle: 'atx' })).toBe(
      '# Title\n\nSome **bold** text.',
    );
  });

  test('uses setext headings when requested', () => {
    expect(output(sample, { headingStyle: 'setext' })).toBe(
      'Title\n=====\n\nSome **bold** text.',
    );
  });

  test('falls back to ATX for an unknown heading style', () => {
    expect(output(sample, { headingStyle: 'bogus' })).toBe(
      '# Title\n\nSome **bold** text.',
    );
  });

  test('converts links', () => {
    expect(output('<p><a href="https://example.com">Example</a></p>')).toBe(
      '[Example](https://example.com)',
    );
  });

  test('errors on empty input', () => {
    expect(htmlToMarkdown('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('html-to-markdown tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('html-to-markdown');
    expect(tool.name).toBe('HTML to Markdown');
    expect(tool.category).toBe('Text');
    expect(tool.sample).toBe(sample);
    expect(tool.options).toEqual([
      {
        key: 'headingStyle',
        label: 'Heading style',
        kind: 'select',
        choices: [
          { value: 'atx', label: 'ATX (#)' },
          { value: 'setext', label: 'Setext (===)' },
        ],
        default: 'atx',
      },
    ]);
  });
});
