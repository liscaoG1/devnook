import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  DEFAULT_REGEX_TIMEOUT_MS,
  MAX_REGEX_TIMEOUT_MS,
  MIN_REGEX_TIMEOUT_MS,
  clampRegexTimeout,
  runRegexInWorker,
} from './regexTask';
import { testRegex } from './regex-tester';

describe('clampRegexTimeout', () => {
  test('falls back to default for non-finite values', () => {
    expect(clampRegexTimeout(undefined)).toBe(DEFAULT_REGEX_TIMEOUT_MS);
    expect(clampRegexTimeout('abc')).toBe(DEFAULT_REGEX_TIMEOUT_MS);
    expect(clampRegexTimeout(Number.NaN)).toBe(DEFAULT_REGEX_TIMEOUT_MS);
  });

  test('clamps and rounds to supported bounds', () => {
    expect(clampRegexTimeout(10)).toBe(MIN_REGEX_TIMEOUT_MS);
    expect(clampRegexTimeout(999_999)).toBe(MAX_REGEX_TIMEOUT_MS);
    expect(clampRegexTimeout(450.6)).toBe(451);
  });
});

describe('runRegexInWorker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('falls back cleanly when Worker is unavailable', async () => {
    vi.stubGlobal('Worker', undefined);
    const result = await runRegexInWorker(
      'a1 b2',
      { pattern: '\\d+', flags: 'g', replacement: '#' },
      testRegex,
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('a# b#');
  });

  test('terminates the worker and returns an error on timeout', async () => {
    const terminated = vi.fn();
    class FakeWorker {
      addEventListener(): void {
        // intentionally never responds to simulate catastrophic backtracking
      }
      postMessage(): void {
        // no-op
      }
      terminate(): void {
        terminated();
      }
    }
    vi.stubGlobal('Worker', FakeWorker);

    const result = await runRegexInWorker(
      'aaaaaaaaaaaaaaaaaaaa!',
      { pattern: '(a+)+$', flags: '', replacement: '', timeoutMs: 100 },
      testRegex,
    );

    expect(terminated).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/timed out/i);
  });
});
