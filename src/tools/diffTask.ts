import type { ToolOptions, TransformResult } from './types';

export const DIFF_WORKER_CHAR_THRESHOLD = 20_000;

interface WorkerResponse {
  id: number;
  result: TransformResult;
}

interface PendingJob {
  id: number;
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
      new URL('./diffTask.worker.ts', import.meta.url),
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
          message: 'Diff worker stopped unexpectedly. Try running again.',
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
 * Resets cached diff worker state between test files when Vitest runs with
 * `isolate: false`.
 */
export function resetDiffWorkerForTests(): void {
  terminateActiveWorker();
  pending = null;
  workerUnavailable = false;
}

/**
 * Executes `diffText` inside a dedicated module worker for large diffs or
 * JSON-mode diffs so the main thread remains responsive, cancelling any older
 * pending job when newer input arrives. Falls back to `syncFallback` when Web
 * Workers are unavailable or for small non-JSON inputs.
 */
export function runDiffInWorker(
  input: string,
  options: ToolOptions,
  secondary: string | undefined,
  syncFallback: (
    input: string,
    options: ToolOptions,
    secondary?: string,
  ) => TransformResult,
): Promise<TransformResult> {
  if (pending) {
    terminateActiveWorker();
    clearPending({
      status: 'error',
      error: { message: 'Cancelled by newer input.' },
    });
  }

  const totalChars = input.length + (secondary?.length ?? 0);
  if (
    typeof Worker === 'undefined' ||
    (totalChars <= DIFF_WORKER_CHAR_THRESHOLD && options.jsonMode !== true)
  ) {
    return Promise.resolve(syncFallback(input, options, secondary));
  }

  const worker = ensureWorker();
  if (!worker) {
    return Promise.resolve(syncFallback(input, options, secondary));
  }

  return new Promise<TransformResult>((resolve) => {
    const id = nextId;
    nextId += 1;
    pending = { id, resolve };

    try {
      worker.postMessage({ id, input, options, secondary });
    } catch {
      terminateActiveWorker();
      workerUnavailable = true;
      clearPending(syncFallback(input, options, secondary));
    }
  });
}
