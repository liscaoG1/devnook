import { checkHarEntries } from './guards';

export interface HarHeader {
  name: string;
  value: string;
}

export interface HarQueryParam {
  name: string;
  value: string;
}

export interface HarTiming {
  label: string;
  ms: number;
}

export interface HarEntrySummary {
  index: number;
  startedDateTime: string;
  startTimeMs: number | null;
  method: string;
  url: string;
  domain: string;
  status: number;
  statusText: string;
  mimeType: string;
  type: string;
  requestHeaders: HarHeader[];
  responseHeaders: HarHeader[];
  queryParams: HarQueryParam[];
  requestBodySize: number;
  responseBodySize: number;
  contentSize: number;
  timeMs: number;
  timings: HarTiming[];
  cache: string;
  redirectUrl: string;
}

export interface HarSummary {
  requestCount: number;
  methods: Record<string, number>;
  statusClasses: Record<string, number>;
  failedCount: number;
  domains: string[];
  domainCount: number;
  transferredBytes: number;
  decodedBytes: number;
  totalTimeMs: number;
  wallTimeMs: number;
}

export interface HarDocument {
  version: string;
  creator?: string;
  entries: HarEntrySummary[];
  summary: HarSummary;
}

export type ParseHarResult =
  | { ok: true; document: HarDocument }
  | { ok: false; error: { message: string } };

export interface HarFilter {
  query?: string;
  method?: string;
  statusClass?: 'all' | '1xx' | '2xx' | '3xx' | '4xx' | '5xx' | 'failed';
}

export type HarSortKey = 'url' | 'method' | 'status' | 'type' | 'size' | 'time';
export type HarSortDirection = 'asc' | 'desc';

const TIMING_LABELS = [
  'blocked',
  'dns',
  'connect',
  'send',
  'wait',
  'receive',
  'ssl',
] as const;

