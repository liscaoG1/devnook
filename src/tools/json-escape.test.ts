import { describe, expect, test } from 'vitest';
import { escapeJson } from './json-escape';

describe('escapeJson', () => {
  test('escape produces a JSON string literal', () => {
    expect(escapeJson('say "hi"\nbye', { direction: 'escape' })).toEqual({
      status: 'ok',
      output: '"say \\"hi\\"\\nbye"',
    });
  });

  test('unescape reverses a JSON string literal', () => {
    expect(escapeJson('"a\\tb"', { direction: 'unescape' })).toEqual({
      status: 'ok',
      output: 'a\tb',
    });
  });

  test('round-trip', () => {
    const escaped = escapeJson('héllo \\ test', { direction: 'escape' });
    expect(escaped.status).toBe('ok');
    if (escaped.status !== 'ok') return;
    expect(escapeJson(escaped.output, { direction: 'unescape' })).toEqual({
      status: 'ok',
      output: 'héllo \\ test',
    });
  });

  test('unescape rejects non-string JSON and trailing junk', () => {
    expect(escapeJson('42', { direction: 'unescape' }).status).toBe('error');
    expect(escapeJson('"a" extra', { direction: 'unescape' }).status).toBe('error');
    expect(escapeJson('"unterminated', { direction: 'unescape' }).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(escapeJson('', { direction: 'escape' })).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
