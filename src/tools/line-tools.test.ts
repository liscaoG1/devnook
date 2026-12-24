import { describe, expect, test } from 'vitest';
import { transformLines } from './line-tools';

describe('transformLines', () => {
  const input = 'banana\nApple\nbanana\n\ncherry';

  test('dedupe keeps first occurrence', () => {
    expect(transformLines(input, { mode: 'dedupe' })).toEqual({
      status: 'ok',
      output: 'banana\nApple\n\ncherry',
    });
  });

  test('sort ascending and descending, case-insensitive option', () => {
    const asc = transformLines(input, { mode: 'sort', caseInsensitive: true });
    if (asc.status === 'ok') {
      const lines = asc.output.split('\n');
      expect(lines[0]).toBe('');
      expect(lines[1].toLowerCase()).toBe('apple');
    }
    const desc = transformLines('a\nc\nb', { mode: 'sort', descending: true });
    expect(desc).toEqual({ status: 'ok', output: 'c\nb\na' });
  });

  test('reverse order', () => {
    expect(transformLines('a\nb\nc', { mode: 'reverse' })).toEqual({
      status: 'ok',
      output: 'c\nb\na',
    });
  });

  test('remove-empty drops blank and whitespace-only lines', () => {
    expect(transformLines('a\n\n  \nb\n', { mode: 'remove-empty' })).toEqual({
      status: 'ok',
      output: 'a\nb',
    });
  });

  test('trim trims cell edges', () => {
    expect(transformLines('  a  \n b ', { mode: 'trim' })).toEqual({
      status: 'ok',
      output: 'a\nb',
    });
  });

  test('number adds and unnumber removes prefixes', () => {
    const numbered = transformLines('x\ny', { mode: 'number' });
    expect(numbered).toEqual({ status: 'ok', output: '1. x\n2. y' });
    if (numbered.status === 'ok') {
      expect(transformLines(numbered.output, { mode: 'unnumber' })).toEqual({
        status: 'ok',
        output: 'x\ny',
      });
    }
  });

  test('shuffle preserves the same lines', () => {
    const result = transformLines('a\nb\nc\nd', { mode: 'shuffle' });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output.split('\n').sort()).toEqual(['a', 'b', 'c', 'd']);
    }
  });

  test('normalizes CRLF and CR line endings before dedupe and sort', () => {
    expect(transformLines('alpha\r\nbeta\r\nalpha', { mode: 'dedupe' })).toEqual({
      status: 'ok',
      output: 'alpha\nbeta',
    });
    expect(transformLines('alpha\rbeta\ralpha', { mode: 'sort' })).toEqual({
      status: 'ok',
      output: 'alpha\nalpha\nbeta',
    });
  });

  test('empty input errors', () => {
    expect(transformLines('  ', { mode: 'sort' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
