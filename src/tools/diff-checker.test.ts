import { afterEach, describe, expect, test, vi } from 'vitest';
import tool, {
  DiffLimitError,
  MAX_DIFF_EDITS,
  MAX_DIFF_LINES,
  diffLines,
  diffText,
} from './diff-checker';
import { resetDiffWorkerForTests, runDiffInWorker } from './diffTask';
import { resetRegexWorkerForTests } from './regexTask';
import type { ToolOptions } from './types';

afterEach(() => {
  resetDiffWorkerForTests();
  resetRegexWorkerForTests();
  vi.unstubAllGlobals();
});

const opts = (overrides: Partial<ToolOptions> = {}): ToolOptions => ({
  jsonMode: false,
  ...overrides,
});

describe('diffLines', () => {
  test('marks common, removed, and added lines in order', () => {
    expect(diffLines(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'remove', text: 'b' },
      { type: 'add', text: 'x' },
      { type: 'common', text: 'c' },
    ]);
  });

  test('marks identical texts as entirely common', () => {
    expect(diffLines(['a', 'b'], ['a', 'b'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'common', text: 'b' },
    ]);
  });
});

describe('diffText', () => {
  test('prefixes output lines by diff type', () => {
    const result = diffText('a\nb\nc', opts(), 'a\nx\nc');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output.split('\n')).toContain('-b');
    expect(result.output.split('\n')).toContain('+x');
  });

  test('JSON mode sorts keys and reports changed values', () => {
    const result = diffText(
      '{"b":1,"a":2}',
      opts({ jsonMode: true }),
      '{"a":2,"b":3}',
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const lines = result.output.split('\n');
    expect(lines.some((line) => line.startsWith('-') && line.includes('"b": 1'))).toBe(
      true,
    );
    expect(lines.some((line) => line.startsWith('+') && line.includes('"b": 3'))).toBe(
      true,
    );
    expect(lines.filter((line) => line.startsWith('-'))).toHaveLength(1);
  });

  test('errors when JSON mode receives invalid JSON and names the side', () => {
    const result = diffText('{oops', opts({ jsonMode: true }), '{}');
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/left/i);
  });

  test('rejects inputs above the line cap', () => {
    const tooMany = Array.from(
      { length: MAX_DIFF_LINES + 1 },
      (_, index) => `line ${index}`,
    ).join('\n');
    const result = diffText(tooMany, opts(), 'x');
    expect(result.status).toBe('error');
    if (result.status !== 'error') return;
    expect(result.error.message).toMatch(/line limit/i);
    expect(result.error.message).toContain(String(MAX_DIFF_LINES));
  });

  test('diffs 10,000-line inputs with localized edits quickly using Myers diff', () => {
    const base = Array.from({ length: 10_000 }, (_, i) => `row-${i}`);
    const changed = [...base];
    changed[1234] = 'row-1234-updated';
    changed.splice(7500, 0, 'inserted-line');
    const start = performance.now();
    const result = diffText(base.join('\n'), opts(), changed.join('\n'));
    const elapsed = performance.now() - start;
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(elapsed).toBeLessThan(1000);
    const out = result.output.split('\n');
    expect(out).toContain('-row-1234');
    expect(out).toContain('+row-1234-updated');
    expect(out).toContain('+inserted-line');
  });

  test('guards against pathological edit distances cleanly', () => {
    const a = Array.from({ length: 500 }, (_, i) => `left-${i}`);
    const b = Array.from({ length: 500 }, (_, i) => `right-${i}`);
    expect(() => diffLines(a, b, 20)).toThrow(/differ by more than/i);
    expect(MAX_DIFF_EDITS).toBeGreaterThanOrEqual(4000);
  });

  test('handles empty, insert-only, delete-only, and reorder edits', () => {
    expect(diffLines([], ['a', 'b'])).toEqual([
      { type: 'add', text: 'a' },
      { type: 'add', text: 'b' },
    ]);
    expect(diffLines(['a', 'b'], [])).toEqual([
      { type: 'remove', text: 'a' },
      { type: 'remove', text: 'b' },
    ]);
    expect(diffLines(['a', 'b', 'c', 'd'], ['a', 'x', 'y', 'd'])).toEqual([
      { type: 'common', text: 'a' },
      { type: 'remove', text: 'b' },
      { type: 'remove', text: 'c' },
      { type: 'add', text: 'x' },
      { type: 'add', text: 'y' },
      { type: 'common', text: 'd' },
    ]);
  });

  test('diffs 50,000-line dispersed inputs quickly via patience anchors', () => {
    const base = Array.from({ length: 50_000 }, (_, i) => `line-${i}`);
    const changed = [...base];
    for (let i = 0; i < 50_000; i += 25) {
      changed[i] = `line-${i}-modified`;
    }

    const start = performance.now();
    const result = diffLines(base, changed);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(1000);
    expect(result.filter((line) => line.type === 'remove')).toHaveLength(2000);
    expect(result.filter((line) => line.type === 'add')).toHaveLength(2000);
  });

  test('enforces cumulative maxEdits budget across patience anchor-split hunks', () => {
    // Build 5 anchor-separated hunks, each with 6 edits (3 removes + 3 adds),
    // so every hunk is small (< 20) while cumulative edits = 30 > maxEdits (20).
    const a: string[] = [];
    const b: string[] = [];
    for (let h = 0; h < 5; h += 1) {
      a.push(`anchor-start-${h}`, `la-${h}-1`, `la-${h}-2`, `la-${h}-3`);
      b.push(`anchor-start-${h}`, `lb-${h}-1`, `lb-${h}-2`, `lb-${h}-3`);
    }
    a.push('anchor-end');
    b.push('anchor-end');

    expect(() => diffLines(a, b, 20)).toThrow(DiffLimitError);
    expect(() => diffLines(a, b, 30)).not.toThrow();
  });

  test('runs small non-JSON diffs synchronously and offloads large/JSON diffs to Worker with cancellation', async () => {
    const created: {
      messages: unknown[];
      terminated: boolean;
      emitMessage: (data: unknown) => void;
    }[] = [];

    class FakeWorker {
      private onMessage: ((event: MessageEvent) => void) | null = null;
      private record = {
        messages: [] as unknown[],
        terminated: false,
        emitMessage: (data: unknown) => {
          this.onMessage?.({ data } as MessageEvent);
        },
      };

      constructor() {
        created.push(this.record);
      }

      addEventListener(type: string, listener: (event: MessageEvent) => void): void {
        if (type === 'message') this.onMessage = listener;
      }

      postMessage(message: unknown): void {
        this.record.messages.push(message);
      }

      terminate(): void {
        this.record.terminated = true;
      }
    }

    vi.stubGlobal('Worker', FakeWorker);

    // Small non-JSON input runs sync without creating a Worker.
    const small = await tool.transform('a\nb', opts(), 'a\nc');
    expect(small.status).toBe('ok');
    expect(created).toHaveLength(0);

    // Large input (>20,000 chars) uses Worker, and a newer input cancels the pending job.
    const largeA = 'a'.repeat(15_000);
    const largeB = 'b'.repeat(15_000);
    const firstPromise = tool.transform(largeA, opts(), largeB);
    expect(created).toHaveLength(1);
    const firstJob = created[0].messages[0] as { id: number };

    const secondPromise = runDiffInWorker('{"b":1}', opts({ jsonMode: true }), '{"b":2}', diffText);
    expect(created[0].terminated).toBe(true);
    expect(created).toHaveLength(2);
    const secondJob = created[1].messages[0] as { id: number };
    created[1].emitMessage({
      id: secondJob.id,
      result: { status: 'ok', output: 'from-worker' },
    });

    const firstResult = await firstPromise;
    expect(firstResult.status).toBe('error');
    if (firstResult.status === 'error') {
      expect(firstResult.error.message).toMatch(/cancelled/i);
    }
    expect(firstJob.id).not.toBe(secondJob.id);
    expect(await secondPromise).toEqual({ status: 'ok', output: 'from-worker' });

    // Falls back to sync when Worker is unavailable.
    resetDiffWorkerForTests();
    vi.stubGlobal('Worker', undefined);
    const fallback = await tool.transform(largeA, opts(), largeB);
    expect(fallback.status).toBe('ok');
  });
});
