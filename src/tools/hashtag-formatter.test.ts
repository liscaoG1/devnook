import { describe, expect, test } from 'vitest';
import tool, { formatHashtags } from './hashtag-formatter';
import { defaultOptions } from './types';
import type { ToolOptions } from './types';

function ok(
  input: string,
  options: ToolOptions = {},
): string {
  const result = formatHashtags(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

describe('formatHashtags', () => {
  test('each line becomes a CamelCase hashtag', () => {
    expect(ok('open source\nmachine learning')).toBe(
      '#OpenSource\n#MachineLearning',
    );
  });

  test('title-cases each word by default (preserveCase=false)', () => {
    expect(ok('API docs and HTTP', { preserveCase: false })).toBe(
      '#ApiDocsAndHttp',
    );
    expect(ok('hELLO wORLD', { preserveCase: false })).toBe('#HelloWorld');
  });

  test('preserveCase=true keeps the original word casing', () => {
    expect(ok('API docs and HTTP', { preserveCase: true })).toBe(
      '#APIdocsandHTTP',
    );
    expect(ok('hello WORLD', { preserveCase: true })).toBe('#helloWORLD');
  });

  test('strips punctuation and other non-alphanumerics', () => {
    expect(ok('hello, world!')).toBe('#HelloWorld');
    expect(ok('well-known topics')).toBe('#WellKnownTopics');
    expect(ok('foo_bar baz')).toBe('#FooBarBaz');
    expect(ok("don't stop")).toBe('#DonTStop');
    expect(ok('#already tagged')).toBe('#AlreadyTagged');
  });

  test('skips empty lines and trims each line', () => {
    expect(ok('\n  hello world  \n\n\nsecond topic\n')).toBe(
      '#HelloWorld\n#SecondTopic',
    );
  });

  test('keeps digits', () => {
    expect(ok('top 10 tips of 2024')).toBe('#Top10TipsOf2024');
  });

  test('keeps unicode letters', () => {
    expect(ok('café culture')).toBe('#CaféCulture');
  });

  test('errors on empty input', () => {
    expect(formatHashtags('   \n \n', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });

  test('errors when no line yields a valid hashtag', () => {
    const result = formatHashtags('!!!\n---\n   ', {});
    expect(result.status).toBe('error');
  });
});

describe('hashtag-formatter tool metadata', () => {
  test('identity, category, option defaults, and sample', () => {
    expect(tool.id).toBe('hashtag-formatter');
    expect(tool.name).toBe('Hashtag Formatter');
    expect(tool.category).toBe('Text');
    expect(tool.keywords.length).toBeGreaterThan(0);
    const preserve = tool.options.find((o) => o.key === 'preserveCase');
    expect(preserve?.kind).toBe('checkbox');
    expect(defaultOptions(tool).preserveCase).toBe(false);
    expect(tool.sample.trim()).not.toBe('');
  });

  test('sample produces output with default options', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('#');
      for (const line of result.output.split('\n')) {
        expect(line.startsWith('#')).toBe(true);
        expect(line).not.toContain(' ');
      }
    }
  });
});
