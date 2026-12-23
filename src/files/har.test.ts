import { describe, expect, it } from 'vitest';
import {
  filterHar,
  parseHarText,
  sortHar,
  summarizeHar,
  type HarEntrySummary,
} from './har';

function harText(entries: unknown[], extraLog: Record<string, unknown> = {}): string {
  return JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'Browser', version: '1.0' },
      entries,
      ...extraLog,
    },
  });
}

function baseEntry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    startedDateTime: '2026-01-01T00:00:00.000Z',
    time: 100,
    request: {
      method: 'GET',
      url: 'https://api.example.com/users?page=1',
      httpVersion: 'HTTP/2',
      headers: [{ name: 'Accept', value: 'application/json' }],
      queryString: [{ name: 'page', value: '1' }],
      bodySize: 0,
      headersSize: -1,
      cookies: [],
    },
    response: {
      status: 200,
      statusText: 'OK',
      httpVersion: 'HTTP/2',
      headers: [{ name: 'Content-Type', value: 'application/json' }],
      content: {
        size: 123,
        mimeType: 'application/json',
        text: 'SECRET_BODY_SHOULD_NOT_BE_MODELED',
      },
      bodySize: 123,
      redirectURL: '',
      headersSize: -1,
      cookies: [],
    },
    cache: {},
    timings: {
      blocked: -1,
      dns: 5,
      connect: 10,
      send: 1,
      wait: 20,
      receive: 3,
      ssl: 4,
    },
    ...overrides,
  };
}

describe('parseHarText', () => {
  it('normalizes a valid HAR and never models response bodies', () => {
    const second = baseEntry({
      startedDateTime: '2026-01-01T00:00:00.500Z',
      time: 300,
      request: {
        method: 'post',
        url: 'https://example.com/submit',
        headers: [],
        queryString: [],
        bodySize: 42,
      },
      response: {
        status: 201,
        statusText: 'Created',
        headers: [],
        content: { size: 12, mimeType: 'text/plain', text: 'nope' },
        bodySize: 12,
        redirectURL: '',
      },
      timings: { send: 1, wait: 299 },
    });
    const result = parseHarText(harText([baseEntry(), second]));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { document } = result;
    expect(document.version).toBe('1.2');
    expect(document.creator).toBe('Browser 1.0');
    expect(document.entries).toHaveLength(2);
    expect(document.entries[0]).toMatchObject({
      index: 0,
      method: 'GET',
      url: 'https://api.example.com/users?page=1',
      domain: 'api.example.com',
      status: 200,
      statusText: 'OK',
      mimeType: 'application/json',
      type: 'XHR',
      requestBodySize: 0,
      responseBodySize: 123,
      contentSize: 123,
      timeMs: 100,
    });
    expect(document.entries[0].requestHeaders).toEqual([
      { name: 'Accept', value: 'application/json' },
    ]);
    expect(document.entries[0].queryParams).toEqual([{ name: 'page', value: '1' }]);
    expect(document.entries[0].timings).toEqual([
      { label: 'dns', ms: 5 },
      { label: 'connect', ms: 10 },
      { label: 'send', ms: 1 },
      { label: 'wait', ms: 20 },
      { label: 'receive', ms: 3 },
      { label: 'ssl', ms: 4 },
    ]);
    expect(document.entries[1]).toMatchObject({
      method: 'POST',
      domain: 'example.com',
      status: 201,
      type: 'Text',
    });
    expect(JSON.stringify(document)).not.toContain('SECRET_BODY_SHOULD_NOT_BE_MODELED');
    expect(JSON.stringify(document)).not.toContain('nope');
    expect(document.summary).toMatchObject({
      requestCount: 2,
      domainCount: 2,
      domains: ['api.example.com', 'example.com'],
      transferredBytes: 135,
      decodedBytes: 135,
      totalTimeMs: 400,
      wallTimeMs: 800,
      failedCount: 0,
    });
    expect(document.summary.methods).toEqual({ GET: 1, POST: 1 });
    expect(document.summary.statusClasses).toEqual({ '2xx': 2 });
  });

  it('rejects malformed JSON and unsupported structure with specific messages', () => {
    expect(parseHarText('{nope')).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('not valid JSON') },
    });
    expect(parseHarText('[]')).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('JSON object') },
    });
    expect(parseHarText('{}')).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('missing its log') },
    });
    expect(parseHarText(JSON.stringify({ log: { version: '1.1', entries: [] } })))
      .toMatchObject({
        ok: false,
        error: { message: expect.stringContaining('Unsupported HAR version') },
      });
    expect(parseHarText(JSON.stringify({ log: { version: '1.2' } }))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('missing its entries') },
    });
  });

  it('rejects more than 10,000 entries', () => {
    const result = parseHarText(harText(Array.from({ length: 10_001 }, () => ({}))));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('10,000');
  });

  it('falls back safely for malformed fields and unparsed URLs', () => {
    const result = parseHarText(
      harText([
        {
          startedDateTime: 'not-a-date',
          time: 'bad',
          request: {
            method: 'get',
            url: 'not a url',
            headers: [{ name: 'X-Test', value: 42 }, { value: 'no-name' }],
            bodySize: -1,
          },
          response: {
            status: '404',
            statusText: 'Not Found',
            headers: [],
            content: { mimeType: 'text/html', size: '999' },
            bodySize: '42',
          },
          timings: { dns: -1, wait: '25', receive: 'bad' },
        },
      ]),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [entry] = result.document.entries;
    expect(entry).toMatchObject({
      method: 'GET',
      url: 'not a url',
      domain: '(unparsed URL)',
      status: 404,
      requestBodySize: 0,
      responseBodySize: 42,
      contentSize: 999,
      timeMs: 0,
      type: 'Document',
    });
    expect(entry.startTimeMs).toBeNull();
    expect(entry.requestHeaders).toEqual([{ name: 'X-Test', value: '42' }]);
    expect(entry.timings).toEqual([{ label: 'wait', ms: 25 }]);
    expect(result.document.summary.wallTimeMs).toBe(0);
    expect(result.document.summary.statusClasses).toEqual({ '4xx': 1 });
    expect(result.document.summary.failedCount).toBe(1);
  });

  it('derives query params from the URL when queryString is absent', () => {
    const result = parseHarText(
      harText([
        baseEntry({
          request: {
            method: 'GET',
            url: 'https://example.com/search?q=har&page=2',
            headers: [],
            bodySize: 0,
          },
        }),
      ]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.entries[0].queryParams).toEqual([
      { name: 'q', value: 'har' },
      { name: 'page', value: '2' },
    ]);
  });
});

