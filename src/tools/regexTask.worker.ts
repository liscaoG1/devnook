import { findReplace } from './find-replace';
import { regexSplitExtract } from './regex-split-extract';
import { testRegex } from './regex-tester';
import type { RegexTaskKind } from './regexTask';
import type { ToolOptions, TransformResult } from './types';

interface WorkerRequest {
  id: number;
  kind?: RegexTaskKind;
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
  const { id, kind = 'test', input, options } = event.data;
  try {
    let result: TransformResult;
    if (kind === 'split-extract') {
      result = regexSplitExtract(input, options);
    } else if (kind === 'find-replace') {
      result = findReplace(input, options);
    } else {
      result = testRegex(input, options);
    }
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
