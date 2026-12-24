import { afterEach, describe, expect, test, vi } from 'vitest';
import { resetDiffWorkerForTests } from './diffTask';
import tool, { regexSplitExtract } from './regex-split-extract';
import { resetRegexWorkerForTests } from './regexTask';

afterEach(() => {
  resetDiffWorkerForTests();
  resetRegexWorkerForTests();
  vi.unstubAllGlobals();
});

describe('regexSplitExtract', () => {
  test('split mode breaks text on the pattern', () => {
    expect(
      regexSplitExtract('a1b22c333d', { pattern: '\\d+', flags: 'g', mode: 'split' }),
    ).toEqual({ status: 'ok', output: 'a\nb\nc\nd' });
  });

  test('matches mode lists full matches per line', () => {
    const result = regexSplitExtract('a1b22c333d', {
      pattern: '\\d+',
      flags: 'g',
      mode: 'matches',
    });
    expect(result).toEqual({ status: 'ok', output: '1\n22\n333' });
  });

  test('groups mode tab-joins captures per match', () => {
    const result = regexSplitExtract('2026-01-15 and 2025-12-31', {
      pattern: '(\\d{4})-(\\d{2})-(\\d{2})',
      flags: 'g',
      mode: 'groups',
    });
    expect(result).toEqual({
      status: 'ok',
      output: '2026\t01\t15\n2025\t12\t31',
    });
  });

  test('no matches yields empty output with a warning', () => {
    const result = regexSplitExtract('abc', {
      pattern: '\\d+',
      flags: 'g',
      mode: 'matches',
    });
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.output).toBe('');
      expect(result.warnings?.join(' ')).toContain('No matches');
    }
  });

  test('invalid pattern and empty input error', () => {
    expect(
      regexSplitExtract('abc', { pattern: '(', flags: 'g', mode: 'matches' }).status,
    ).toBe('error');
    expect(
      regexSplitExtract('  ', { pattern: 'x', flags: 'g', mode: 'split' }).status,
    ).toBe('error');
    expect(
      regexSplitExtract('abc', { pattern: '', flags: 'g', mode: 'split' }).status,
    ).toBe('error');
  });

  test('advances safely on zero-length matches without infinite loops', () => {
    const result = regexSplitExtract('ab', {
      pattern: 'a*',
      flags: 'g',
      mode: 'matches',
    });
    expect(result).toEqual({ status: 'ok', output: 'a\n\n' });

    const lookahead = regexSplitExtract('a1b2', {
      pattern: '(?=(\\d))',
      flags: '',
      mode: 'groups',
    });
    expect(lookahead).toEqual({ status: 'ok', output: '1\n2' });
  });

  test('offloads tool.transform to regex worker and terminates on ReDoS timeout', async () => {
    const terminated = vi.fn();
    class FakeWorker {
      addEventListener(): void {
        // intentionally silent to trigger timeout
      }
      postMessage(): void {
        // no-op
      }
      terminate(): void {
        terminated();
      }
    }

    vi.stubGlobal('Worker', FakeWorker);

    const result = await tool.transform(`${'a'.repeat(30)}!`, {
      pattern: '(a+)+$',
      flags: 'g',
      mode: 'matches',
      timeoutMs: 100,
    });

    expect(terminated).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.error.message).toMatch(/timed out/i);
    }
  });
});
