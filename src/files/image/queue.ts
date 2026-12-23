import { rasterizeImageJob, type RasterJob, type RasterResult } from './raster';

export interface ImageQueueJob {
  id: string;
  file: File;
  job: Omit<RasterJob, 'bytes' | 'mimeType'>;
}

export interface ImageQueueResult extends RasterResult {
  id: string;
}

export type ImageJobStatus = 'queued' | 'working' | 'done' | 'error';

interface QueueEntry {
  id: string;
  file: File;
  job: Omit<RasterJob, 'bytes' | 'mimeType'>;
  resolve(result: ImageQueueResult): void;
  reject(error: unknown): void;
}

interface WorkerSuccess {
  id: string;
  ok: true;
  result: RasterResult;
}

interface WorkerFailure {
  id: string;
  ok: false;
  error: { name: string; message: string };
}

type WorkerResponse = WorkerSuccess | WorkerFailure;

interface WorkerRequest {
  id: string;
  resolve(result: RasterResult): void;
  reject(error: unknown): void;
}

function abortError(): Error {
  const error = new Error('Cancelled.');
  error.name = 'AbortError';
  return error;
}

function mimeFromName(name: string): string {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'gif') return 'image/gif';
  return '';
}

export interface ImageJobQueue {
  enqueue(job: ImageQueueJob): Promise<ImageQueueResult>;
  cancelAll(): void;
  destroy(): void;
}

/**
 * Runs image jobs one at a time in a lazily created module worker, with a
 * main-thread fallback when workers or canvas support are unavailable. All
 * processing and cancellation stays local to the browser.
 */
export function createImageJobQueue(
  onStatus?: (id: string, status: ImageJobStatus) => void,
): ImageJobQueue {
  let pending: QueueEntry[] = [];
  let active: QueueEntry | null = null;
  let running = false;
  let destroyed = false;
  let generation = 0;
  let worker: Worker | null = null;
  let workerBroken = false;
  let workerRequest: WorkerRequest | null = null;

  function emit(id: string, status: ImageJobStatus): void {
    try {
      onStatus?.(id, status);
    } catch {
      // Status callbacks must never break processing.
    }
  }

  function handleMessage(event: MessageEvent<WorkerResponse>): void {
    const response = event.data;
    const request = workerRequest;
    if (!request || response.id !== request.id) return;
    workerRequest = null;

    if (response.ok) {
      request.resolve(response.result);
      return;
    }
    const error = new Error(
      response.error.message || 'The image could not be processed.',
    );
    error.name = response.error.name || 'Error';
    request.reject(error);
  }

  function handleWorkerFailure(): void {
    terminateWorker();
    workerBroken = true;
    const request = workerRequest;
    workerRequest = null;
    request?.reject(new Error('The image worker stopped unexpectedly.'));
  }

  function terminateWorker(): void {
    if (!worker) return;
    worker.terminate();
    worker = null;
  }

  function ensureWorker(): Worker | null {
    if (worker) return worker;
    if (workerBroken || typeof Worker === 'undefined') return null;

    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleWorkerFailure);
      return worker;
    } catch {
      workerBroken = true;
      worker = null;
      return null;
    }
  }

  async function runJob(entry: QueueEntry, runGeneration: number): Promise<RasterResult> {
    const buffer = await entry.file.arrayBuffer();
    if (runGeneration !== generation || destroyed) throw abortError();

    const bytes = new Uint8Array(buffer);
    const mimeType = entry.file.type || mimeFromName(entry.file.name);
    const job: RasterJob = { ...entry.job, bytes, mimeType };

    const workerInstance = ensureWorker();
    if (!workerInstance) return rasterizeImageJob(job);

    return new Promise<RasterResult>((resolve, reject) => {
      workerRequest = { id: entry.id, resolve, reject };
      try {
        const canTransfer =
          bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
        workerInstance.postMessage(
          { id: entry.id, job },
          canTransfer ? [bytes.buffer] : [],
        );
      } catch {
        workerRequest = null;
        terminateWorker();
        workerBroken = true;
        // The transfer may have detached the buffer; re-read before fallback.
        void entry.file.arrayBuffer().then(
          (fresh) => {
            void rasterizeImageJob({ ...entry.job, bytes: new Uint8Array(fresh), mimeType }).then(
              resolve,
              reject,
            );
          },
          () => reject(new Error('The image could not be read.')),
        );
      }
    });
  }

  function pump(): void {
    if (running || destroyed) return;
    const entry = pending.shift();
    if (!entry) return;

    running = true;
    active = entry;
    const runGeneration = generation;
    emit(entry.id, 'working');

    void (async () => {
      try {
        const result = await runJob(entry, runGeneration);
        if (runGeneration === generation && !destroyed) {
          emit(entry.id, 'done');
          entry.resolve({ ...result, id: entry.id });
        }
      } catch (error) {
        if (runGeneration === generation && !destroyed) {
          emit(entry.id, 'error');
          entry.reject(error);
        }
      } finally {
        if (runGeneration === generation) {
          active = null;
          running = false;
          pump();
        }
      }
    })();
  }

  function cancelAll(): void {
    generation += 1;
    const error = abortError();

    const current = active;
    active = null;
    current?.reject(error);

    for (const entry of pending) entry.reject(error);
    pending = [];
    running = false;

    if (workerRequest) {
      const request = workerRequest;
      workerRequest = null;
      request.reject(error);
    }
    terminateWorker();
  }

  return {
    enqueue(job: ImageQueueJob): Promise<ImageQueueResult> {
      if (destroyed) return Promise.reject(new Error('This tool has been closed.'));
      return new Promise<ImageQueueResult>((resolve, reject) => {
        pending.push({ ...job, resolve, reject });
        emit(job.id, 'queued');
        pump();
      });
    },

    cancelAll(): void {
      cancelAll();
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      cancelAll();
    },
  };
}
