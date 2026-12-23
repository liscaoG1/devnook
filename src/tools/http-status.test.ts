import { describe, expect, test } from 'vitest';
import { lookupHttpStatus } from './http-status';

describe('lookupHttpStatus', () => {
  test('looks up by code', () => {
    expect(lookupHttpStatus('404')).toEqual({
      status: 'ok',
      output: '404 Not Found — The server cannot find the requested resource.',
    });
  });

  test('looks up by name fragment', () => {
    const result = lookupHttpStatus('teapot');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') expect(result.output).toContain('418');
  });

  test('empty input returns the full table', () => {
    const result = lookupHttpStatus('');
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toContain('200 OK');
      expect(result.output.split('\n').length).toBeGreaterThan(20);
    }
  });

  test('unknown code errors', () => {
    expect(lookupHttpStatus('999').status).toBe('error');
    expect(lookupHttpStatus('zzzz').status).toBe('error');
  });
});
