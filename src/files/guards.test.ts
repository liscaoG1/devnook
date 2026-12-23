import { describe, expect, it } from 'vitest';
import {
  MAX_BATCH_BYTES,
  MAX_BATCH_FILES,
  MAX_DATA_URI_BYTES,
  MAX_HAR_ENTRIES,
  MAX_HASH_BYTES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_JSON_BYTES,
  MAX_SOURCE_MAP_SOURCES,
  MAX_ZIP_COMPRESSION_RATIO,
  MAX_ZIP_CREATE_BYTES,
  MAX_ZIP_CREATE_ENTRIES,
  MAX_ZIP_ENTRIES,
  MAX_ZIP_ENTRY_BYTES,
  MAX_ZIP_OPEN_BYTES,
  MAX_ZIP_TOTAL_UNCOMPRESSED,
  checkBatch,
  checkHarEntries,
  checkImageBatch,
  checkJsonFile,
  checkPixels,
  checkSize,
  checkSourceMapSources,
  checkZipCreate,
  checkZipOpen,
} from './guards';

function files(count: number, size: number, name = 'file'): Array<{ name: string; size: number }> {
  return Array.from({ length: count }, (_, index) => ({
    name: `${name}-${index}.png`,
    size,
  }));
}

describe('size guards', () => {
  it('accepts exactly the limit and rejects one byte over', () => {
    expect(checkSize(MAX_IMAGE_BYTES, MAX_IMAGE_BYTES, 'Image')).toEqual({ ok: true });
    expect(checkSize(MAX_IMAGE_BYTES + 1, MAX_IMAGE_BYTES, 'Image').ok).toBe(false);
  });

  it('rejects negative and non-finite sizes', () => {
    expect(checkSize(-1, MAX_IMAGE_BYTES, 'Image').ok).toBe(false);
    expect(checkSize(Number.NaN, MAX_IMAGE_BYTES, 'Image').ok).toBe(false);
    expect(checkSize(Number.POSITIVE_INFINITY, MAX_IMAGE_BYTES, 'Image').ok).toBe(false);
  });

  it('uses the JSON and data URI limits', () => {
    expect(checkJsonFile(MAX_JSON_BYTES)).toEqual({ ok: true });
    expect(checkJsonFile(MAX_JSON_BYTES + 1).ok).toBe(false);
    expect(checkSize(MAX_DATA_URI_BYTES, MAX_DATA_URI_BYTES, 'Image').ok).toBe(true);
    expect(checkSize(MAX_DATA_URI_BYTES + 1, MAX_DATA_URI_BYTES, 'Image').ok).toBe(false);
  });

  it('rejects oversized hash inputs', () => {
    expect(checkSize(MAX_HASH_BYTES, MAX_HASH_BYTES, 'File').ok).toBe(true);
    expect(checkSize(MAX_HASH_BYTES + 1, MAX_HASH_BYTES, 'File').ok).toBe(false);
  });
});

describe('batch guards', () => {
  it('accepts the maximum file count and total, rejecting one more', () => {
    expect(checkBatch(files(MAX_BATCH_FILES, 1))).toEqual({ ok: true });
    expect(checkBatch(files(MAX_BATCH_FILES + 1, 1)).ok).toBe(false);

    const perFile = Math.floor(MAX_BATCH_BYTES / MAX_BATCH_FILES);
    const exact = files(MAX_BATCH_FILES, perFile);
    exact[0].size += MAX_BATCH_BYTES - perFile * MAX_BATCH_FILES;
    expect(checkBatch(exact)).toEqual({ ok: true });

    exact[0].size += 1;
    expect(checkBatch(exact).ok).toBe(false);
  });

  it('rejects an empty batch', () => {
    expect(checkBatch([]).ok).toBe(false);
  });

  it('applies the image per-file limit in checkImageBatch', () => {
    expect(checkImageBatch([{ name: 'a.png', size: MAX_IMAGE_BYTES }])).toEqual({ ok: true });
    const tooBig = checkImageBatch([{ name: 'a.png', size: MAX_IMAGE_BYTES + 1 }]);
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.error.message).toContain('a.png');
  });
});