const UNPARSED_URL = '(unparsed URL)';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeText(value: unknown, maxLength = 2000): string {
  let text = '';
  if (typeof value === 'string') text = value;
  else if (typeof value === 'number' && Number.isFinite(value)) text = String(value);
  else if (typeof value === 'boolean') text = String(value);
  else return '';

  text = text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function numericValue(value: unknown): number | undefined {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value.trim())
        : Number.NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function nonNegative(value: unknown): number {
  const parsed = numericValue(value);
  return parsed !== undefined && parsed > 0 ? parsed : 0;
}

function headersFrom(value: unknown): HarHeader[] {
  if (!Array.isArray(value)) return [];
  const headers: HarHeader[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const name = safeText(item.name, 200);
    if (name === '') continue;
    headers.push({ name, value: safeText(item.value, 1000) });
  }
  return headers;
}

function domainFromUrl(url: string): string {
  if (url === '') return UNPARSED_URL;
  try {
    return new URL(url).hostname || UNPARSED_URL;
  } catch {
    return UNPARSED_URL;
  }
}

function typeFromMime(mimeType: string, status: number): string {
  const mime = mimeType.toLowerCase().split(';')[0].trim();
  if (status === 101) return 'WebSocket';
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return 'Document';
  if (mime === 'text/css') return 'Stylesheet';
  if (
    mime === 'application/javascript' ||
    mime === 'text/javascript' ||
    mime === 'application/ecmascript' ||
    mime === 'text/ecmascript'
  ) {
    return 'Script';
  }
  if (mime.startsWith('image/')) return 'Image';
  if (mime.startsWith('font/') || mime.includes('font') || mime.includes('woff')) {
    return 'Font';
  }
  if (mime.startsWith('audio/') || mime.startsWith('video/')) return 'Media';
  if (mime === 'application/json' || mime === 'text/json' || mime.endsWith('+json')) {
    return 'XHR';
  }
  if (mime === 'application/xml' || mime === 'text/xml' || mime.endsWith('+xml')) {
    return 'XML';
  }
  if (mime.startsWith('text/')) return 'Text';
  return 'Other';
}

function queryParamsFrom(
  request: Record<string, unknown>,
  url: string,
): HarQueryParam[] {
  if (Array.isArray(request.queryString)) {
    const params: HarQueryParam[] = [];
    for (const item of request.queryString) {
      if (!isRecord(item)) continue;
      const name = safeText(item.name, 500);
      if (name === '') continue;
      params.push({ name, value: safeText(item.value, 2000) });
    }
    if (params.length > 0 || request.queryString.length === 0) {
      // An explicitly empty queryString is authoritative; still fall through
      // only when the array contained no usable params but had items.
      if (params.length > 0) return params;
    }
  }

  try {
    return [...new URL(url).searchParams.entries()].map(([name, value]) => ({
      name,
      value,
    }));
  } catch {
    return [];
  }
}

function cacheText(value: unknown): string {
  if (!isRecord(value)) return '';
  const parts: string[] = [];
  if (value.beforeRequest !== undefined) parts.push('beforeRequest');
  if (value.afterRequest !== undefined) parts.push('afterRequest');
  const comment = safeText(value.comment, 500);
  if (comment) parts.push(comment);
  return parts.join('; ');
}

function normalizeEntry(raw: unknown, index: number): HarEntrySummary {
  const entry = isRecord(raw) ? raw : {};
  const request = isRecord(entry.request) ? entry.request : {};
  const response = isRecord(entry.response) ? entry.response : {};
  const content = isRecord(response.content) ? response.content : {};
  const timingsRecord = isRecord(entry.timings) ? entry.timings : {};

  const url = safeText(request.url, 8000);
  const statusValue = numericValue(response.status);
  const status = statusValue !== undefined ? Math.trunc(statusValue) : 0;
  const startedDateTime = safeText(entry.startedDateTime, 200);
  const parsedStart = Date.parse(startedDateTime);
  const mimeType = safeText(content.mimeType, 200);

  const timings: HarTiming[] = [];
  for (const label of TIMING_LABELS) {
    const ms = numericValue(timingsRecord[label]);
    if (ms !== undefined && ms >= 0) timings.push({ label, ms });
  }

  return {
    index,
    startedDateTime,
    startTimeMs: Number.isFinite(parsedStart) ? parsedStart : null,
    method: safeText(request.method, 50).toUpperCase() || '(unknown)',
    url,
    domain: domainFromUrl(url),
    status,
    statusText: safeText(response.statusText, 200),
    mimeType,
    type: typeFromMime(mimeType, status),
    requestHeaders: headersFrom(request.headers),
    responseHeaders: headersFrom(response.headers),
    queryParams: queryParamsFrom(request, url),
    requestBodySize: nonNegative(request.bodySize),
    responseBodySize: nonNegative(response.bodySize),
    contentSize: nonNegative(content.size),
    timeMs: nonNegative(entry.time),
    timings,
    cache: cacheText(entry.cache),
    redirectUrl: safeText(response.redirectURL, 8000),
  };
}

/** Summarizes normalized HAR entries without retaining response bodies. */
export function summarizeHar(entries: readonly HarEntrySummary[]): HarSummary {
  const methods: Record<string, number> = {};
  const statusClasses: Record<string, number> = {};
  const domainSet = new Set<string>();
  let failedCount = 0;
  let transferredBytes = 0;
  let decodedBytes = 0;
  let totalTimeMs = 0;
  let minStart: number | null = null;
  let maxEnd: number | null = null;

  for (const entry of entries) {
    methods[entry.method] = (methods[entry.method] ?? 0) + 1;
    if (entry.status >= 100 && entry.status <= 599) {
      const label = `${Math.floor(entry.status / 100)}xx`;
      statusClasses[label] = (statusClasses[label] ?? 0) + 1;
    }
    if (entry.status === 0 || entry.status >= 400) failedCount += 1;
    if (entry.domain !== UNPARSED_URL && entry.domain !== '') {
      domainSet.add(entry.domain);
    }
    transferredBytes += entry.responseBodySize;
    decodedBytes += entry.contentSize;
    totalTimeMs += entry.timeMs;
    if (entry.startTimeMs !== null) {
      minStart = minStart === null ? entry.startTimeMs : Math.min(minStart, entry.startTimeMs);
      const end = entry.startTimeMs + entry.timeMs;
      maxEnd = maxEnd === null ? end : Math.max(maxEnd, end);
    }
  }

  const domains = [...domainSet].sort((a, b) => a.localeCompare(b));
  return {
    requestCount: entries.length,
    methods,
    statusClasses,
    failedCount,
    domains,
    domainCount: domains.length,
    transferredBytes,
    decodedBytes,
    totalTimeMs,
    wallTimeMs: minStart !== null && maxEnd !== null ? Math.max(0, maxEnd - minStart) : 0,
  };
}

function failure(message: string): ParseHarResult {
  return { ok: false, error: { message } };
}

/** Parses HAR 1.2 text into a body-free normalized model. */
export function parseHarText(text: string): ParseHarResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return failure('The HAR file is not valid JSON.');
  }

  if (!isRecord(parsed)) {
    return failure('The HAR file must contain a JSON object.');
  }
  if (!isRecord(parsed.log)) {
    return failure('The HAR file is missing its log object.');
  }

  const log = parsed.log;
  if (log.version !== '1.2') {
    const version = typeof log.version === 'string' ? ` (${log.version})` : '';
    return failure(`Unsupported HAR version${version}. This tool accepts HAR 1.2.`);
  }
  if (!Array.isArray(log.entries)) {
    return failure('The HAR log is missing its entries array.');
  }

  const countGuard = checkHarEntries(log.entries.length);
  if (!countGuard.ok) return failure(countGuard.error.message);

  const entries = log.entries.map((entry, index) => normalizeEntry(entry, index));
  const creatorRecord = isRecord(log.creator) ? log.creator : null;
  const creatorName = creatorRecord ? safeText(creatorRecord.name, 200) : '';
  const creatorVersion = creatorRecord ? safeText(creatorRecord.version, 100) : '';
  const creator =
    [creatorName, creatorVersion].filter(Boolean).join(' ') || undefined;

  return {
    ok: true,
    document: {
      version: '1.2',
      creator,
      entries,
      summary: summarizeHar(entries),
    },
  };
}

