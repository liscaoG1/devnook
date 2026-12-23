import { testRegex } from './regex-tester';
import type { ToolOptions, TransformResult } from './types';

interface WorkerRequest {
  id: number;
  input: string;
  options: ToolOptions;
}

interface WorkerResponse {
  id: number;
  result: TransformResult;
}

interface WorkerScope {
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;

scope.addEventListener('message', (event) => {
  const { id, input, options } = event.data;
  try {
    const result = testRegex(input, options);
    scope.postMessage({ id, result });
  } catch (error) {
    scope.postMessage({
      id,
      result: {
        status: 'error',
        error: {
          message:
            error instanceof Error
              ? error.message
              : 'Regular expression execution failed.',
        },
      },
    });
  }
});
