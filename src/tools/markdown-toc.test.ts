import { describe, expect, test } from 'vitest';
import tool, { githubSlug, markdownToc } from './markdown-toc';

const output = (input: string): string => {
  const result = markdownToc(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('githubSlug', () => {
  test.each([
    ['Hello, World!', 'hello-world'],
    ["What's New?", 'whats-new'],
    ['C++ & C#', 'c--c'],
    ['Already-Hyphenated Title', 'already-hyphenated-title'],
    ['snake_case stays', 'snake_case-stays'],
  ])('%s -> %s', (input, expected) => {
    expect(githubSlug(input)).toBe(expected);
  });
});

describe('markdownToc', () => {
  test('builds a nested list by heading level', () => {
    const input = '# Title\n\n## Section A\n\n### Subsection\n\n## Section B';
    expect(output(input)).toBe(
      [
        '- [Title](#title)',
        '  - [Section A](#section-a)',
        '    - [Subsection](#subsection)',
        '  - [Section B](#section-b)',
      ].join('\n'),
    );
  });

  test('indents by absolute level when the first heading is deeper', () => {
    expect(output('## Section')).toBe('  - [Section](#section)');
  });

  test('dedupes repeated slugs with -1, -2 suffixes', () => {
    const input = '# Install\n\n## Install\n\n## Install';
    expect(output(input)).toBe(
      [
        '- [Install](#install)',
        '  - [Install](#install-1)',
        '  - [Install](#install-2)',
      ].join('\n'),
    );
  });

  test('strips closing hashes and inline formatting', () => {
    const input = '## **Bold** and `code` ##';
    expect(output(input)).toBe('  - [Bold and code](#bold-and-code)');
  });

  test('ignores headings inside fenced code blocks', () => {
    const input = '# Real\n\n```\n# Fake\n```\n\n## Next';
    const toc = output(input);
    expect(toc).toContain('[Real](#real)');
    expect(toc).toContain('[Next](#next)');
    expect(toc).not.toContain('Fake');
  });

  test('requires a space after the hashes', () => {
    expect(markdownToc('#NoSpace', {})).toEqual({
      status: 'error',
      error: { message: 'No headings found' },
    });
  });

  test('errors when there are no headings', () => {
    expect(markdownToc('Just a paragraph.\n\n- a list', {})).toEqual({
      status: 'error',
      error: { message: 'No headings found' },
    });
  });

  test('errors on empty input', () => {
    expect(markdownToc('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('markdown-toc tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('markdown-toc');
    expect(tool.name).toBe('Markdown TOC Generator');
    expect(tool.category).toBe('Text');
    expect(tool.options).toEqual([]);
    expect(output(tool.sample)).toContain('[Title](#title)');
  });
});