/** Filters normalized HAR entries by query, method and status class. */
export function filterHar(
  entries: readonly HarEntrySummary[],
  filter: HarFilter,
): HarEntrySummary[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const method = (filter.method ?? '').trim().toUpperCase();
  const statusClass = filter.statusClass ?? 'all';

  return entries.filter((entry) => {
    if (query !== '') {
      const haystack = [
        entry.url,
        entry.domain,
        entry.method,
        entry.statusText,
        entry.mimeType,
        entry.type,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (method !== '' && method !== 'ALL' && entry.method.toUpperCase() !== method) {
      return false;
    }
    if (statusClass === 'failed') {
      return entry.status === 0 || entry.status >= 400;
    }
    if (statusClass !== 'all') {
      return `${Math.floor(entry.status / 100)}xx` === statusClass;
    }
    return true;
  });
}

function sortValue(
  entry: HarEntrySummary,
  key: HarSortKey,
): string | number | null {
  switch (key) {
    case 'url':
      return entry.url === '' ? null : entry.url;
    case 'method':
      return entry.method === '' ? null : entry.method;
    case 'status':
      return entry.status === 0 ? null : entry.status;
    case 'type':
      return entry.type === '' ? null : entry.type;
    case 'size':
      return entry.responseBodySize;
    case 'time':
      return entry.timeMs;
  }
}

/** Returns a stable sorted copy, keeping missing values last in both directions. */
export function sortHar(
  entries: readonly HarEntrySummary[],
  key: HarSortKey,
  direction: HarSortDirection,
): HarEntrySummary[] {
  const multiplier = direction === 'desc' ? -1 : 1;
  return [...entries].sort((a, b) => {
    const aValue = sortValue(a, key);
    const bValue = sortValue(b, key);
    if (aValue === null && bValue === null) return 0;
    if (aValue === null) return 1;
    if (bValue === null) return -1;
    const comparison =
      typeof aValue === 'number' && typeof bValue === 'number'
        ? aValue - bValue
        : String(aValue).localeCompare(String(bValue));
    return comparison * multiplier;
  });
}
