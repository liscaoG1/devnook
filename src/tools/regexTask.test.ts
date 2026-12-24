import { afterEach, describe, expect, test, vi } from 'vitest';
import { resetDiffWorkerForTests } from './diffTask';
import { findReplace } from './find-replace';
import { regexSplitExtract } from './regex-split-extract';
import {
  DEFAULT_REGEX_TIMEOUT_MS,
  MAX_REGEX_TIMEOUT_MS,
  MIN_REGEX_TIMEOUT_MS,
  clampRegexTimeout,
  resetRegexWorkerForTests,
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
    resetDiffWorkerForTests();
    resetRegexWorkerForTests();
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

  test('passes task kind to worker, defaults to test, and skips worker for small literal find-replace', async () => {
    const posted: { id: number; kind?: string }[] = [];
    const handlers = new Map<string, (event: MessageEvent) => void>();

    class FakeWorker {
      addEventListener(type: string, listener: (event: MessageEvent) => void): void {
        handlers.set(type, listener);
      }
      postMessage(message: { id: number; kind?: string }): void {
        posted.push(message);
        handlers.get('message')?.({
          data: { id: message.id, result: { status: 'ok', output: `kind:${message.kind}` } },
        } as MessageEvent);
      }
      terminate(): void {
        // no-op
      }
    }

    vi.stubGlobal('Worker', FakeWorker);

    const smallLiteral = await runRegexInWorker(
      'hello world',
      { find: 'hello', replace: 'hi', regex: false },
      findReplace,
      'find-replace',
    );
    expect(smallLiteral).toEqual({
      status: 'ok',
      output: 'hi world',
      warnings: ['1 replacement(s) made'],
    });
    expect(posted).toHaveLength(0);

    const splitResult = await runRegexInWorker(
      'a1b2',
      { pattern: '\\d', flags: 'g', mode: 'matches' },
      regexSplitExtract,
      'split-extract',
    );
    expect(splitResult).toEqual({ status: 'ok', output: 'kind:split-extract' });

    const defaultResult = await runRegexInWorker(
      'a1',
      { pattern: '\\d', flags: 'g', replacement: '' },
      testRegex,
    );
    expect(defaultResult).toEqual({ status: 'ok', output: 'kind:test' });
    expect(posted.map((p) => p.kind)).toEqual(['split-extract', 'test']);
  });
});
