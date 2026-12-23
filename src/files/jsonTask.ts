import { parseHarText, type HarDocument } from './har';
import { parseSourceMapText, type SourceMapDocument } from './sourceMap';

export interface JsonTaskRunner {
  parseHar(bytes: Uint8Array): Promise<HarDocument>;
  parseSourceMap(bytes: Uint8Array): Promise<SourceMapDocument>;
  destroy(): void;
}

type JsonTaskKind = 'har' | 'source-map';
type JsonTaskDocument = HarDocument | SourceMapDocument;

interface PendingRequest {
  resolve(document: JsonTaskDocument): void;
  reject(error: unknown): void;
}

interface WorkerSuccess {
  id: number;
  ok: true;
  document: JsonTaskDocument;
}

interface WorkerFailure {
  id: number;
  ok: false;
  error: { message: string };
}

type WorkerResponse = WorkerSuccess | WorkerFailure;

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('The file is not valid UTF-8 text.');
  }
}

function parseHarOnMainThreadText(text: string): HarDocument {
  const result = parseHarText(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.document;
}

function parseSourceMapOnMainThreadText(text: string): SourceMapDocument {
  const result = parseSourceMapText(text);
  if (!result.ok) throw new Error(result.error.message);
  return result.document;
}

async function yieldTick(): Promise<void> {
  // Yield once so a loading state can paint before a large parse begins.
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

async function parseHarOnMainThread(bytes: Uint8Array): Promise<HarDocument> {
  await yieldTick();
  return parseHarOnMainThreadText(decodeUtf8(bytes));
}

async function parseSourceMapOnMainThread(
  bytes: Uint8Array,
): Promise<SourceMapDocument> {
  await yieldTick();
  return parseSourceMapOnMainThreadText(decodeUtf8(bytes));
}

/**
 * Runs JSON file parsing in a lazily created module worker so large captures
 * never block the interface. If workers are unavailable the same pure parsers
 * run on the main thread after a yielding tick. No file content leaves the
 * browser.
 */
export function createJsonTaskRunner(): JsonTaskRunner {
  let worker: Worker | null = null;
  let workerBroken = false;
  let destroyed = false;
  let nextId = 1;
  const pending = new Map<number, PendingRequest>();

  function failAll(message: string): void {
    for (const request of pending.values()) request.reject(new Error(message));
    pending.clear();
  }

  function terminateWorker(): void {
    if (!worker) return;
    worker.terminate();
    worker = null;
  }

  function handleMessage(event: MessageEvent<WorkerResponse>): void {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);

    if (response.ok) request.resolve(response.document);
    else request.reject(new Error(response.error.message));
  }

  function handleWorkerFailure(): void {
    terminateWorker();
    workerBroken = true;
    failAll('The JSON worker stopped unexpectedly. Try loading the file again.');
  }

  function ensureWorker(): Worker | null {
    if (worker) return worker;
    if (workerBroken || typeof Worker === 'undefined') return null;

    try {
      worker = new Worker(new URL('./jsonTask.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleWorkerFailure);
      return worker;
    } catch {
      workerBroken = true;
      worker = null;
      return null;
    }
  }

  function runTask<T extends JsonTaskDocument>(
    kind: JsonTaskKind,
    bytes: Uint8Array,
    fallback: (bytes: Uint8Array) => Promise<T>,
  ): Promise<T> {
    if (destroyed) {
      return Promise.reject(new Error('This tool has been closed.'));
    }

    const workerInstance = ensureWorker();
    if (!workerInstance) return fallback(bytes);

    return new Promise<T>((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, {
        resolve: (document) => resolve(document as T),
        reject,
      });

      try {
        const canTransfer =
          bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
        workerInstance.postMessage(
          { id, kind, bytes },
          canTransfer ? [bytes.buffer] : [],
        );
      } catch {
        pending.delete(id);
        terminateWorker();
        workerBroken = true;
        // A successful transfer detaches the buffer; only retry when the bytes
        // are still readable.
        if (bytes.byteLength > 0) {
          void fallback(bytes).then(resolve, reject);
        } else {
          reject(new Error('The file could not be passed to the JSON worker.'));
        }
      }
    });
  }

  return {
    parseHar(bytes: Uint8Array): Promise<HarDocument> {
      return runTask('har', bytes, parseHarOnMainThread);
    },

    parseSourceMap(bytes: Uint8Array): Promise<SourceMapDocument> {
      return runTask('source-map', bytes, parseSourceMapOnMainThread);
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      terminateWorker();
      failAll('This tool has been closed.');
    },
  };
}
