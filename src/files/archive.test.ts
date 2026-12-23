import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { buildZip, extractZipEntries, inspectZip } from './archive';
import {
  MAX_ZIP_CREATE_BYTES,
  MAX_ZIP_CREATE_ENTRIES,
  MAX_ZIP_ENTRIES,
  MAX_ZIP_ENTRY_BYTES,
  MAX_ZIP_TOTAL_UNCOMPRESSED,
} from './guards';

const encoder = new TextEncoder();

function text(value: string): Uint8Array {
  return encoder.encode(value);
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

interface SynthEntry {
  name: string | Uint8Array;
  flags?: number;
  method?: number;
  compressedSize?: number;
  originalSize?: number;
  diskStart?: number;
  externalAttrs?: number;
  localHeaderOffset?: number;
  signature?: number;
}

interface SynthOptions {
  comment?: Uint8Array;
  diskNumber?: number;
  cdStartDisk?: number;
  entriesOnDisk?: number;
  totalEntries?: number;
  cdSize?: number;
  cdOffset?: number;
}

/**
 * Builds a central-directory-only ZIP fixture so malformed or guarded metadata
 * can be exercised without allocating large payloads.
 */
function syntheticZip(
  entries: SynthEntry[],
  options: SynthOptions = {},
): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const entry of entries) {
    const nameBytes =
      typeof entry.name === 'string' ? encoder.encode(entry.name) : entry.name;
    const header = new Uint8Array(46 + nameBytes.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, entry.signature ?? 0x02014b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, entry.flags ?? 0, true);
    view.setUint16(10, entry.method ?? 0, true);
    view.setUint32(16, 0, true);
    view.setUint32(20, entry.compressedSize ?? 0, true);
    view.setUint32(24, entry.originalSize ?? 0, true);
    view.setUint16(28, nameBytes.length, true);
    view.setUint16(30, 0, true);
    view.setUint16(32, 0, true);
    view.setUint16(34, entry.diskStart ?? 0, true);
    view.setUint32(38, entry.externalAttrs ?? 0, true);
    view.setUint32(42, entry.localHeaderOffset ?? 0, true);
    header.set(nameBytes, 46);
    chunks.push(header);
  }

  const central = concat(...chunks);
  const comment = options.comment ?? new Uint8Array();
  const eocd = new Uint8Array(22 + comment.length);
  const view = new DataView(eocd.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, options.diskNumber ?? 0, true);
  view.setUint16(6, options.cdStartDisk ?? 0, true);
  view.setUint16(8, options.entriesOnDisk ?? entries.length, true);
  view.setUint16(10, options.totalEntries ?? entries.length, true);
  view.setUint32(12, options.cdSize ?? central.length, true);
  view.setUint32(16, options.cdOffset ?? 0, true);
  view.setUint16(20, comment.length, true);
  eocd.set(comment, 22);
  return concat(central, eocd);
}

function locateEocd(archive: Uint8Array): number {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  for (let offset = archive.length - 22; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) return offset;
  }
  throw new Error('fixture has no EOCD');
}

function centralOffset(archive: Uint8Array): number {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  return view.getUint32(locateEocd(archive) + 16, true);
}

