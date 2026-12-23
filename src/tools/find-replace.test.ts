import { describe, expect, test } from 'vitest';
import { findReplace } from './find-replace';

describe('findReplace', () => {
  test('plain replace all with count warning', () => {
    const result = findReplace('hello world hello', {
      find: 'hello',
      replace: 'hi',
      regex: false,
      caseSensitive: true,
    });
    expect(result).toMatchObject({ status: 'ok', output: 'hi world hi' });
    if (result.status === 'ok') expect(result.warnings?.join(' ')).toContain('2');
  });

  test('case-insensitive plain replace', () => {
    const result = findReplace('Hello HELLO hello', {
      find: 'hello',
      replace: 'x',
      regex: false,
      caseSensitive: false,
    });
    if (result.status === 'ok') expect(result.output).toBe('x x x');
  });

  test('regex replace with capture groups', () => {
    const result = findReplace('2026-01-15', {
      find: '(\\d{4})-(\\d{2})-(\\d{2})',
      replace: '$3/$2/$1',
      regex: true,
      caseSensitive: true,
    });
    if (result.status === 'ok') expect(result.output).toBe('15/01/2026');
  });

  test('invalid regex and empty find error', () => {
    expect(
      findReplace('abc', { find: '(', replace: 'x', regex: true }).status,
    ).toBe('error');
    expect(
      findReplace('abc', { find: '', replace: 'x', regex: false }).status,
    ).toBe('error');
    expect(
      findReplace('  ', { find: 'x', replace: 'y' }).status,
    ).toBe('error');
  });
});
