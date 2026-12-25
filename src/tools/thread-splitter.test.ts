import { describe, expect, test } from 'vitest';
import tool, { splitThread } from './thread-splitter';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

function ok(
  input: string,
  options: ToolOptions = {},
): string {
  const result = splitThread(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

describe('splitThread', () => {
  test('short text stays a single unnumbered post even when numbering is on', () => {
    expect(ok('hello world', { limit: 280, numbered: true })).toBe('hello world');
    expect(ok('hello world', { limit: 11, numbered: true })).toBe('hello world');
  });

  test('collapses all whitespace runs to single spaces first', () => {
    expect(ok('a  \n\t b   c\r\nd', { limit: 280, numbered: false })).toBe(
      'a b c d',
    );
  });

  test('unnumbered greedy word-boundary chunks separated by blank lines', () => {
    const output = ok('one two three four five', {
      limit: 12,
      numbered: false,
    });
    expect(output).toBe('one two\n\nthree four\n\nfive');
    for (const post of output.split('\n\n')) {
      expect(post.length).toBeLessThanOrEqual(12);
    }
  });

  test('numbered posts carry a (i/n) suffix within the limit', () => {
    const output = ok('one two three four five', {
      limit: 12,
      numbered: true,
    });
    const posts = output.split('\n\n');
    expect(posts.length).toBeGreaterThan(1);
    posts.forEach((post, i) => {
      expect(post.length).toBeLessThanOrEqual(12);
      expect(post).toMatch(new RegExp(` \\(${i + 1}/${posts.length}\\)$`));
    });
    // Content words are preserved in order, suffixes aside.
    const words = posts
      .map((p) => p.replace(/ \(\d+\/\d+\)$/, ''))
      .join(' ')
      .split(' ');
    expect(words).toEqual(['one', 'two', 'three', 'four', 'five']);
  });

  test('exact-fit text is a single post', () => {
    expect(ok('1234567890', { limit: 10, numbered: false })).toBe('1234567890');
  });

  test('a single word longer than the limit is hard-split, nothing lost', () => {
    const output = ok('abcdefghijklmnopqrst', { limit: 10, numbered: false });
    expect(output).toBe('abcdefghij\n\nklmnopqrst');
    const output2 = ok('hi abcdefghijklmnopqrst bye', {
      limit: 10,
      numbered: false,
    });
    expect(output2.split('\n\n').join(' ')).toBe(
      'hi abcdefghij klmnopqrst bye',
    );
    for (const post of output2.split('\n\n')) {
      expect(post.length).toBeLessThanOrEqual(10);
    }
  });

  test('numbered long word stays within limit including suffix', () => {
    const output = ok('abcdefghijklmnopqrstuv', { limit: 12, numbered: true });
    const posts = output.split('\n\n');
    expect(posts.length).toBeGreaterThan(1);
    for (const post of posts) expect(post.length).toBeLessThanOrEqual(12);
    const rejoined = posts
      .map((p) => p.replace(/ \(\d+\/\d+\)$/, ''))
      .join('');
    expect(rejoined).toBe('abcdefghijklmnopqrstuv');
  });

  test('errors on empty input', () => {
    expect(splitThread('   ', { limit: 280, numbered: true })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors on invalid limits', () => {
    for (const limit of [0, -5, NaN, 'abc']) {
      const result = splitThread('hello world this is long', {
        limit,
        numbered: false,
      });
      expect(result.status).toBe('error');
      if (result.status === 'error') {
        expect(result.error.message).toMatch(/limit/i);
      }
    }
  });

  test('errors when the limit cannot fit a numbered suffix for a multi-post thread', () => {
    const result = splitThread('hello world hello world', {
      limit: 6,
      numbered: true,
    });
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toMatch(/limit|too small/i);
    }
  });

  test('defaults: limit 280 keeps a long paragraph within 280 per post', () => {
    const paragraph = Array.from({ length: 60 }, () => 'word').join(' ');
    const output = ok(paragraph, { limit: 280, numbered: true });
    const posts = output.split('\n\n');
    expect(posts.length).toBeGreaterThan(1);
    for (const post of posts) expect(post.length).toBeLessThanOrEqual(280);
  });

  test('does not split UTF-16 surrogate pairs on odd limits and errors when limit=1 on surrogate pair', () => {
    const output = ok('😀'.repeat(20), { limit: 5, numbered: false });
    const posts = output.split('\n\n');
    expect(posts.join('')).toBe('😀'.repeat(20));
    const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    for (const post of posts) {
      expect(post.length).toBeLessThanOrEqual(5);
      expect(loneSurrogate.test(post)).toBe(false);
    }

    const tooSmall = splitThread('😀😀', { limit: 1, numbered: false });
    expect(tooSmall.status).toBe('error');
  });
});

describe('thread-splitter tool metadata', () => {
  test('identity, category, option defaults, and sample', () => {
    expect(tool.id).toBe('thread-splitter');
    expect(tool.name).toBe('Thread Splitter');
    expect(tool.category).toBe('Text');
    expect(tool.keywords.length).toBeGreaterThan(0);
    const defaults = defaultOptions(tool);
    expect(defaults.limit).toBe(280);
    expect(defaults.numbered).toBe(true);
    expect(tool.sample.trim()).not.toBe('');
  });

  test('sample produces output within the default limit', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.trim()).not.toBe('');
      for (const post of result.output.split('\n\n')) {
        expect(post.length).toBeLessThanOrEqual(280);
      }
    }
  });
});