describe('ZIP create, inspect and extract roundtrip', () => {
  it('creates an archive and reports metadata, compression and order', async () => {
    const repeated = text('a'.repeat(1_000));
    const archive = await buildZip([
      { path: 'notes.txt', bytes: text('hello zip') },
      { path: 'logs/repeated.txt', bytes: repeated },
      { path: 'empty.bin', bytes: new Uint8Array() },
      { path: 'café.txt', bytes: text('coffee') },
    ]);

    expect(archive).toBeInstanceOf(Uint8Array);
    const inspection = inspectZip(archive);
    expect(inspection.ok).toBe(true);
    if (!inspection.ok) throw new Error(inspection.error.message);

    expect(inspection.entries.map((entry) => entry.name)).toEqual([
      'notes.txt',
      'logs/repeated.txt',
      'empty.bin',
      'café.txt',
    ]);
    expect(inspection.entries.map((entry) => entry.index)).toEqual([0, 1, 2, 3]);
    for (const entry of inspection.entries) {
      expect(entry.encrypted).toBe(false);
      expect(entry.directory).toBe(false);
      expect([0, 8]).toContain(entry.method);
      expect(entry.compressedSize).toBeGreaterThanOrEqual(0);
    }

    const notes = inspection.entries[0]!;
    expect(notes.originalSize).toBe(9);
    expect(notes.ratio).toBeCloseTo(notes.originalSize / notes.compressedSize);

    const compressed = inspection.entries[1]!;
    expect(compressed.originalSize).toBe(1_000);
    expect(compressed.compressedSize).toBeLessThan(compressed.originalSize);
    expect(compressed.ratio).toBeGreaterThan(3);
    expect(compressed.ratio).toBeCloseTo(
      compressed.originalSize / compressed.compressedSize,
    );

    const empty = inspection.entries[2]!;
    expect(empty.originalSize).toBe(0);
    expect(empty.ratio).toBe(0);

    expect(inspection.entries[3]!.name).toBe('café.txt');
  });

  it('extracts only selected entries with exact bytes and de-dupes names', async () => {
    const source = text('binary\u0000\u0001\u00ffpayload');
    const archive = await buildZip([
      { path: 'notes.txt', bytes: text('hello zip') },
      { path: 'logs/repeated.txt', bytes: text('b'.repeat(500)) },
      { path: 'empty.bin', bytes: new Uint8Array() },
      { path: 'café.txt', bytes: source },
    ]);

    const extracted = await extractZipEntries(archive, [
      'logs/repeated.txt',
      'notes.txt',
      'logs/repeated.txt',
    ]);
    expect(extracted).toBeInstanceOf(Map);
    expect([...extracted.keys()]).toEqual(['logs/repeated.txt', 'notes.txt']);
    expect(equalBytes(extracted.get('logs/repeated.txt')!, text('b'.repeat(500)))).toBe(
      true,
    );
    expect(equalBytes(extracted.get('notes.txt')!, text('hello zip'))).toBe(true);
    expect(extracted.has('empty.bin')).toBe(false);

    const nonAscii = await extractZipEntries(archive, ['café.txt']);
    expect(equalBytes(nonAscii.get('café.txt')!, source)).toBe(true);

    const empty = await extractZipEntries(archive, ['empty.bin']);
    expect(empty.get('empty.bin')!.length).toBe(0);
  });

  it('rejects empty selection, missing entries and invalid archives on extract', async () => {
    const archive = await buildZip([{ path: 'a.txt', bytes: text('a') }]);
    await expect(extractZipEntries(archive, [])).rejects.toThrow(
      'Select at least one ZIP entry to extract.',
    );
    await expect(extractZipEntries(archive, ['missing.txt'])).rejects.toThrow(
      'The ZIP does not contain an entry named "missing.txt".',
    );
    await expect(extractZipEntries(text('not a zip'), ['a.txt'])).rejects.toThrow(
      'missing end-of-central-directory record',
    );
  });

  it('keeps path traversal entry names intact in metadata and extraction', async () => {
    const archive = zipSync({ '../../etc/passwd': text('not the real passwd') });
    const inspection = inspectZip(archive);
    expect(inspection.ok).toBe(true);
    if (!inspection.ok) throw new Error(inspection.error.message);
    expect(inspection.entries.map((entry) => entry.name)).toEqual([
      '../../etc/passwd',
    ]);

    const extracted = await extractZipEntries(archive, ['../../etc/passwd']);
    expect([...extracted.keys()]).toEqual(['../../etc/passwd']);
    expect(equalBytes(extracted.get('../../etc/passwd')!, text('not the real passwd'))).toBe(
      true,
    );
  });

  it('reports a descriptive error when compressed data is corrupt', async () => {
    const archive = zipSync({ 'corrupt.txt': text('hello hello hello hello') });
    const corrupt = new Uint8Array(archive);
    const cd = centralOffset(corrupt);
    const view = new DataView(corrupt.buffer);
    const localOffset = view.getUint32(cd + 42, true);
    const nameLength = view.getUint16(localOffset + 26, true);
    const extraLength = view.getUint16(localOffset + 28, true);
    const compressedSize = view.getUint32(cd + 20, true);
    const dataStart = localOffset + 30 + nameLength + extraLength;
    for (
      let index = dataStart;
      index < dataStart + compressedSize;
      index += 1
    ) {
      corrupt[index] = 0xff;
    }

    // The central directory itself is untouched, so inspection succeeds.
    expect(inspectZip(corrupt).ok).toBe(true);
    await expect(extractZipEntries(corrupt, ['corrupt.txt'])).rejects.toThrow(
      'could not be extracted',
    );
  });
});

