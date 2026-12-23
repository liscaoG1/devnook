import { checkSourceMapSources } from './guards';
import { uniqueZipPaths } from './paths';
import { sortRows, type SortDirection } from './tableModel';

export interface SourceEntry {
  index: number;
  path: string;
  byteSize: number | null;
  embedded: boolean;
  content: string | null;
}

export interface SourceMapDocument {
  version: 3;
  file?: string;
  sourceRoot?: string;
  namesCount: number;
  embeddedCount: number;
  missingCount: number;
  totalEmbeddedBytes: number;
  sources: SourceEntry[];
}

export type ParseSourceMapResult =
  | { ok: true; document: SourceMapDocument }
  | { ok: false; error: { message: string } };

export type SourceSortKey = 'path' | 'size' | 'status';

export interface SourceZipEntry {
  path: string;
  content: string;
  bytes: Uint8Array;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function failure(message: string): ParseSourceMapResult {
  return { ok: false, error: { message } };
}

function cleanMeta(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, 2000);
  return cleaned === '' ? undefined : cleaned;
}

/**
 * Normalises a Source Map v3 file. Only source paths and embedded
 * `sourcesContent` strings are retained; `mappings` are ignored completely.
 */
export function parseSourceMapText(text: string): ParseSourceMapResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return failure('The source map is not valid JSON.');
  }

  if (!isRecord(parsed)) {
    return failure('The source map must contain a JSON object.');
  }
  if (parsed.version !== 3) {
    return failure('Unsupported source map version. This tool accepts version 3.');
  }
  if (!Array.isArray(parsed.sources)) {
    return failure('The source map is missing its sources array.');
  }

  const countGuard = checkSourceMapSources(parsed.sources.length);
  if (!countGuard.ok) return failure(countGuard.error.message);

  const rawSources = parsed.sources;
  for (let index = 0; index < rawSources.length; index += 1) {
    if (typeof rawSources[index] !== 'string') {
      return failure(
        `The source map has a non-string source at index ${index}.`,
      );
    }
  }

  const rawContents = Array.isArray(parsed.sourcesContent)
    ? parsed.sourcesContent
    : [];
  const encoder = new TextEncoder();
  let embeddedCount = 0;
  let totalEmbeddedBytes = 0;

  const sources: SourceEntry[] = rawSources.map((pathValue, index) => {
    const path = pathValue as string;
    const rawContent = rawContents[index];
    const content = typeof rawContent === 'string' ? rawContent : null;
    const embedded = content !== null;
    const byteSize = embedded ? encoder.encode(content).byteLength : null;

    if (embedded && byteSize !== null) {
      embeddedCount += 1;
      totalEmbeddedBytes += byteSize;
    }

    return { index, path, byteSize, embedded, content };
  });

  const document: SourceMapDocument = {
    version: 3,
    namesCount: Array.isArray(parsed.names) ? parsed.names.length : 0,
    embeddedCount,
    missingCount: sources.length - embeddedCount,
    totalEmbeddedBytes,
    sources,
  };

  const file = cleanMeta(parsed.file);
  if (file !== undefined) document.file = file;
  const sourceRoot = cleanMeta(parsed.sourceRoot);
  if (sourceRoot !== undefined) document.sourceRoot = sourceRoot;

  return { ok: true, document };
}

/** Returns entries that carry embedded source text. */
export function embeddedSources(document: SourceMapDocument): SourceEntry[] {
  return document.sources.filter((source) => source.embedded);
}

/** Filters entries by a case-insensitive path query and embedded status. */
export function filterSources(
  document: SourceMapDocument,
  filter: { query?: string; status?: 'all' | 'embedded' | 'missing' },
): SourceEntry[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const status = filter.status ?? 'all';

  return document.sources.filter((source) => {
    if (query !== '' && !source.path.toLowerCase().includes(query)) {
      return false;
    }
    if (status === 'embedded') return source.embedded;
    if (status === 'missing') return !source.embedded;
    return true;
  });
}

/** Returns a stable sorted copy, keeping missing sizes last either way. */
export function sortSources(
  entries: readonly SourceEntry[],
  key: SourceSortKey,
  direction: SortDirection,
): SourceEntry[] {
  return sortRows(
    entries,
    (entry, column: SourceSortKey) => {
      if (column === 'path') return entry.path;
      if (column === 'size') return entry.byteSize;
      return entry.embedded ? 'embedded' : 'missing';
    },
    key,
    direction,
  );
}

/**
 * Maps embedded sources to sanitised, case-insensitively unique archive paths
 * with UTF-8 bytes, ready for a local ZIP download.
 */
export function sourceZipEntries(document: SourceMapDocument): SourceZipEntry[] {
  const embedded = embeddedSources(document);
  const paths = uniqueZipPaths(embedded.map((source) => source.path));
  const encoder = new TextEncoder();

  return embedded.map((source, index) => {
    const content = source.content ?? '';
    return {
      path: paths[index] ?? 'file',
      content,
      bytes: encoder.encode(content),
    };
  });
}
