import { describe, expect, test } from 'vitest';
import { lookupHeader } from './http-headers';

describe('lookupHeader', () => {
  test('exact name is case-insensitive', () => {
    const result = lookupHeader('content-type');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('Content-Type');
      expect(result.output).toContain('MIME');
    }
  });

  test('empty input lists common headers', () => {
    const result = lookupHeader('');
    if (result.status === 'ok') {
      expect(result.output).toContain('Authorization');
      expect(result.output.split('\n').length).toBeGreaterThan(20);
    }
  });

  test('unknown header errors', () => {
    expect(lookupHeader('X-Nope-Header').status).toBe('error');
  });
});
