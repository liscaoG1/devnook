import { rasterizeImageJob, type RasterJob, type RasterResult } from './raster';

interface WorkerRequest {
  id: string;
  job: RasterJob;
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

interface WorkerScope {
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

const scope = self as unknown as WorkerScope;

scope.addEventListener('message', (event) => {
  const { id, job } = event.data;

  void (async () => {
    try {
      const result = await rasterizeImageJob(job);
      const buffer = result.bytes.buffer;
      const transferable = buffer instanceof ArrayBuffer ? [buffer] : [];
      scope.postMessage({ id, ok: true, result }, transferable);
    } catch (error) {
      scope.postMessage({
        id,
        ok: false,
        error: {
          name: error instanceof Error ? error.name : 'Error',
          message:
            error instanceof Error ? error.message : 'The image could not be processed.',
        },
      });
    }
  })();
});
