const MAX_BASENAME_LENGTH = 120;
const INVALID_PATH_CHARS = /[<>:"|?*\u0000-\u001f\u007f]/g;

function truncateName(name: string): string {
  if (name.length <= MAX_BASENAME_LENGTH) return name;
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 && name.length - dot <= 16 ? name.slice(dot) : '';
  const stem = extension ? name.slice(0, dot) : name;
  return stem.slice(0, MAX_BASENAME_LENGTH - extension.length) + extension;
}

/** Formats a byte count with compact binary units, e.g. `1.2 MB`. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded =
    unit === 0 ? Math.round(value) : value >= 100 ? Math.round(value) : Number(value.toFixed(1));
  return `${rounded} ${units[unit]}`;
}

/**
 * Returns a safe base filename: drops directories, traversal and illegal or
 * control characters, trims trailing dots/spaces and caps the length.
 */
export function sanitizeBaseName(name: string, fallback = 'file'): string {
  const input = typeof name === 'string' ? name : '';
  const lastSegment = input.split(/[\\/]/).pop() ?? '';
  let cleaned = lastSegment
    .replace(INVALID_PATH_CHARS, '')
    .trim()
    .replace(/[. ]+$/g, '');

  if (cleaned === '' || cleaned === '.' || cleaned === '..') return fallback;
  cleaned = truncateName(cleaned);
  return cleaned === '' ? fallback : cleaned;
}

/** Replaces the final extension on a sanitised filename. */
export function replaceExtension(name: string, extWithDot: string): string {
  const base = sanitizeBaseName(name);
  if (extWithDot === '') return base;
  const extension = extWithDot.startsWith('.') ? extWithDot : `.${extWithDot}`;
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  return `${stem}${extension}`;
}

function addNumericSuffix(name: string, suffix: number): string {
  const dot = name.lastIndexOf('.');
  if (dot > 0) return `${name.slice(0, dot)}-${suffix}${name.slice(dot)}`;
  return `${name}-${suffix}`;
}

/** Returns a case-insensitively unique filename, recording it in `used`. */
export function uniqueName(name: string, used: Set<string>): string {
  const base = sanitizeBaseName(name);
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = addNumericSuffix(base, suffix);
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Normalises an archive entry path: forward slashes, no drive or leading
 * slash, no `.`/`..`/empty segments, no control or illegal characters.
 */
export function sanitizeZipPath(path: string): string {
  const input = typeof path === 'string' ? path : '';
  const withoutDrive = input.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '');
  const segments: string[] = [];

  for (const part of withoutDrive.split('/')) {
    if (part === '' || part === '.' || part === '..') continue;
    const segment = part
      .replace(INVALID_PATH_CHARS, '')
      .trim()
      .replace(/[. ]+$/g, '');
    if (segment === '' || segment === '.' || segment === '..') continue;
    segments.push(truncateName(segment));
  }

  const result = segments.join('/');
  return result === '' ? 'file' : result;
}

function addPathSuffix(path: string, suffix: number): string {
  const slash = path.lastIndexOf('/');
  const directory = slash >= 0 ? path.slice(0, slash + 1) : '';
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  return `${directory}${addNumericSuffix(base, suffix)}`;
}

/** Sanitises and case-insensitively de-duplicates archive paths in order. */
export function uniqueZipPaths(paths: ReadonlyArray<string>): string[] {
  const used = new Set<string>();
  const result: string[] = [];

  for (const path of paths) {
    const base = sanitizeZipPath(path);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = addPathSuffix(base, suffix);
      suffix += 1;
    }
    used.add(candidate.toLowerCase());
    result.push(candidate);
  }

  return result;
}
