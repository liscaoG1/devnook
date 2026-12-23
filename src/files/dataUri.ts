const MIME_BY_TYPE: Record<string, string> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/webp': 'image/webp',
  'image/gif': 'image/gif',
  'image/svg+xml': 'image/svg+xml',
};

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

const CHUNK_SIZE = 0x8000;

/**
 * Chunked Base64 encoding for large byte arrays. Building the binary string in
 * chunks avoids both call-stack overflow from spread arguments and quadratic
 * concatenation on multi-megabyte inputs.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('bytesToBase64 expects a Uint8Array.');
  }
  const encode = (globalThis as { btoa?: (value: string) => string }).btoa;
  if (typeof encode !== 'function') {
    throw new Error('Base64 encoding is not available in this browser.');
  }

  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    const chunk = bytes.subarray(offset, offset + CHUNK_SIZE);
    let chunkBinary = '';
    for (const byte of chunk) {
      chunkBinary += String.fromCharCode(byte);
    }
    binary += chunkBinary;
  }
  return encode(binary);
}

function assertValidMimeType(mimeType: string): void {
  if (
    typeof mimeType !== 'string' ||
    mimeType.trim() === '' ||
    /[\s\u0000-\u001f\u007f;,"<>]/.test(mimeType)
  ) {
    throw new TypeError('A valid MIME type is required.');
  }
}

/** Builds a `data:<mime>;base64,...` URI from exact source bytes. */
export function buildDataUri(mimeType: string, bytes: Uint8Array): string {
  assertValidMimeType(mimeType);
  return `data:${mimeType.trim()};base64,${bytesToBase64(bytes)}`;
}

/**
 * Resolves a supported image MIME type from an explicit image type, falling
 * back to a safe extension for missing or generic types.
 */
export function resolveImageMime(file: { type: string; name: string }): string | null {
  const type = (file.type || '').split(';')[0].trim().toLowerCase();
  if (type.startsWith('image/')) {
    return MIME_BY_TYPE[type] ?? null;
  }

  const dot = file.name.lastIndexOf('.');
  if (dot < 0 || dot === file.name.length - 1) return null;
  return MIME_BY_EXTENSION[file.name.slice(dot + 1).toLowerCase()] ?? null;
}
