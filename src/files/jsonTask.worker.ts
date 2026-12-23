import { parseHarText, type HarDocument } from './har';
import { parseSourceMapText, type SourceMapDocument } from './sourceMap';

interface WorkerRequest {
  id: number;
  kind: 'har' | 'source-map';
  bytes: Uint8Array;
}

interface WorkerSuccess {
  id: number;
  ok: true;
  document: HarDocument | SourceMapDocument;
}

interface WorkerFailure {
  id: number;
  ok: false;
  error: { message: string };
}

type WorkerResponse = WorkerSuccess | WorkerFailure;

interface WorkerScope {
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;

scope.addEventListener('message', (event) => {
  const { id, kind, bytes } = event.data;

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    scope.postMessage({
      id,
      ok: false,
      error: { message: 'The file is not valid UTF-8 text.' },
    });
    return;
  }

  if (kind === 'har') {
    const result = parseHarText(text);
    if (result.ok) {
      scope.postMessage({ id, ok: true, document: result.document });
    } else {
      scope.postMessage({ id, ok: false, error: result.error });
    }
    return;
  }

  if (kind === 'source-map') {
    const result = parseSourceMapText(text);
    if (result.ok) {
      scope.postMessage({ id, ok: true, document: result.document });
    } else {
      scope.postMessage({ id, ok: false, error: result.error });
    }
  }
});