describe('pixel guard', () => {
  it('accepts exactly 50 megapixels and rejects one pixel over', () => {
    expect(checkPixels(5_000, 10_000)).toEqual({ ok: true });
    expect(checkPixels(5_001, 10_000).ok).toBe(false);
    expect(MAX_IMAGE_PIXELS).toBe(50_000_000);
  });

  it('rejects zero, negative and non-finite dimensions', () => {
    expect(checkPixels(0, 10).ok).toBe(false);
    expect(checkPixels(10, -1).ok).toBe(false);
    expect(checkPixels(Number.NaN, 10).ok).toBe(false);
    expect(checkPixels(10, Number.POSITIVE_INFINITY).ok).toBe(false);
  });
});

describe('JSON entry guards', () => {
  it('accepts the HAR and source map maximums and rejects one over', () => {
    expect(checkHarEntries(MAX_HAR_ENTRIES)).toEqual({ ok: true });
    expect(checkHarEntries(MAX_HAR_ENTRIES + 1).ok).toBe(false);
    expect(checkSourceMapSources(MAX_SOURCE_MAP_SOURCES)).toEqual({ ok: true });
    expect(checkSourceMapSources(MAX_SOURCE_MAP_SOURCES + 1).ok).toBe(false);
  });
});

describe('ZIP creation guards', () => {
  it('rejects an empty queue and enforces entry count and total bytes', () => {
    expect(checkZipCreate([]).ok).toBe(false);
    expect(checkZipCreate(files(MAX_ZIP_CREATE_ENTRIES, 1))).toEqual({ ok: true });
    expect(checkZipCreate(files(MAX_ZIP_CREATE_ENTRIES + 1, 1)).ok).toBe(false);

    const perFile = Math.floor(MAX_ZIP_CREATE_BYTES / MAX_ZIP_CREATE_ENTRIES);
    const exact = files(MAX_ZIP_CREATE_ENTRIES, perFile);
    exact[0].size += MAX_ZIP_CREATE_BYTES - perFile * MAX_ZIP_CREATE_ENTRIES;
    expect(checkZipCreate(exact)).toEqual({ ok: true });
    exact[0].size += 1;
    expect(checkZipCreate(exact).ok).toBe(false);
  });
});

describe('ZIP open guards', () => {
  function entries(count: number, originalSize: number, size = originalSize) {
    return Array.from({ length: count }, (_, index) => ({
      name: `entry-${index}.bin`,
      size,
      originalSize,
    }));
  }

  it('enforces the archive size limit', () => {
    expect(checkZipOpen(MAX_ZIP_OPEN_BYTES, entries(1, 1))).toEqual({ ok: true });
    expect(checkZipOpen(MAX_ZIP_OPEN_BYTES + 1, entries(1, 1)).ok).toBe(false);
  });

  it('enforces entry count, per-entry size and total uncompressed size', () => {
    expect(checkZipOpen(1, entries(MAX_ZIP_ENTRIES, 1))).toEqual({ ok: true });
    expect(checkZipOpen(1, entries(MAX_ZIP_ENTRIES + 1, 1)).ok).toBe(false);
    expect(checkZipOpen(1, entries(1, MAX_ZIP_ENTRY_BYTES)).ok).toBe(true);
    expect(checkZipOpen(1, entries(1, MAX_ZIP_ENTRY_BYTES + 1)).ok).toBe(false);

    const total = Math.floor(MAX_ZIP_TOTAL_UNCOMPRESSED / MAX_ZIP_ENTRIES);
    const exact = entries(MAX_ZIP_ENTRIES, total);
    exact[0].originalSize += MAX_ZIP_TOTAL_UNCOMPRESSED - total * MAX_ZIP_ENTRIES;
    expect(checkZipOpen(1, exact)).toEqual({ ok: true });
    exact[0].originalSize += 1;
    expect(checkZipOpen(1, exact).ok).toBe(false);
  });

  it('rejects encrypted entries', () => {
    expect(
      checkZipOpen(1, [{ name: 'secret.txt', size: 1, originalSize: 1, encrypted: true }]).ok,
    ).toBe(false);
  });

  it('enforces the compression ratio at the boundary', () => {
    const atLimit = [{ name: 'a.txt', size: 1, originalSize: MAX_ZIP_COMPRESSION_RATIO }];
    const overLimit = [
      { name: 'a.txt', size: 1, originalSize: MAX_ZIP_COMPRESSION_RATIO + 1 },
    ];
    expect(checkZipOpen(1, atLimit)).toEqual({ ok: true });
    expect(checkZipOpen(1, overLimit).ok).toBe(false);
  });
});
