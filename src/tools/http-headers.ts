import type { ToolModule, ToolOptions, TransformResult } from './types';

export const HTTP_HEADERS: Array<[string, string, string]> = [
  ['Accept', 'Request', 'Media types the client can process.'],
  ['Accept-Language', 'Request', 'Preferred languages for the response.'],
  ['Allow', 'Response', 'Methods allowed on this resource.'],
  ['Authorization', 'Request', 'Credentials for authenticating the request.'],
  ['Cache-Control', 'Both', 'Caching directives for requests and responses.'],
  ['Connection', 'Both', 'Hop-by-hop connection options (mostly legacy).'],
  ['Content-Disposition', 'Response', 'How the payload should be displayed or downloaded.'],
  ['Content-Encoding', 'Response', 'Compression applied to the payload (gzip, br…).'],
  ['Content-Language', 'Response', 'Language of the payload.'],
  ['Content-Length', 'Both', 'Size of the payload in bytes.'],
  ['Content-Type', 'Both', 'MIME type of the payload.'],
  ['Cookie', 'Request', 'Stored cookies sent with the request.'],
  ['Date', 'Response', 'Date and time the response was generated.'],
  ['ETag', 'Response', 'Opaque version identifier for the resource.'],
  ['Expect', 'Request', 'Server behavior the client requires.'],
  ['Expires', 'Response', 'Date after which the response is stale.'],
  ['Host', 'Request', 'Domain name of the server being requested.'],
  ['If-Match', 'Request', 'Conditional request based on ETag.'],
  ['If-Modified-Since', 'Request', 'Return 304 if unchanged since this date.'],
  ['If-None-Match', 'Request', 'Return 304 if the ETag still matches.'],
  ['Last-Modified', 'Response', 'Date the resource last changed.'],
  ['Location', 'Response', 'URL to redirect to or the created resource.'],
  ['Origin', 'Request', 'Origin of the cross-origin request.'],
  ['Referer', 'Request', 'URL of the page that linked to this request.'],
  ['Retry-After', 'Response', 'How long to wait before retrying.'],
  ['Server', 'Response', 'Software that generated the response.'],
  ['Set-Cookie', 'Response', 'Sets cookies on the client.'],
  ['Strict-Transport-Security', 'Response', 'Forces HTTPS for future requests (HSTS).'],
  ['Transfer-Encoding', 'Response', 'Chunked framing for the payload.'],
  ['User-Agent', 'Request', 'Client software identification string.'],
  ['Via', 'Both', 'Proxies the message passed through.'],
  ['WWW-Authenticate', 'Response', 'Authentication scheme the server requires.'],
  ['X-Content-Type-Options', 'Response', 'nosniff: block MIME sniffing.'],
  ['X-Frame-Options', 'Response', 'Whether the page may be framed (clickjacking defense).'],
  ['X-Request-Id', 'Both', 'Correlation ID for tracing a request.'],
];

function row([name, kind, meaning]: [string, string, string]): string {
  return `${name} (${kind}) — ${meaning}`;
}

export function lookupHeader(input: string, _options: ToolOptions = {}): TransformResult {
  const query = input.trim().toLowerCase();
  if (query === '') {
    return { status: 'ok', output: HTTP_HEADERS.map(row).join('\n') };
  }
  const exact = HTTP_HEADERS.find(([name]) => name.toLowerCase() === query);
  if (exact) return { status: 'ok', output: row(exact) };
  const partial = HTTP_HEADERS.filter(([name]) => name.toLowerCase().includes(query));
  if (partial.length > 0) {
    return { status: 'ok', output: partial.map(row).join('\n') };
  }
  return {
    status: 'error',
    error: { message: `Unknown header "${input.trim()}"` },
  };
}

const tool: ToolModule = {
  id: 'http-headers',
  name: 'HTTP Headers Reference',
  category: 'Encode & inspect',
  description: 'Look up what common HTTP request and response headers mean.',
  keywords: ['http', 'headers', 'reference', 'content-type', 'cache'],
  sample: 'Content-Type',
  outputExtension: '.txt',
  options: [],
  transform: lookupHeader,
};

export default tool;
