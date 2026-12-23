import {
  MAX_ZIP_ENTRIES,
  MAX_ZIP_OPEN_BYTES,
  checkZipCreate,
  checkZipOpen,
} from './guards';

export interface ZipEntryMeta {
  index: number;
  name: string;
  compressedSize: number;
  originalSize: number;
  method: number;
  encrypted: boolean;
  ratio: number;
  directory: boolean;
}

export interface ZipInspectionError {
  message: string;
}

export type ZipInspectionResult =
  | { ok: true; entries: ZipEntryMeta[] }
  | { ok: false; error: ZipInspectionError };

export interface ZipFileInput {
  path: string;
  bytes: Uint8Array;
}

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN_SIZE = 22;
const CENTRAL_MIN_SIZE = 46;
const MAX_COMMENT_BYTES = 0xffff;
const ZIP64_UINT16 = 0xffff;
const ZIP64_UINT32 = 0xffffffff;
const FLAG_ENCRYPTED = 0x0001;
const FLAG_UTF8 = 0x0800;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

function fail(message: string): ZipInspectionResult {
  return { ok: false, error: { message } };
}

function decodeName(nameBytes: Uint8Array, flags: number): string {
  if ((flags & FLAG_UTF8) !== 0) {
    return new TextDecoder('utf-8', { fatal: false }).decode(nameBytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
  } catch {
    let latin1 = '';
    for (const byte of nameBytes) latin1 += String.fromCharCode(byte);
    return latin1;
  }
}

function ratioOf(originalSize: number, compressedSize: number): number {
  if (originalSize === 0) return 0;
  if (compressedSize === 0) return Number.POSITIVE_INFINITY;
  return originalSize / compressedSize;
}

function findEocd(view: DataView, bytes: Uint8Array): number | null {
  if (bytes.length < EOCD_MIN_SIZE) return null;
  const lowest = Math.max(0, bytes.length - EOCD_MIN_SIZE - MAX_COMMENT_BYTES);
  for (let offset = bytes.length - EOCD_MIN_SIZE; offset >= lowest; offset -= 1) {
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;
    const commentLength = view.getUint16(offset + 20, true);
    if (offset + EOCD_MIN_SIZE + commentLength === bytes.length) return offset;
  }
  return null;
}

/**
 * Inspects a ZIP archive using a first-party central-directory parser. It
 * validates structure and expansion guards without extracting any content.
 */
export function inspectZip(bytes: Uint8Array): ZipInspectionResult {
  if (!(bytes instanceof Uint8Array)) {
    return fail('The ZIP data is invalid.');
  }
  if (bytes.length > MAX_ZIP_OPEN_BYTES) {
    return fail('The ZIP file is too large. The maximum is 200 MB.');
  }
  if (bytes.length < EOCD_MIN_SIZE) {
    return fail(
      'This file is not a valid ZIP archive (missing end-of-central-directory record).',
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocd(view, bytes);
  if (eocdOffset === null) {
    return fail(
      'This file is not a valid ZIP archive (missing end-of-central-directory record).',
    );
  }

  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const cdStartDisk = view.getUint16(eocdOffset + 6, true);
  const entriesOnDisk = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (diskNumber !== 0 || cdStartDisk !== 0 || entriesOnDisk !== totalEntries) {
    return fail('Multi-disk ZIP archives are not supported.');
  }

  const hasZip64Locator =
    eocdOffset >= 20 &&
    view.getUint32(eocdOffset - 20, true) === ZIP64_LOCATOR_SIGNATURE;
  if (
    hasZip64Locator ||
    totalEntries === ZIP64_UINT16 ||
    cdSize === ZIP64_UINT32 ||
    cdOffset === ZIP64_UINT32
  ) {
    return fail('ZIP64 archives are not supported.');
  }

  if (totalEntries > MAX_ZIP_ENTRIES) {
    return fail(
      `The ZIP contains more than ${MAX_ZIP_ENTRIES.toLocaleString('en-US')} entries.`,
    );
  }

  const cdEnd = cdOffset + cdSize;
  if (cdOffset > bytes.length || cdEnd > bytes.length || cdEnd > eocdOffset) {
    return fail("This ZIP archive's central directory is out of bounds.");
  }

  const entries: ZipEntryMeta[] = [];
  const seenNames = new Set<string>();
  let cursor = cdOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + CENTRAL_MIN_SIZE > cdEnd) {
      return fail("This ZIP archive's central directory is truncated.");
    }
    if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
      return fail('This ZIP archive has an invalid central directory entry.');
    }

    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const originalSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const diskStart = view.getUint16(cursor + 34, true);
    const externalAttrs = view.getUint32(cursor + 38, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nextCursor =
      cursor + CENTRAL_MIN_SIZE + nameLength + extraLength + commentLength;
    if (nextCursor > cdEnd) {
      return fail("This ZIP archive's central directory is truncated.");
    }

    if (
      compressedSize === ZIP64_UINT32 ||
      originalSize === ZIP64_UINT32 ||
      localHeaderOffset === ZIP64_UINT32 ||
      diskStart === ZIP64_UINT16
    ) {
      return fail('ZIP64 archives are not supported.');
    }
    if (diskStart !== 0) {
      return fail('Multi-disk ZIP archives are not supported.');
    }

    const nameBytes = bytes.subarray(
      cursor + CENTRAL_MIN_SIZE,
      cursor + CENTRAL_MIN_SIZE + nameLength,
    );
    const name = decodeName(nameBytes, flags);
    if (name === '' || name.includes('\u0000')) {
      return fail('This ZIP contains an entry with an invalid name.');
    }

    const encrypted = (flags & FLAG_ENCRYPTED) !== 0;
    if (encrypted) {
      return fail(
        'This ZIP contains encrypted entries, which are not supported.',
      );
    }
    if (method !== METHOD_STORE && method !== METHOD_DEFLATE) {
      return fail(
        `"${name}" uses an unsupported compression method (${method}). Only store and deflate are supported.`,
      );
    }
    if (seenNames.has(name)) {
      return fail(
        `This ZIP contains duplicate entry name "${name}", which is not supported.`,
      );
    }
    seenNames.add(name);

    const unixMode = (externalAttrs >>> 16) & 0xf000;
    const directory = name.endsWith('/') || unixMode === 0x4000;

    entries.push({
      index,
      name,
      compressedSize,
      originalSize,
      method,
      encrypted,
      ratio: ratioOf(originalSize, compressedSize),
      directory,
    });

    cursor = nextCursor;
  }

  const sizeGuard = checkZipOpen(
    bytes.length,
    entries.map((entry) => ({
      name: entry.name,
      size: entry.compressedSize,
      originalSize: entry.originalSize,
      encrypted: entry.encrypted,
    })),
  );
  if (!sizeGuard.ok) return fail(sizeGuard.error.message);

  return { ok: true, entries };
}

/**
 * Builds a ZIP archive locally with lazily loaded fflate. Paths must already
 * be sanitised and unique (for example via `uniqueZipPaths`).
 */
export async function buildZip(
  files: ReadonlyArray<ZipFileInput>,
): Promise<Uint8Array> {
  const guard = checkZipCreate(
    files.map((file) => ({ name: file.path, size: file.bytes?.byteLength ?? -1 })),
  );
  if (!guard.ok) throw new Error(guard.error.message);

  const zippable: Record<string, Uint8Array> = Object.create(null);
  const used = new Set<string>();
  for (const file of files) {
    if (typeof file.path !== 'string' || file.path === '') {
      throw new Error('ZIP entry paths must not be empty.');
    }
    if (used.has(file.path)) {
      throw new Error(
        `ZIP entry paths must be unique ("${file.path}" is repeated).`,
      );
    }
    if (!(file.bytes instanceof Uint8Array)) {
      throw new Error(`"${file.path}" is not a byte array.`);
    }
    used.add(file.path);
    zippable[file.path] = file.bytes;
  }

  const { zip } = await import('fflate');
  return new Promise<Uint8Array>((resolve, reject) => {
    try {
      zip(zippable, { level: 6 }, (error, archive) => {
        if (error) {
          reject(
            new Error(
              error.message
                ? `The ZIP could not be created: ${error.message}`
                : 'The ZIP could not be created.',
            ),
          );
          return;
        }
        resolve(archive);
      });
    } catch (error) {
      reject(
        new Error(
          error instanceof Error && error.message
            ? `The ZIP could not be created: ${error.message}`
            : 'The ZIP could not be created.',
        ),
      );
    }
  });
}

/**
 * Extracts only the named entries from an already validated ZIP archive.
 * All decompression happens in memory; nothing is written to disk.
 */
export async function extractZipEntries(
  bytes: Uint8Array,
  names: ReadonlyArray<string>,
): Promise<Map<string, Uint8Array>> {
  if (names.length === 0) {
    throw new Error('Select at least one ZIP entry to extract.');
  }

  const inspection = inspectZip(bytes);
  if (!inspection.ok) throw new Error(inspection.error.message);
  const metadata = new Map(
    inspection.entries.map((entry) => [entry.name, entry]),
  );

  const wanted = new Set<string>();
  const ordered: string[] = [];
  for (const name of names) {
    if (!metadata.has(name)) {
      throw new Error(`The ZIP does not contain an entry named "${name}".`);
    }
    if (wanted.has(name)) continue;
    wanted.add(name);
    ordered.push(name);
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    const { unzipSync } = await import('fflate');
    unzipped = unzipSync(bytes, {
      filter: (file) => wanted.has(file.name),
    });
  } catch (error) {
    throw new Error(
      error instanceof Error && error.message
        ? `The ZIP entries could not be extracted: ${error.message}`
        : 'The ZIP entries could not be extracted.',
    );
  }

  const result = new Map<string, Uint8Array>();
  for (const name of ordered) {
    if (!Object.prototype.hasOwnProperty.call(unzipped, name)) {
      throw new Error(`Could not extract "${name}" from the ZIP.`);
    }
    const data = unzipped[name];
    if (!(data instanceof Uint8Array)) {
      throw new Error(`Could not extract "${name}" from the ZIP.`);
    }
    const meta = metadata.get(name);
    if (meta && data.length !== meta.originalSize) {
      throw new Error(`"${name}" did not extract to its expected size.`);
    }
    result.set(name, data);
  }
  return result;
}
