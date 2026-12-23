const MB = 1024 * 1024;

export const MAX_IMAGE_BYTES = 50 * MB;
export const MAX_IMAGE_PIXELS = 50_000_000;
export const MAX_BATCH_FILES = 20;
export const MAX_BATCH_BYTES = 100 * MB;
export const MAX_HASH_BYTES = 100 * MB;
export const MAX_DATA_URI_BYTES = 5 * MB;
export const MAX_JSON_BYTES = 100 * MB;
export const MAX_HAR_ENTRIES = 10_000;
export const MAX_SOURCE_MAP_SOURCES = 2_000;
export const MAX_ZIP_CREATE_ENTRIES = 100;
export const MAX_ZIP_CREATE_BYTES = 200 * MB;
export const MAX_ZIP_OPEN_BYTES = 200 * MB;
export const MAX_ZIP_ENTRIES = 1_000;
export const MAX_ZIP_ENTRY_BYTES = 100 * MB;
export const MAX_ZIP_TOTAL_UNCOMPRESSED = 500 * MB;
export const MAX_ZIP_COMPRESSION_RATIO = 100;

export type GuardResult = { ok: true } | { ok: false; error: { message: string } };

function ok(): GuardResult {
  return { ok: true };
}

function fail(message: string): GuardResult {
  return { ok: false, error: { message } };
}

function formatLimit(bytes: number): string {
  if (bytes >= MB) {
    const value = bytes / MB;
    return `${Number.isInteger(value) ? value : value.toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

function totalSize(files: ReadonlyArray<{ size: number }>): number | null {
  let total = 0;
  for (const file of files) {
    if (!Number.isFinite(file.size) || file.size < 0) return null;
    total += file.size;
    if (!Number.isFinite(total)) return null;
  }
  return total;
}

/** Checks a byte length against a limit. */
export function checkSize(bytes: number, limit: number, label: string): GuardResult {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return fail(`${label} has an invalid size.`);
  }
  if (bytes > limit) {
    return fail(`${label} is too large. The maximum is ${formatLimit(limit)}.`);
  }
  return ok();
}

/** Checks batch count and combined byte size. */
export function checkBatch(
  files: ReadonlyArray<{ name: string; size: number }>,
): GuardResult {
  if (files.length === 0) return fail('Add at least one file.');
  if (files.length > MAX_BATCH_FILES) {
    return fail(`Add at most ${MAX_BATCH_FILES} files per batch.`);
  }
  const total = totalSize(files);
  if (total === null) return fail('One of the files has an invalid size.');
  if (total > MAX_BATCH_BYTES) {
    return fail(`The batch is too large. The maximum is ${formatLimit(MAX_BATCH_BYTES)}.`);
  }
  return ok();
}

/** Batch guard for image tools: count, total and per-image limits. */
export function checkImageBatch(
  files: ReadonlyArray<{ name: string; size: number }>,
): GuardResult {
  const batch = checkBatch(files);
  if (!batch.ok) return batch;
  for (const file of files) {
    const size = checkSize(file.size, MAX_IMAGE_BYTES, `"${file.name}"`);
    if (!size.ok) return size;
  }
  return ok();
}

/** Checks decoded image dimensions against the pixel limit. */
export function checkPixels(width: number, height: number): GuardResult {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return fail('The image has invalid dimensions.');
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    return fail(
      `The image is too large to process safely (${Math.round(MAX_IMAGE_PIXELS / 1_000_000)} megapixels maximum).`,
    );
  }
  return ok();
}

/** Checks a JSON input file size against the shared JSON limit. */
export function checkJsonFile(size: number): GuardResult {
  return checkSize(size, MAX_JSON_BYTES, 'The JSON file');
}

/** Checks a HAR entry count. */
export function checkHarEntries(count: number): GuardResult {
  if (!Number.isFinite(count) || count < 0 || !Number.isInteger(count)) {
    return fail('The HAR entry count is invalid.');
  }
  if (count > MAX_HAR_ENTRIES) {
    return fail(`The HAR contains more than ${MAX_HAR_ENTRIES.toLocaleString('en-US')} entries.`);
  }
  return ok();
}

/** Checks a source map source count. */
export function checkSourceMapSources(count: number): GuardResult {
  if (!Number.isFinite(count) || count < 0 || !Number.isInteger(count)) {
    return fail('The source map source count is invalid.');
  }
  if (count > MAX_SOURCE_MAP_SOURCES) {
    return fail(
      `The source map contains more than ${MAX_SOURCE_MAP_SOURCES.toLocaleString('en-US')} sources.`,
    );
  }
  return ok();
}

/** Checks a ZIP creation queue. */
export function checkZipCreate(
  files: ReadonlyArray<{ name: string; size: number }>,
): GuardResult {
  if (files.length === 0) return fail('Add at least one file to create a ZIP.');
  if (files.length > MAX_ZIP_CREATE_ENTRIES) {
    return fail(`Add at most ${MAX_ZIP_CREATE_ENTRIES} files to a ZIP.`);
  }
  const total = totalSize(files);
  if (total === null) return fail('One of the files has an invalid size.');
  if (total > MAX_ZIP_CREATE_BYTES) {
    return fail(
      `The ZIP input is too large. The maximum is ${formatLimit(MAX_ZIP_CREATE_BYTES)}.`,
    );
  }
  return ok();
}

export interface ZipOpenEntry {
  name: string;
  size: number;
  originalSize: number;
  encrypted?: boolean;
}

/** Checks an opened ZIP's declared archive size, entries and expansion limits. */
export function checkZipOpen(
  archiveBytes: number,
  entries: ReadonlyArray<ZipOpenEntry>,
): GuardResult {
  const archive = checkSize(archiveBytes, MAX_ZIP_OPEN_BYTES, 'The ZIP file');
  if (!archive.ok) return archive;
  if (entries.length > MAX_ZIP_ENTRIES) {
    return fail(`The ZIP contains more than ${MAX_ZIP_ENTRIES.toLocaleString('en-US')} entries.`);
  }

  let total = 0;
  for (const entry of entries) {
    if (entry.encrypted) {
      return fail('This ZIP contains encrypted entries, which are not supported.');
    }
    if (
      !Number.isFinite(entry.originalSize) ||
      entry.originalSize < 0 ||
      !Number.isFinite(entry.size) ||
      entry.size < 0
    ) {
      return fail('This ZIP contains an entry with an invalid size.');
    }
    if (entry.originalSize > MAX_ZIP_ENTRY_BYTES) {
      return fail(`"${entry.name}" expands beyond the ${formatLimit(MAX_ZIP_ENTRY_BYTES)} entry limit.`);
    }
    total += entry.originalSize;
    if (!Number.isFinite(total) || total > MAX_ZIP_TOTAL_UNCOMPRESSED) {
      return fail(
        `The ZIP expands beyond the ${formatLimit(MAX_ZIP_TOTAL_UNCOMPRESSED)} total limit.`,
      );
    }
    if (entry.originalSize > 0) {
      const ratio = entry.size === 0 ? Number.POSITIVE_INFINITY : entry.originalSize / entry.size;
      if (ratio > MAX_ZIP_COMPRESSION_RATIO) {
        return fail('This ZIP has an unsafe compression ratio.');
      }
    }
  }
  return ok();
}
