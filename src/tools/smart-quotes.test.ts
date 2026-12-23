import { describe, expect, test } from 'vitest';
import tool, { convertSmartQuotes } from './smart-quotes';
import { defaultOptions } from './types';

function ok(input: string): string {
  const result = convertSmartQuotes(input, {});
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
}

describe('convertSmartQuotes', () => {
  test('curly double quotes become straight double quotes', () => {
    expect(ok('“hello world”')).toBe('"hello world"');
    expect(ok('„quoted“')).toBe('"quoted"');
  });

  test('curly single quotes become straight single quotes', () => {
    expect(ok('‘hello’')).toBe("'hello'");
  });

  test('curly apostrophes inside words become straight apostrophes', () => {
    expect(ok('don’t')).toBe("don't");
    expect(ok('’tis the season')).toBe("'tis the season");
    expect(ok('it‘s fine')).toBe("it's fine");
  });

  test('en and em dashes become hyphens', () => {
    expect(ok('pages 1–42')).toBe('pages 1-42');
    expect(ok('word—another')).toBe('word-another');
    expect(ok('a – b — c')).toBe('a - b - c');
  });

  test('ellipsis becomes three dots', () => {
    expect(ok('wait…')).toBe('wait...');
    expect(ok('one… two…')).toBe('one... two...');
  });

  test('a combined sentence is fully straightened', () => {
    const input = '“Don’t go,” she said—then paused…';
    expect(ok(input)).toBe('"Don\'t go," she said-then paused...');
  });

  test('already-straight text is unchanged', () => {
    const input = `"plain" isn't it - really... yes`;
    expect(ok(input)).toBe(input);
  });

  test('preserves newlines and unrelated unicode', () => {
    const input = 'café 🔐\n“next” line';
    expect(ok(input)).toBe('café 🔐\n"next" line');
  });

  test('errors on empty input', () => {
    expect(convertSmartQuotes('   ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
    expect(convertSmartQuotes('', {}).status).toBe('error');
  });
});

describe('smart-quotes tool metadata', () => {
  test('identity, category, no options, and sample', () => {
    expect(tool.id).toBe('smart-quotes');
    expect(tool.name).toBe('Smart Quotes to Straight');
    expect(tool.category).toBe('Text');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.options).toEqual([]);
    expect(tool.sample.trim()).not.toBe('');
    expect(defaultOptions(tool)).toEqual({});
  });

  test('sample produces straightened output with default options', async () => {
    const result = await tool.transform(tool.sample, defaultOptions(tool));
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).not.toBe(tool.sample);
      expect(result.output).not.toMatch(/[‘’“”–—…‚„]/);
    }
  });
});
