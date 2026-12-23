import { describe, expect, it } from 'vitest';
import {
  embeddedSources,
  filterSources,
  parseSourceMapText,
  sortSources,
  sourceZipEntries,
  type SourceEntry,
  type SourceMapDocument,
} from './sourceMap';

function mapText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 3,
    file: 'dist/app.js',
    sourceRoot: 'webpack:///',
    sources: ['src/app.ts', 'src/util.ts', 'node_modules/pkg/index.js'],
    sourcesContent: ['const app = 1;', 'export const util = "héllo";', null],
    names: ['app', 'util'],
    mappings: 'AAAA,SAASA_IGNORED_MAPPINGS',
    ...overrides,
  });
}

describe('parseSourceMapText', () => {
  it('normalises a valid v3 map with embedded and missing sources', () => {
    const result = parseSourceMapText(mapText());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { document } = result;

    expect(document).toMatchObject({
      version: 3,
      file: 'dist/app.js',
      sourceRoot: 'webpack:///',
      namesCount: 2,
      embeddedCount: 2,
      missingCount: 1,
    });
    expect(document.sources).toHaveLength(3);
    expect(document.sources[0]).toMatchObject({
      index: 0,
      path: 'src/app.ts',
      embedded: true,
      content: 'const app = 1;',
      byteSize: 14,
    });
    expect(document.sources[1]).toMatchObject({
      index: 1,
      path: 'src/util.ts',
      embedded: true,
      content: 'export const util = "héllo";',
      byteSize: 29,
    });
    expect(document.sources[2]).toMatchObject({
      index: 2,
      path: 'node_modules/pkg/index.js',
      embedded: false,
      content: null,
      byteSize: null,
    });
    expect(document.totalEmbeddedBytes).toBe(43);
    // Mappings are never retained or interpreted.
    expect(JSON.stringify(document)).not.toContain('IGNORED_MAPPINGS');
    expect(Object.keys(document)).not.toContain('mappings');
  });

  it('handles empty-string embedded content as embedded with zero bytes', () => {
    const result = parseSourceMapText(
      mapText({ sources: ['src/empty.ts'], sourcesContent: [''] }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.sources[0]).toMatchObject({
      embedded: true,
      content: '',
      byteSize: 0,
    });
    expect(result.document.embeddedCount).toBe(1);
    expect(result.document.missingCount).toBe(0);
    expect(result.document.totalEmbeddedBytes).toBe(0);
  });

  it('accepts an empty sources list and tolerates malformed optional fields', () => {
    const empty = parseSourceMapText(
      JSON.stringify({ version: 3, names: 'not-an-array', sources: [] }),
    );
    expect(empty.ok).toBe(true);
    if (!empty.ok) return;
    expect(empty.document).toMatchObject({
      version: 3,
      namesCount: 0,
      embeddedCount: 0,
      missingCount: 0,
      totalEmbeddedBytes: 0,
      sources: [],
    });
    expect(empty.document.file).toBeUndefined();
    expect(empty.document.sourceRoot).toBeUndefined();

    const malformedOptional = parseSourceMapText(
      JSON.stringify({
        version: 3,
        sources: ['src/a.ts', 'src/b.ts'],
        sourcesContent: 'not-an-array',
        names: null,
        file: 42,
        sourceRoot: null,
      }),
    );
    expect(malformedOptional.ok).toBe(true);
    if (!malformedOptional.ok) return;
    expect(malformedOptional.document.sources.map((s) => s.embedded)).toEqual([
      false,
      false,
    ]);
    expect(malformedOptional.document.namesCount).toBe(0);
    expect(malformedOptional.document.file).toBeUndefined();
    expect(malformedOptional.document.sourceRoot).toBeUndefined();
  });

  it('treats non-string sourcesContent entries as missing and shorter arrays as missing', () => {
    const result = parseSourceMapText(
      JSON.stringify({
        version: 3,
        sources: ['a.ts', 'b.ts', 'c.ts', 'd.ts'],
        sourcesContent: ['ok', 5, null],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.sources.map((s) => s.embedded)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(result.document.sources.map((s) => s.content)).toEqual([
      'ok',
      null,
      null,
      null,
    ]);
    expect(result.document.embeddedCount).toBe(1);
    expect(result.document.missingCount).toBe(3);
  });

  it('rejects malformed JSON and non-object roots', () => {
    expect(parseSourceMapText('{nope')).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('not valid JSON') },
    });
    expect(parseSourceMapText('[]')).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('JSON object') },
    });
    expect(parseSourceMapText('null')).toMatchObject({ ok: false });
  });

  it('requires a numeric version 3', () => {
    expect(parseSourceMapText(JSON.stringify({ sources: [] }))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('version 3') },
    });
    expect(parseSourceMapText(mapText({ version: 2 }))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('version 3') },
    });
    expect(parseSourceMapText(mapText({ version: '3' }))).toMatchObject({
      ok: false,
    });
  });

  it('requires a sources array of strings', () => {
    expect(parseSourceMapText(JSON.stringify({ version: 3 }))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('missing its sources') },
    });
    expect(
      parseSourceMapText(JSON.stringify({ version: 3, sources: 'src/a.ts' })),
    ).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('missing its sources') },
    });
    expect(
      parseSourceMapText(
        JSON.stringify({ version: 3, sources: ['ok.ts', 42] }),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('source at index 1') },
    });
  });

  it('rejects more than 2,000 sources', () => {
    const sources = Array.from({ length: 2001 }, (_, i) => `src/file-${i}.ts`);
    const result = parseSourceMapText(
      JSON.stringify({ version: 3, sources }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain('2,000');
  });

  it('sanitises control characters from metadata fields', () => {
    const result = parseSourceMapText(
      JSON.stringify({
        version: 3,
        file: 'app\u0000.js',
        sourceRoot: 'root\npath',
        sources: [],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.file).toBe('app .js');
    expect(result.document.sourceRoot).toBe('root path');
  });
});

function entry(index: number, overrides: Partial<SourceEntry> = {}): SourceEntry {
  return {
    index,
    path: `src/file-${index}.ts`,
    byteSize: 10,
    embedded: true,
    content: 'x',
    ...overrides,
  };
}

function documentWith(sources: SourceEntry[]): SourceMapDocument {
  const embedded = sources.filter((source) => source.embedded);
  return {
    version: 3,
    namesCount: 0,
    embeddedCount: embedded.length,
    missingCount: sources.length - embedded.length,
    totalEmbeddedBytes: embedded.reduce(
      (sum, source) => sum + (source.byteSize ?? 0),
      0,
    ),
    sources,
  };
}

describe('embeddedSources', () => {
  it('returns only sources with embedded content', () => {
    const doc = documentWith([
      entry(0, { path: 'a.ts' }),
      entry(1, { path: 'b.ts', embedded: false, content: null, byteSize: null }),
      entry(2, { path: 'c.ts', content: '' }),
    ]);
    expect(embeddedSources(doc).map((e) => e.index)).toEqual([0, 2]);
  });
});

describe('filterSources', () => {
  const doc = documentWith([
    entry(0, { path: 'src/App.tsx', embedded: true }),
    entry(1, { path: 'src/utils/format.ts', embedded: false, content: null, byteSize: null }),
    entry(2, { path: 'node_modules/pkg/APP.js', embedded: true }),
    entry(3, { path: 'src/content-only.ts', embedded: true, content: 'UNIQUE_CONTENT_TOKEN' }),
  ]);

  it('filters by case-insensitive path query', () => {
    expect(filterSources(doc, { query: 'app' }).map((e) => e.index)).toEqual([0, 2]);
    expect(filterSources(doc, { query: 'UTILS/FORMAT' }).map((e) => e.index)).toEqual([1]);
    expect(filterSources(doc, { query: 'content-only' }).map((e) => e.index)).toEqual([3]);
    expect(filterSources(doc, { query: 'UNIQUE_CONTENT_TOKEN' })).toEqual([]);
  });

  it('filters by embedded or missing status', () => {
    expect(filterSources(doc, { status: 'embedded' }).map((e) => e.index)).toEqual([0, 2, 3]);
    expect(filterSources(doc, { status: 'missing' }).map((e) => e.index)).toEqual([1]);
    expect(filterSources(doc, { status: 'all' }).map((e) => e.index)).toEqual([0, 1, 2, 3]);
    expect(filterSources(doc, {}).map((e) => e.index)).toEqual([0, 1, 2, 3]);
    expect(
      filterSources(doc, { query: 'src', status: 'missing' }).map((e) => e.index),
    ).toEqual([1]);
  });
});

describe('sortSources', () => {
  const entries = [
    entry(0, { path: 'b.ts', byteSize: 30, embedded: true }),
    entry(1, { path: 'a.ts', byteSize: null, embedded: false, content: null }),
    entry(2, { path: 'b.ts', byteSize: 10, embedded: true }),
    entry(3, { path: 'c.ts', byteSize: 20, embedded: true }),
  ];

  it('sorts paths stably in both directions', () => {
    expect(sortSources(entries, 'path', 'asc').map((e) => e.index)).toEqual([1, 0, 2, 3]);
    expect(sortSources(entries, 'path', 'desc').map((e) => e.index)).toEqual([3, 0, 2, 1]);
  });

  it('keeps missing sizes last in both directions and is stable', () => {
    expect(sortSources(entries, 'size', 'asc').map((e) => e.index)).toEqual([2, 3, 0, 1]);
    expect(sortSources(entries, 'size', 'desc').map((e) => e.index)).toEqual([0, 3, 2, 1]);
  });

  it('sorts by status and does not mutate the input', () => {
    const embeddedFirst = sortSources(entries, 'status', 'asc').map((e) => e.index);
    expect(embeddedFirst[embeddedFirst.length - 1]).toBe(1);
    expect(sortSources(entries, 'status', 'desc').map((e) => e.index)[0]).toBe(1);
    expect(entries.map((e) => e.index)).toEqual([0, 1, 2, 3]);
  });
});

describe('sourceZipEntries', () => {
  it('sanitises traversal, drives, leading slashes and control characters', () => {
    const doc = documentWith([
      entry(0, { path: '../../etc/passwd', content: 'p' }),
      entry(1, { path: '/abs/path/file.ts', content: 'a' }),
      entry(2, { path: 'C:\\Users\\dev\\app.ts', content: 'w' }),
      entry(3, { path: 'bad\u0000name/../src/ok.ts', content: 'o' }),
      entry(4, { path: 'src/keep/nested/file.ts', content: 'n' }),
      entry(5, { path: 'src\\win\\style.ts', content: 's' }),
      entry(6, { path: '', content: 'e' }),
    ]);
    const zip = sourceZipEntries(doc);
    const paths = zip.map((e) => e.path);
    expect(paths).toEqual([
      'etc/passwd',
      'abs/path/file.ts',
      'Users/dev/app.ts',
      'badname/src/ok.ts',
      'src/keep/nested/file.ts',
      'src/win/style.ts',
      'file',
    ]);
    for (const path of paths) {
      expect(path.startsWith('/')).toBe(false);
      expect(path).not.toContain('..');
      expect(path).not.toContain('\\');
      expect(path).not.toContain('\u0000');
    }
    expect(zip.map((e) => e.content)).toEqual(['p', 'a', 'w', 'o', 'n', 's', 'e']);
    expect(new TextDecoder().decode(zip[0].bytes)).toBe('p');
  });

  it('deduplicates collisions case-insensitively after sanitisation', () => {
    const doc = documentWith([
      entry(0, { path: 'src/a.ts', content: 'first' }),
      entry(1, { path: 'src/./a.ts', content: 'second' }),
      entry(2, { path: 'SRC/A.TS', content: 'third' }),
      entry(3, { path: 'src/a.ts', content: 'fourth' }),
      entry(4, { path: 'missing.ts', embedded: false, content: null }),
    ]);
    const zip = sourceZipEntries(doc);
    expect(zip.map((e) => e.path)).toEqual([
      'src/a.ts',
      'src/a-2.ts',
      'SRC/A-3.TS',
      'src/a-4.ts',
    ]);
    expect(zip.map((e) => e.content)).toEqual([
      'first',
      'second',
      'third',
      'fourth',
    ]);
  });

  it('encodes embedded content as UTF-8 bytes and omits missing sources', () => {
    const doc = documentWith([
      entry(0, { path: 'src/unicode.ts', content: 'héllo 🌍' }),
      entry(1, { path: 'src/missing.ts', embedded: false, content: null, byteSize: null }),
    ]);
    const zip = sourceZipEntries(doc);
    expect(zip).toHaveLength(1);
    expect(zip[0].bytes).toEqual(new TextEncoder().encode('héllo 🌍'));
  });
});
