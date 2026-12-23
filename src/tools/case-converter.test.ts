import { describe, expect, test } from 'vitest';
import { convertCase, splitWords } from './case-converter';
import type { ToolOptions } from './types';

const opts = (target: string): ToolOptions => ({ target });
const output = (input: string, target: string): string => {
  const result = convertCase(input, opts(target));
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('splitWords', () => {
  test('splits separators and camel humps', () => {
    expect(splitWords('hello_world-fooBar baz')).toEqual([
      'hello',
      'world',
      'foo',
      'Bar',
      'baz',
    ]);
  });

  test('keeps acronym runs together before a capitalized word', () => {
    expect(splitWords('XMLHttpRequest')).toEqual(['XML', 'Http', 'Request']);
  });
});

describe('convertCase', () => {
  const input = 'hello_world-fooBar baz';

  test.each([
    ['camelCase', 'helloWorldFooBarBaz'],
    ['PascalCase', 'HelloWorldFooBarBaz'],
    ['snake_case', 'hello_world_foo_bar_baz'],
    ['kebab-case', 'hello-world-foo-bar-baz'],
    ['SCREAMING_SNAKE_CASE', 'HELLO_WORLD_FOO_BAR_BAZ'],
    ['Title Case', 'Hello World Foo Bar Baz'],
    ['sentence case', 'Hello world foo bar baz'],
  ])('%s converts correctly', (target, expected) => {
    expect(output(input, target)).toBe(expected);
  });

  test('slug strips diacritics and kebab-joins', () => {
    expect(output('Café déjà vu!', 'slug')).toBe('cafe-deja-vu');
    expect(output('hello_world-fooBar baz', 'slug')).toBe(
      'hello-world-foo-bar-baz',
    );
  });

  test('handles acronym input in snake_case', () => {
    expect(output('HTTPResponseCode', 'snake_case')).toBe(
      'http_response_code',
    );
  });

  test('errors on empty input', () => {
    expect(convertCase('   ', opts('camelCase')).status).toBe('error');
  });
});
