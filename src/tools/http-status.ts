import type { ToolModule, ToolOptions, TransformResult } from './types';

export const HTTP_STATUSES: Array<[number, string, string]> = [
  [100, 'Continue', 'The server has received the request headers; the client should proceed.'],
  [101, 'Switching Protocols', 'The server is switching protocols as requested.'],
  [200, 'OK', 'The request succeeded.'],
  [201, 'Created', 'The request succeeded and a new resource was created.'],
  [202, 'Accepted', 'The request is accepted for processing, not yet completed.'],
  [204, 'No Content', 'The request succeeded with no content to return.'],
  [301, 'Moved Permanently', 'The resource has permanently moved to a new URL.'],
  [302, 'Found', 'The resource is temporarily at a different URL.'],
  [304, 'Not Modified', 'The cached copy is still valid.'],
  [307, 'Temporary Redirect', 'Retry with the same method at the new URL.'],
  [308, 'Permanent Redirect', 'Retry with the same method at the new URL, permanently.'],
  [400, 'Bad Request', 'The request is malformed or invalid.'],
  [401, 'Unauthorized', 'Authentication is required or has failed.'],
  [402, 'Payment Required', 'Reserved for future use (often billing-related).'],
  [403, 'Forbidden', 'The server understood but refuses to authorize.'],
  [404, 'Not Found', 'The server cannot find the requested resource.'],
  [405, 'Method Not Allowed', 'The method is not supported for this resource.'],
  [408, 'Request Timeout', 'The server timed out waiting for the request.'],
  [409, 'Conflict', 'The request conflicts with the current state.'],
  [410, 'Gone', 'The resource is permanently gone.'],
  [418, "I'm a teapot", 'The server refuses to brew coffee (teapot joke).'],
  [422, 'Unprocessable Content', 'The request is well-formed but semantically invalid.'],
  [429, 'Too Many Requests', 'Rate limit exceeded; slow down.'],
  [500, 'Internal Server Error', 'An unexpected server error occurred.'],
  [501, 'Not Implemented', 'The server does not support the functionality.'],
  [502, 'Bad Gateway', 'An upstream server returned an invalid response.'],
  [503, 'Service Unavailable', 'The server is temporarily unavailable (maintenance/overload).'],
  [504, 'Gateway Timeout', 'An upstream server did not respond in time.'],
];

function row([code, name, meaning]: [number, string, string]): string {
  return `${code} ${name} — ${meaning}`;
}

export function lookupHttpStatus(input: string, _options: ToolOptions = {}): TransformResult {
  const query = input.trim().toLowerCase();
  if (query === '') {
    return { status: 'ok', output: HTTP_STATUSES.map(row).join('\n') };
  }
  if (/^\d+$/.test(query)) {
    const found = HTTP_STATUSES.find(([code]) => code === Number(query));
    if (!found) {
      return { status: 'error', error: { message: `Unknown HTTP status code ${query}` } };
    }
    return { status: 'ok', output: row(found) };
  }
  const matches = HTTP_STATUSES.filter(
    ([, name]) => name.toLowerCase().includes(query),
  );
  if (matches.length === 0) {
    return { status: 'error', error: { message: `No HTTP status matches "${input.trim()}"` } };
  }
  return { status: 'ok', output: matches.map(row).join('\n') };
}

const tool: ToolModule = {
  id: 'http-status',
  name: 'HTTP Status Codes',
  category: 'Encode & inspect',
  description: 'Look up HTTP status codes by number or name.',
  keywords: ['http', 'status', 'codes', '404', 'reference'],
  sample: '404',
  outputExtension: '.txt',
  options: [],
  transform: lookupHttpStatus,
};

export default tool;