describe('buildZip guards and validation', () => {
  it('rejects an empty queue', async () => {
    await expect(buildZip([])).rejects.toThrow(
      'Add at least one file to create a ZIP.',
    );
  });

  it('rejects too many entries', async () => {
    const files = Array.from({ length: MAX_ZIP_CREATE_ENTRIES + 1 }, (_, index) => ({
      path: `${index}.txt`,
      bytes: new Uint8Array(),
    }));
    await expect(buildZip(files)).rejects.toThrow(
      `Add at most ${MAX_ZIP_CREATE_ENTRIES} files to a ZIP.`,
    );
  });

  it('rejects a queue that exceeds the total byte limit', async () => {
    const half = Math.floor(MAX_ZIP_CREATE_BYTES / 2) + 1;
    const fake = (path: string) =>
      ({ path, bytes: { byteLength: half } as unknown as Uint8Array });
    await expect(buildZip([fake('a.bin'), fake('b.bin')])).rejects.toThrow(
      'The ZIP input is too large. The maximum is 200 MB.',
    );
  });

  it('rejects invalid sizes, duplicate paths, empty paths and non-bytes', async () => {
    await expect(
      buildZip([
        { path: 'a.bin', bytes: { byteLength: -1 } as unknown as Uint8Array },
      ]),
    ).rejects.toThrow('One of the files has an invalid size.');

    await expect(
      buildZip([
        { path: 'a.txt', bytes: text('1') },
        { path: 'a.txt', bytes: text('2') },
      ]),
    ).rejects.toThrow('ZIP entry paths must be unique ("a.txt" is repeated).');

    await expect(
      buildZip([{ path: '', bytes: text('1') }]),
    ).rejects.toThrow('ZIP entry paths must not be empty.');

    await expect(
      buildZip([
        { path: 'a.bin', bytes: { byteLength: 3 } as unknown as Uint8Array },
      ]),
    ).rejects.toThrow('"a.bin" is not a byte array.');
  });
});

