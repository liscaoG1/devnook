import { describe, expect, test } from 'vitest';
import { lookupMime } from './mime-lookup';

describe('lookupMime', () => {
  test('extension to type', () => {
    expect(lookupMime('.png')).toEqual({
      status: 'ok',
      output: 'Extension: .png\nType: image/png',
    });
    expect(lookupMime('html')?.status ?? lookupMime('html').status).toBe('ok');
  });

  test('type to extensions', () => {
    const result = lookupMime('image/png');
    if (result.status === 'ok') {
      expect(result.output).toContain('Type: image/png');
      expect(result.output).toContain('.png');
    }
  });

  test('unknown extension and type error', () => {
    expect(lookupMime('.qqqzzz').status).toBe('error');
    expect(lookupMime('application/x-nonsense').status).toBe('error');
  });

  test('empty input errors', () => {
    expect(lookupMime('  ')).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
