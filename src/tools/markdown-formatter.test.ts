import { describe, expect, test } from 'vitest';
import tool, { markdownFormatter } from './markdown-formatter';
import type { ToolOptions } from './types';

const output = (input: string, options: ToolOptions = {}): string => {
  const result = markdownFormatter(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('markdownFormatter', () => {
  test('adds a space after headings, trims line ends, collapses blanks and converts bullets to -', () => {
    const input = '#Title\n\nBody text   \n\n\n\n* one\n+ two\n';
    expect(output(input)).toBe('# Title\n\nBody text\n\n\n- one\n- two');
  });

  test.each([
    ['*', '* a\n* b'],
    ['+', '+ a\n+ b'],
    ['-', '- a\n- b'],
  ])('converts list markers to %s', (bullet, expected) => {
    expect(output('- a\n+ b', { bullet })).toBe(expected);
  });

  test('defaults to - for an unknown bullet option', () => {
    expect(output('* a', { bullet: '•' })).toBe('- a');
  });

  test('preserves list indentation', () => {
    expect(output('  * nested\n    + deep', { bullet: '-' })).toBe(
      '  - nested\n    - deep',
    );
  });

  test('leaves numbered lists and horizontal rules alone', () => {
    expect(output('1. one\n\n---\n\n***', { bullet: '-' })).toBe(
      '1. one\n\n---\n\n***',
    );
  });

  test('fixes heading levels but not 7 hashes or a bare marker', () => {
    expect(output('###Sub\n\n#######seven\n\n##')).toBe(
      '### Sub\n\n#######seven\n\n##',
    );
  });

  test('collapses 3+ blank lines to 2 but keeps 2', () => {
    expect(output('a\n\n\nb')).toBe('a\n\n\nb');
    expect(output('a\n\n\n\nb')).toBe('a\n\n\nb');
    expect(output('a\n\n\n\n\n\nb')).toBe('a\n\n\nb');
  });

  test('trims trailing spaces and the end of the output', () => {
    expect(output('a   \n\n\n')).toBe('a');
    expect(output('a\t \nb  ')).toBe('a\nb');
  });

  test('errors on empty input', () => {
    expect(markdownFormatter('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});

describe('markdown-formatter tool metadata', () => {
  test('matches the spec', () => {
    expect(tool.id).toBe('markdown-formatter');
    expect(tool.name).toBe('Markdown Formatter');
    expect(tool.category).toBe('Text');
    expect(tool.options).toEqual([
      {
        key: 'bullet',
        label: 'Bullet',
        kind: 'select',
        choices: [
          { value: '-', label: '-' },
          { value: '*', label: '*' },
          { value: '+', label: '+' },
        ],
        default: '-',
      },
    ]);
    expect(output(tool.sample)).toContain('# Title');
  });
});
