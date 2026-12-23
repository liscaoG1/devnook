import { describe, expect, test } from 'vitest';
import tool, { extractMarkdownLinks } from './markdown-links';

const output = (input: string): string => {
  const result = extractMarkdownLinks(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('extractMarkdownLinks', () => {
  test('extracts inline links, images and reference definitions in order', () => {
    const input =
      'Check [Example](https://example.com) and ![Logo](logo.png)\n\n[ref]: https://example.org';
    expect(output(input)).toBe(
      [
        'Example → https://example.com',
        'image: Logo → logo.png',
        'ref → https://example.org',
      ].join('\n'),
    );
  });

  test('ignores an optional quoted link title', () => {
    expect(output('[Example](https://example.com "The title")')).toBe(
      'Example → https://example.com',
    );
    expect(output("![Alt](img.png 'The title')")).toBe(
      'image: Alt → img.png',
    );
  });

  test('ignores a quoted title on a reference definition', () => {
    expect(output('[docs]: https://example.com "Docs"')).toBe(
      'docs → https://example.com',
    );
  });

  test('keeps parentheses that are part of the URL', () => {
    expect(
      output('[Wiki](https://en.wikipedia.org/wiki/Foo_(bar))'),
    ).toBe('Wiki → https://en.wikipedia.org/wiki/Foo_(bar)');
  });

  test('preserves document order across lines', () => {
    const input =
      '[first]: https://first.example\n\nMiddle [second](https://second.example) end';
    expect(output(input)).toBe(
      'first → https://first.example\nsecond → https://second.example',
    );
  });

  test('does not extract bare URLs', () => {
    expect(extractMarkdownLinks('Visit https://example.com now', {})).toEqual({
      status: 'error',
      error: { message: 'No links found' },
    });
  });

  test('errors when no links are found', () => {
    expect(extractMarkdownLinks('Plain text only', {})).toEqual({
      status: 'error',
      error: { message: 'No links found' },
    });
  });

  test('errors on empty input', () => {
    expect(extractMarkdownLinks('  \n ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('markdown-links tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('markdown-links');
    expect(tool.name).toBe('Markdown Link Extractor');
    expect(tool.category).toBe('Text');
    expect(tool.options).toEqual([]);
    expect(output(tool.sample)).toContain('Example → https://example.com');
  });
});