describe('inspectZip structure validation', () => {
  it('rejects empty, tiny, non-ZIP and truncated EOCD input', async () => {
    const missing = 'missing end-of-central-directory record';
    expect(inspectZip(new Uint8Array())).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining(missing) },
    });
    expect(inspectZip(new Uint8Array(21))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining(missing) },
    });
    expect(inspectZip(text('hello world, not a zip archive'))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining(missing) },
    });
    const archive = await buildZip([{ path: 'a.txt', bytes: text('a') }]);
    expect(inspectZip(archive.subarray(0, archive.length - 4))).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining(missing) },
    });
    expect(inspectZip({} as unknown as Uint8Array)).toMatchObject({
      ok: false,
      error: { message: 'The ZIP data is invalid.' },
    });
  });

  it('accepts an empty archive, an archive comment and a directory entry', () => {
    const empty = syntheticZip([]);
    expect(inspectZip(empty)).toEqual({ ok: true, entries: [] });

    const withComment = syntheticZip(
      [
        { name: 'folder/' },
        { name: 'dir-by-attrs', externalAttrs: ((0o040755 << 16) >>> 0) },
        { name: 'file.txt', originalSize: 10, compressedSize: 10, method: 0 },
      ],
      { comment: text('archive comment') },
    );
    const inspection = inspectZip(withComment);
    expect(inspection.ok).toBe(true);
    if (!inspection.ok) throw new Error(inspection.error.message);
    expect(inspection.entries.map((entry) => entry.directory)).toEqual([
      true,
      true,
      false,
    ]);
    expect(inspection.entries[2]!.name).toBe('file.txt');
  });

  it('rejects multi-disk archives and entries', async () => {
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt' }], { diskNumber: 1 })),
    ).toMatchObject({
      ok: false,
      error: { message: 'Multi-disk ZIP archives are not supported.' },
    });
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt' }], { cdStartDisk: 1 })),
    ).toMatchObject({
      ok: false,
      error: { message: 'Multi-disk ZIP archives are not supported.' },
    });
    expect(
      inspectZip(
        syntheticZip([{ name: 'a.txt' }], {
          entriesOnDisk: 0,
          totalEntries: 1,
        }),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: 'Multi-disk ZIP archives are not supported.' },
    });
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt', diskStart: 1 }])),
    ).toMatchObject({
      ok: false,
      error: { message: 'Multi-disk ZIP archives are not supported.' },
    });

    const archive = await buildZip([{ path: 'a.txt', bytes: text('a') }]);
    const patched = new Uint8Array(archive);
    new DataView(patched.buffer).setUint16(
      centralOffset(patched) + 34,
      1,
      true,
    );
    expect(inspectZip(patched)).toMatchObject({
      ok: false,
      error: { message: 'Multi-disk ZIP archives are not supported.' },
    });
  });

  it('rejects ZIP64 archives via EOCD sentinels, locator and entry sentinels', async () => {
    const zip64Message = 'ZIP64 archives are not supported.';

    expect(
      inspectZip(
        syntheticZip([], { entriesOnDisk: 0xffff, totalEntries: 0xffff }),
      ),
    ).toMatchObject({ ok: false, error: { message: zip64Message } });
    expect(
      inspectZip(syntheticZip([], { cdSize: 0xffffffff })),
    ).toMatchObject({ ok: false, error: { message: zip64Message } });
    expect(
      inspectZip(syntheticZip([], { cdOffset: 0xffffffff })),
    ).toMatchObject({ ok: false, error: { message: zip64Message } });

    const locator = new Uint8Array(20);
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true);
    expect(inspectZip(concat(locator, syntheticZip([])))).toMatchObject({
      ok: false,
      error: { message: zip64Message },
    });

    const archive = await buildZip([{ path: 'a.txt', bytes: text('a') }]);
    for (const [offset, value] of [
      [20, 0xffffffff],
      [24, 0xffffffff],
      [42, 0xffffffff],
    ] as const) {
      const patched = new Uint8Array(archive);
      new DataView(patched.buffer).setUint32(
        centralOffset(patched) + offset,
        value,
        true,
      );
      expect(inspectZip(patched), `offset ${offset}`).toMatchObject({
        ok: false,
        error: { message: zip64Message },
      });
    }
    const diskPatched = new Uint8Array(archive);
    new DataView(diskPatched.buffer).setUint16(
      centralOffset(diskPatched) + 34,
      0xffff,
      true,
    );
    expect(inspectZip(diskPatched)).toMatchObject({
      ok: false,
      error: { message: zip64Message },
    });
  });

  it('rejects out-of-bounds, truncated and malformed central directories', () => {
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt' }], { cdOffset: 500 })),
    ).toMatchObject({
      ok: false,
      error: { message: "This ZIP archive's central directory is out of bounds." },
    });
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt' }], { cdSize: 50_000 })),
    ).toMatchObject({
      ok: false,
      error: { message: "This ZIP archive's central directory is out of bounds." },
    });
    expect(
      inspectZip(
        syntheticZip([{ name: 'a.txt' }], {
          entriesOnDisk: 2,
          totalEntries: 2,
        }),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: "This ZIP archive's central directory is truncated." },
    });
    expect(
      inspectZip(syntheticZip([{ name: 'a.txt', signature: 0x11223344 }])),
    ).toMatchObject({
      ok: false,
      error: { message: 'This ZIP archive has an invalid central directory entry.' },
    });

    const archive = syntheticZip([{ name: 'a.txt' }]);
    const patchedLength = new Uint8Array(archive);
    new DataView(patchedLength.buffer).setUint16(28, 4_000, true);
    expect(inspectZip(patchedLength)).toMatchObject({
      ok: false,
      error: { message: "This ZIP archive's central directory is truncated." },
    });
    expect(
      inspectZip(syntheticZip([{ name: '' }])),
    ).toMatchObject({
      ok: false,
      error: { message: 'This ZIP contains an entry with an invalid name.' },
    });
    expect(
      inspectZip(
        syntheticZip([{ name: new Uint8Array([0x61, 0x00, 0x62]) }]),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: 'This ZIP contains an entry with an invalid name.' },
    });
  });

  it('rejects encrypted entries, unsupported methods and duplicate names', async () => {
    const archive = await buildZip([{ path: 'a.txt', bytes: text('a') }]);
    const encrypted = new Uint8Array(archive);
    const encryptedView = new DataView(encrypted.buffer);
    const cd = centralOffset(encrypted);
    encryptedView.setUint16(cd + 8, 1, true);
    expect(inspectZip(encrypted)).toMatchObject({
      ok: false,
      error: {
        message: 'This ZIP contains encrypted entries, which are not supported.',
      },
    });

    const method = new Uint8Array(archive);
    new DataView(method.buffer).setUint16(centralOffset(method) + 10, 12, true);
    expect(inspectZip(method)).toMatchObject({
      ok: false,
      error: {
        message:
          '"a.txt" uses an unsupported compression method (12). Only store and deflate are supported.',
      },
    });

    expect(
      inspectZip(syntheticZip([{ name: 'dup.txt' }, { name: 'dup.txt' }])),
    ).toMatchObject({
      ok: false,
      error: {
        message:
          'This ZIP contains duplicate entry name "dup.txt", which is not supported.',
      },
    });
  });

  it('enforces entry count, entry size, total size and compression ratio guards', () => {
    expect(
      inspectZip(
        syntheticZip([], {
          entriesOnDisk: MAX_ZIP_ENTRIES + 1,
          totalEntries: MAX_ZIP_ENTRIES + 1,
        }),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: 'The ZIP contains more than 1,000 entries.' },
    });

    expect(
      inspectZip(
        syntheticZip([
          {
            name: 'big.bin',
            originalSize: MAX_ZIP_ENTRY_BYTES + 1,
            compressedSize: 1,
          },
        ]),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: '"big.bin" expands beyond the 100 MB entry limit.' },
    });

    const six = Array.from({ length: 6 }, (_, index) => ({
      name: `part-${index}.bin`,
      originalSize: MAX_ZIP_ENTRY_BYTES,
      compressedSize: MAX_ZIP_ENTRY_BYTES,
    }));
    expect(inspectZip(syntheticZip(six))).toMatchObject({
      ok: false,
      error: {
        message: `The ZIP expands beyond the ${
          MAX_ZIP_TOTAL_UNCOMPRESSED / (1024 * 1024)
        } MB total limit.`,
      },
    });

    expect(
      inspectZip(
        syntheticZip([
          { name: 'bomb.bin', originalSize: 1_000, compressedSize: 5 },
        ]),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: 'This ZIP has an unsafe compression ratio.' },
    });

    expect(
      inspectZip(
        syntheticZip([
          { name: 'zero.bin', originalSize: 1_000, compressedSize: 0 },
        ]),
      ),
    ).toMatchObject({
      ok: false,
      error: { message: 'This ZIP has an unsafe compression ratio.' },
    });

    const atLimit = inspectZip(
      syntheticZip([{ name: 'edge.bin', originalSize: 100, compressedSize: 1 }]),
    );
    expect(atLimit.ok).toBe(true);
    if (!atLimit.ok) throw new Error(atLimit.error.message);
    expect(atLimit.entries[0]!.ratio).toBe(100);
  });

  it('decodes UTF-8 flagged names, falls back to best-effort decoding', () => {
    const utf8Name = text('café.txt');

    const flagged = inspectZip(
      syntheticZip([{ name: utf8Name, flags: 0x0800 }]),
    );
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) throw new Error(flagged.error.message);
    expect(flagged.entries[0]!.name).toBe('café.txt');

    const unflaggedUtf8 = inspectZip(syntheticZip([{ name: utf8Name }]));
    expect(unflaggedUtf8.ok).toBe(true);
    if (!unflaggedUtf8.ok) throw new Error(unflaggedUtf8.error.message);
    expect(unflaggedUtf8.entries[0]!.name).toBe('café.txt');

    const latin1 = inspectZip(
      syntheticZip([
        {
          name: new Uint8Array([0x63, 0x61, 0x66, 0xe9, 0x2e, 0x74, 0x78, 0x74]),
        },
      ]),
    );
    expect(latin1.ok).toBe(true);
    if (!latin1.ok) throw new Error(latin1.error.message);
    expect(latin1.entries[0]!.name).toBe('café.txt');
  });
});
