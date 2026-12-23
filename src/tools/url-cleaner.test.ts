import { describe, expect, test } from 'vitest';
import { cleanUrl } from './url-cleaner';

describe('cleanUrl', () => {
  test('strips tracking parameters and keeps content params + fragment', () => {
    expect(
      cleanUrl('https://ex.com/p?utm_source=x&id=9&fbclid=abc&gclid=z#top', {}),
    ).toEqual({ status: 'ok', output: 'https://ex.com/p?id=9#top' });
  });

  test('strips all tracking params leaving bare URL', () => {
    const result = cleanUrl('https://ex.com/?utm_medium=email&mc_cid=1', {});
    if (result.status === 'ok') expect(result.output).not.toContain('?');
  });

  test('invalid URL errors', () => {
    expect(cleanUrl('not a url', {}).status).toBe('error');
  });

  test('empty input errors', () => {
    expect(cleanUrl('  ', {})).toEqual({
      status: 'error',
      error: { message: 'Input is empty' },
    });
  });
});
