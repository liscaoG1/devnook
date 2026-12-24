import { afterEach, describe, expect, test, vi } from 'vitest';
import { resetDiffWorkerForTests } from './diffTask';
import tool, { findReplace } from './find-replace';
import { resetRegexWorkerForTests } from './regexTask';

afterEach(() => {
  resetDiffWorkerForTests();
  resetRegexWorkerForTests();
  vi.unstubAllGlobals();
});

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

  test('single-pass regex replacement preserves $&, $$, $1, $`, $\', and named group templates', () => {
    const cases: [string, string, string][] = [
      ['abc', '(b)', '$1-$&-$$-$`-$\\\''],
      ['abc', '(b)', '$12-$0-$9-$01-$00'],
      ['abc', '(?<x>b)', '$<x>-$<y>-$<unclosed'],
      ['abc', '(b)', '$<x>-$<y>'],
      ['ac', '(b)?(c)', '[$1][$2]'],
      ['aba', 'a', '$$&'],
    ];

    for (const [input, pattern, replace] of cases) {
      const regex = new RegExp(pattern, 'g');
      const expected = input.replace(regex, replace);
      const expectedCount = [...input.matchAll(new RegExp(pattern, 'g'))].length;
      const result = findReplace(input, {
        find: pattern,
        replace,
        regex: true,
        caseSensitive: true,
      });
      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.output).toBe(expected);
        expect(result.warnings?.[0]).toBe(`${expectedCount} replacement(s) made`);
      }
    }

    // Literal mode keeps $ sequences verbatim.
    const literal = findReplace('hello world', {
      find: 'hello',
      replace: '$1-$$-$&',
      regex: false,
      caseSensitive: true,
    });
    expect(literal).toEqual({
      status: 'ok',
      output: '$1-$$-$& world',
      warnings: ['1 replacement(s) made'],
    });
  });

  test('offloads regex mode and large inputs to worker with ReDoS timeout protection', async () => {
    const terminated = vi.fn();
    let spawnCount = 0;

    class FakeWorker {
      constructor() {
        spawnCount += 1;
      }
      addEventListener(): void {
        // never responds to simulate catastrophic backtracking
      }
      postMessage(): void {
        // no-op
      }
      terminate(): void {
        terminated();
      }
    }

    vi.stubGlobal('Worker', FakeWorker);

    // Small plain literal replace does not spawn Worker.
    const plain = await tool.transform('hello world', {
      find: 'hello',
      replace: 'hi',
      regex: false,
      caseSensitive: true,
    });
    expect(plain.status).toBe('ok');
    expect(spawnCount).toBe(0);

    // Regex mode spawns Worker and times out on ReDoS without hanging.
    const timedOut = await tool.transform(`${'a'.repeat(30)}!`, {
      find: '(a+)+$',
      replace: 'x',
      regex: true,
      timeoutMs: 100,
    });
    expect(spawnCount).toBe(1);
    expect(terminated).toHaveBeenCalledTimes(1);
    expect(timedOut.status).toBe('error');
    if (timedOut.status === 'error') {
      expect(timedOut.error.message).toMatch(/timed out/i);
    }
  });
});
