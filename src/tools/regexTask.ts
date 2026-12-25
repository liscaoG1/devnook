import type { ToolOptions, TransformResult } from './types';

export type RegexTaskKind = 'test' | 'split-extract' | 'find-replace';

export const DEFAULT_REGEX_TIMEOUT_MS = 1500;
export const MIN_REGEX_TIMEOUT_MS = 100;
export const MAX_REGEX_TIMEOUT_MS = 10_000;
const LITERAL_WORKER_CHAR_THRESHOLD = 20_000;

export function clampRegexTimeout(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_REGEX_TIMEOUT_MS;
  return Math.min(
    MAX_REGEX_TIMEOUT_MS,
    Math.max(MIN_REGEX_TIMEOUT_MS, Math.round(parsed)),
  );
}

interface WorkerResponse {
  id: number;
  result: TransformResult;
}

interface PendingJob {
  id: number;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: TransformResult) => void;
}

let activeWorker: Worker | null = null;
let workerUnavailable = false;
let pending: PendingJob | null = null;
let nextId = 1;

function clearPending(result?: TransformResult): void {
  if (!pending) return;
  const current = pending;
  pending = null;
  clearTimeout(current.timer);
  if (result) current.resolve(result);
}

function terminateActiveWorker(): void {
  if (!activeWorker) return;
  activeWorker.terminate();
  activeWorker = null;
}

function ensureWorker(): Worker | null {
  if (activeWorker) return activeWorker;
  if (workerUnavailable || typeof Worker === 'undefined') return null;

  try {
    const worker = new Worker(
      new URL('./regexTask.worker.ts', import.meta.url),
      { type: 'module' },
    );
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const data = event.data;
      if (!pending || data.id !== pending.id) return;
      clearPending(data.result);
    });
    worker.addEventListener('error', () => {
      terminateActiveWorker();
      workerUnavailable = true;
      clearPending({
        status: 'error',
        error: {
          message: 'Regex worker stopped unexpectedly. Try running again.',
        },
      });
    });
    activeWorker = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    activeWorker = null;
    return null;
  }
}

/**
 * Resets cached regex worker state between test files when Vitest runs with
 * `isolate: false`.
 */
export function resetRegexWorkerForTests(): void {
  terminateActiveWorker();
  if (pending) {
    clearTimeout(pending.timer);
    pending = null;
  }
  workerUnavailable = false;
}

/**
 * Executes a regex operation inside a dedicated module worker so catastrophic
 * backtracking (ReDoS) can be terminated cleanly when `timeoutMs` expires.
 * Falls back to `syncFallback` when Web Workers are unavailable (e.g. Node)
 * or for small literal find-and-replace inputs.
 */
export function runRegexInWorker(
  input: string,
  options: ToolOptions,
  syncFallback: (input: string, options: ToolOptions) => TransformResult,
  kind: RegexTaskKind = 'test',
): Promise<TransformResult> {
  const timeoutMs = clampRegexTimeout(options.timeoutMs);

  // If a prior run is still executing (possibly stuck backtracking), terminate
  // the worker right away so the new request doesn't queue behind it.
  if (pending) {
    terminateActiveWorker();
    clearPending({
      status: 'error',
      error: { message: 'Cancelled by newer input.' },
    });
  }

  if (
    typeof Worker === 'undefined' ||
    (kind === 'find-replace' &&
      !options.regex &&
      input.length <= LITERAL_WORKER_CHAR_THRESHOLD)
  ) {
    return Promise.resolve(syncFallback(input, options));
  }

  const worker = ensureWorker();
  if (!worker) {
    return Promise.resolve(syncFallback(input, options));
  }

  return new Promise<TransformResult>((resolve) => {
    const id = nextId;
    nextId += 1;

    const timer = setTimeout(() => {
      if (!pending || pending.id !== id) return;
      terminateActiveWorker();
      clearPending({
        status: 'error',
        error: {
          message:
            `Regex execution timed out after ${timeoutMs} ms ` +
            '(possible catastrophic backtracking). Simplify the pattern or increase the timeout.',
        },
      });
    }, timeoutMs);

    pending = { id, timer, resolve };

    try {
      worker.postMessage({ id, kind, input, options });
    } catch {
      terminateActiveWorker();
      workerUnavailable = true;
      clearPending(syncFallback(input, options));
    }
  });
}