function summaryEntry(overrides: Partial<HarEntrySummary> = {}): HarEntrySummary {
  return {
    index: 0,
    startedDateTime: '',
    startTimeMs: null,
    method: 'GET',
    url: 'https://example.com/',
    domain: 'example.com',
    status: 200,
    statusText: 'OK',
    mimeType: 'text/html',
    type: 'Document',
    requestHeaders: [],
    responseHeaders: [],
    queryParams: [],
    requestBodySize: 0,
    responseBodySize: 10,
    contentSize: 10,
    timeMs: 5,
    timings: [],
    cache: '',
    redirectUrl: '',
    ...overrides,
  };
}

describe('filterHar', () => {
  const entries = [
    summaryEntry({ index: 0, method: 'GET', url: 'https://API.example.com/users', domain: 'api.example.com', status: 200 }),
    summaryEntry({ index: 1, method: 'POST', url: 'https://example.com/submit', status: 500, statusText: 'Server Error' }),
    summaryEntry({ index: 2, method: 'GET', url: 'https://cdn.example.net/app.js', domain: 'cdn.example.net', status: 0, statusText: '' }),
  ];

  it('filters by case-insensitive query across url and domain', () => {
    expect(filterHar(entries, { query: 'api.example' }).map((e) => e.index)).toEqual([0]);
    expect(filterHar(entries, { query: 'USERS' }).map((e) => e.index)).toEqual([0]);
  });

  it('filters by method and status class including failed', () => {
    expect(filterHar(entries, { method: 'post' }).map((e) => e.index)).toEqual([1]);
    expect(filterHar(entries, { statusClass: 'failed' }).map((e) => e.index)).toEqual([1, 2]);
    expect(filterHar(entries, { statusClass: '2xx' }).map((e) => e.index)).toEqual([0]);
    expect(filterHar(entries, {}).map((e) => e.index)).toEqual([0, 1, 2]);
  });
});

describe('sortHar', () => {
  const entries = [
    summaryEntry({ index: 0, url: 'https://b.example.com/' }),
    summaryEntry({ index: 1, url: '', domain: '(unparsed URL)' }),
    summaryEntry({ index: 2, url: 'https://a.example.com/' }),
    summaryEntry({ index: 3, url: 'https://b.example.com/' }),
  ];

  it('sorts stably with missing URLs last in both directions', () => {
    expect(sortHar(entries, 'url', 'asc').map((e) => e.index)).toEqual([2, 0, 3, 1]);
    expect(sortHar(entries, 'url', 'desc').map((e) => e.index)).toEqual([0, 3, 2, 1]);
  });

  it('sorts numeric size and time and does not mutate the input', () => {
    const sized = [
      summaryEntry({ index: 0, responseBodySize: 30, timeMs: 3 }),
      summaryEntry({ index: 1, responseBodySize: 10, timeMs: 30 }),
      summaryEntry({ index: 2, responseBodySize: 20, timeMs: 20 }),
    ];
    expect(sortHar(sized, 'size', 'asc').map((e) => e.index)).toEqual([1, 2, 0]);
    expect(sortHar(sized, 'time', 'desc').map((e) => e.index)).toEqual([1, 2, 0]);
    expect(sized.map((e) => e.index)).toEqual([0, 1, 2]);
  });
});

describe('summarizeHar', () => {
  it('returns zero wall time when no timestamps are valid', () => {
    expect(summarizeHar([summaryEntry({ startTimeMs: null, timeMs: 50 })]).wallTimeMs).toBe(0);
  });
});
