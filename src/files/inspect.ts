import { parseImageDimensions, type ImageDimensions } from './image/pipeline';

export interface FormatGuess {
  label: string;
  mime: string;
  source: 'extension' | 'magic' | 'text' | 'json';
}

export interface Inspection {
  name: string;
  extension: string;
  size: number;
  lastModified: number | null;
  lastModifiedIso: string | null;
  lastModifiedDisplay: string;
  extensionGuess: FormatGuess | null;
  magicGuess: FormatGuess | null;
  textGuess: FormatGuess | null;
  detectedGuess: FormatGuess | null;
  dimensions: ImageDimensions | null;
  hexPreview: string;
  hexPreviewByteCount: number;
  previewTruncated: boolean;
  disagree: boolean;
  note: string | null;
}

export const MAX_HEX_PREVIEW_BYTES = 32;
export const TEXT_SAMPLE_BYTES = 16 * 1024;

type ExtensionFormat = readonly [label: string, mime: string];

const EXTENSION_FORMATS: Readonly<Record<string, ExtensionFormat>> = {
  png: ['PNG image', 'image/png'],
  jpg: ['JPEG image', 'image/jpeg'],
  jpeg: ['JPEG image', 'image/jpeg'],
  jpe: ['JPEG image', 'image/jpeg'],
  jfif: ['JPEG image', 'image/jpeg'],
  gif: ['GIF image', 'image/gif'],
  webp: ['WebP image', 'image/webp'],
  svg: ['SVG image', 'image/svg+xml'],
  pdf: ['PDF document', 'application/pdf'],
  zip: ['ZIP archive', 'application/zip'],
  gz: ['GZIP archive', 'application/gzip'],
  gzip: ['GZIP archive', 'application/gzip'],
  tgz: ['GZIP archive', 'application/gzip'],
  sqlite: ['SQLite database', 'application/vnd.sqlite3'],
  sqlite3: ['SQLite database', 'application/vnd.sqlite3'],
  db: ['SQLite database', 'application/vnd.sqlite3'],
  elf: ['ELF binary', 'application/x-elf'],
  so: ['ELF shared library', 'application/x-elf'],
  exe: ['Windows PE executable', 'application/vnd.microsoft.portable-executable'],
  dll: ['Windows PE executable', 'application/vnd.microsoft.portable-executable'],
  macho: ['Mach-O binary', 'application/x-mach-binary'],
  dylib: ['Mach-O binary', 'application/x-mach-binary'],
  wav: ['WAV audio', 'audio/wav'],
  mp3: ['MP3 audio', 'audio/mpeg'],
  mp4: ['MP4 video', 'video/mp4'],
  m4v: ['MP4 video', 'video/mp4'],
  woff: ['WOFF font', 'font/woff'],
  woff2: ['WOFF2 font', 'font/woff2'],
  ttf: ['TrueType font', 'font/ttf'],
  otf: ['OpenType font', 'font/otf'],
  json: ['JSON document', 'application/json'],
  har: ['HAR archive', 'application/json'],
  map: ['Source Map', 'application/json'],
  txt: ['Plain text', 'text/plain'],
  text: ['Plain text', 'text/plain'],
  log: ['Plain text', 'text/plain'],
  md: ['Markdown', 'text/markdown'],
  markdown: ['Markdown', 'text/markdown'],
  html: ['HTML document', 'text/html'],
  htm: ['HTML document', 'text/html'],
  css: ['CSS stylesheet', 'text/css'],
  js: ['JavaScript', 'text/javascript'],
  mjs: ['JavaScript', 'text/javascript'],
  cjs: ['JavaScript', 'text/javascript'],
  jsx: ['JavaScript', 'text/javascript'],
  ts: ['TypeScript', 'text/x-typescript'],
  tsx: ['TypeScript', 'text/x-typescript'],
  xml: ['XML document', 'application/xml'],
  csv: ['CSV text', 'text/csv'],
  yaml: ['YAML', 'application/yaml'],
  yml: ['YAML', 'application/yaml'],
  toml: ['TOML', 'application/toml'],
  sh: ['Shell script', 'text/x-shellscript'],
  bash: ['Shell script', 'text/x-shellscript'],
  zsh: ['Shell script', 'text/x-shellscript'],
  py: ['Python source', 'text/x-python'],
  c: ['C source', 'text/x-c'],
  h: ['C source', 'text/x-c'],
  cpp: ['C++ source', 'text/x-c++'],
  cc: ['C++ source', 'text/x-c++'],
  cxx: ['C++ source', 'text/x-c++'],
  hpp: ['C++ source', 'text/x-c++'],
  rs: ['Rust source', 'text/x-rust'],
  go: ['Go source', 'text/x-go'],
  java: ['Java source', 'text/x-java'],
  rb: ['Ruby source', 'text/x-ruby'],
  php: ['PHP source', 'text/x-php'],
};

const PNG_MAGIC: FormatGuess = {
  label: 'PNG image',
  mime: 'image/png',
  source: 'magic',
};
const JPEG_MAGIC: FormatGuess = {
  label: 'JPEG image',
  mime: 'image/jpeg',
  source: 'magic',
};
const GIF_MAGIC: FormatGuess = {
  label: 'GIF image',
  mime: 'image/gif',
  source: 'magic',
};
const WEBP_MAGIC: FormatGuess = {
  label: 'WebP image',
  mime: 'image/webp',
  source: 'magic',
};
const WAV_MAGIC: FormatGuess = {
  label: 'WAV audio',
  mime: 'audio/wav',
  source: 'magic',
};
const PDF_MAGIC: FormatGuess = {
  label: 'PDF document',
  mime: 'application/pdf',
  source: 'magic',
};
const ZIP_MAGIC: FormatGuess = {
  label: 'ZIP archive',
  mime: 'application/zip',
  source: 'magic',
};
const GZIP_MAGIC: FormatGuess = {
  label: 'GZIP archive',
  mime: 'application/gzip',
  source: 'magic',
};
const SQLITE_MAGIC: FormatGuess = {
  label: 'SQLite database',
  mime: 'application/vnd.sqlite3',
  source: 'magic',
};
const ELF_MAGIC: FormatGuess = {
  label: 'ELF binary',
  mime: 'application/x-elf',
  source: 'magic',
};
const PE_MAGIC: FormatGuess = {
  label: 'Windows PE executable',
  mime: 'application/vnd.microsoft.portable-executable',
  source: 'magic',
};
const MACHO_MAGIC: FormatGuess = {
  label: 'Mach-O binary',
  mime: 'application/x-mach-binary',
  source: 'magic',
};
const MP3_MAGIC: FormatGuess = {
  label: 'MP3 audio',
  mime: 'audio/mpeg',
  source: 'magic',
};
const MP4_MAGIC: FormatGuess = {
  label: 'MP4 video',
  mime: 'video/mp4',
  source: 'magic',
};
const WOFF_MAGIC: FormatGuess = {
  label: 'WOFF font',
  mime: 'font/woff',
  source: 'magic',
};
const WOFF2_MAGIC: FormatGuess = {
  label: 'WOFF2 font',
  mime: 'font/woff2',
  source: 'magic',
};
const TTF_MAGIC: FormatGuess = {
  label: 'TrueType font',
  mime: 'font/ttf',
  source: 'magic',
};
const OTF_MAGIC: FormatGuess = {
  label: 'OpenType font',
  mime: 'font/otf',
  source: 'magic',
};

const SVG_TEXT: FormatGuess = {
  label: 'SVG image',
  mime: 'image/svg+xml',
  source: 'text',
};
const HTML_TEXT: FormatGuess = {
  label: 'HTML document',
  mime: 'text/html',
  source: 'text',
};
const XML_TEXT: FormatGuess = {
  label: 'XML document',
  mime: 'application/xml',
  source: 'text',
};
const CSV_TEXT: FormatGuess = {
  label: 'CSV text',
  mime: 'text/csv',
  source: 'text',
};
const PLAIN_TEXT: FormatGuess = {
  label: 'Plain text',
  mime: 'text/plain',
  source: 'text',
};
const JSON_LIKE_TEXT: FormatGuess = {
  label: 'JSON-like text',
  mime: 'application/json',
  source: 'text',
};
const JSON_TEXT: FormatGuess = {
  label: 'JSON document',
  mime: 'application/json',
  source: 'json',
};
const HAR_JSON: FormatGuess = {
  label: 'HAR archive',
  mime: 'application/json',
  source: 'json',
};
const SOURCE_MAP_JSON: FormatGuess = {
  label: 'Source Map',
  mime: 'application/json',
  source: 'json',
};

function startsWithBytes(
  bytes: Uint8Array,
  offset: number,
  expected: ReadonlyArray<number>,
): boolean {
  if (bytes.length < offset + expected.length) return false;
  for (let index = 0; index < expected.length; index += 1) {
    if (bytes[offset + index] !== expected[index]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, value: string): boolean {
  if (bytes.length < offset + value.length) return false;
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false;
  }
  return true;
}

function extensionOf(name: string): string {
  const lastSlash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  const base = name.slice(lastSlash + 1);
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

/** Looks up a common developer format from the file extension. */
export function guessFromExtension(name: string): FormatGuess | null {
  const extension = extensionOf(name);
  if (extension === '') return null;
  if (!Object.prototype.hasOwnProperty.call(EXTENSION_FORMATS, extension)) return null;
  const format = EXTENSION_FORMATS[extension];
  if (!format) return null;
  return { label: format[0], mime: format[1], source: 'extension' };
}

/** Identifies a file from its leading magic bytes. Never throws on short input. */
export function sniffMagic(bytes: Uint8Array): FormatGuess | null {
  if (bytes.length < 2) return null;

  if (startsWithBytes(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { ...PNG_MAGIC };
  }
  if (startsWithBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    return { ...JPEG_MAGIC };
  }
  if (asciiAt(bytes, 0, 'GIF87a') || asciiAt(bytes, 0, 'GIF89a')) {
    return { ...GIF_MAGIC };
  }
  if (asciiAt(bytes, 0, 'RIFF')) {
    if (asciiAt(bytes, 8, 'WEBP')) return { ...WEBP_MAGIC };
    if (asciiAt(bytes, 8, 'WAVE')) return { ...WAV_MAGIC };
  }
  if (asciiAt(bytes, 0, '%PDF-')) {
    return { ...PDF_MAGIC };
  }
  if (
    startsWithBytes(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, 0, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(bytes, 0, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return { ...ZIP_MAGIC };
  }
  if (startsWithBytes(bytes, 0, [0x1f, 0x8b, 0x08])) {
    return { ...GZIP_MAGIC };
  }
  if (startsWithBytes(bytes, 0, Array.from(new TextEncoder().encode('SQLite format 3\u0000')))) {
    return { ...SQLITE_MAGIC };
  }
  if (startsWithBytes(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) {
    return { ...ELF_MAGIC };
  }
  if (startsWithBytes(bytes, 0, [0x4d, 0x5a])) {
    return { ...PE_MAGIC };
  }
  if (
    startsWithBytes(bytes, 0, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, 0, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, 0, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, 0, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, 0, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return { ...MACHO_MAGIC };
  }
  if (asciiAt(bytes, 0, 'ID3')) {
    return { ...MP3_MAGIC };
  }
  // MPEG audio frame sync: 11 set bits.
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) {
    return { ...MP3_MAGIC };
  }
  if (asciiAt(bytes, 4, 'ftyp')) {
    return { ...MP4_MAGIC };
  }
  if (asciiAt(bytes, 0, 'wOFF')) {
    return { ...WOFF_MAGIC };
  }
  if (asciiAt(bytes, 0, 'wOF2')) {
    return { ...WOFF2_MAGIC };
  }
  if (startsWithBytes(bytes, 0, [0x00, 0x01, 0x00, 0x00])) {
    return { ...TTF_MAGIC };
  }
  if (asciiAt(bytes, 0, 'OTTO')) {
    return { ...OTF_MAGIC };
  }
  return null;
}

/**
 * Safely classifies JSON text as HAR, Source Map v3, generic JSON or null.
 * Content is only parsed as data and never executed.
 */
export function classifyJsonText(text: string): 'HAR' | 'Source Map' | 'JSON' | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    const log = record.log;
    if (typeof log === 'object' && log !== null && !Array.isArray(log)) {
      const entries = (log as Record<string, unknown>).entries;
      if (Array.isArray(entries)) return 'HAR';
    }
    if (record.version === 3 && Array.isArray(record.sources)) {
      return 'Source Map';
    }
  }
  return 'JSON';
}

function trimIncompleteUtf8Tail(sample: Uint8Array): Uint8Array {
  if (sample.length === 0) return sample;
  let continuation = 0;
  let cursor = sample.length - 1;
  while (
    cursor >= 0 &&
    continuation < 3 &&
    ((sample[cursor] ?? 0) & 0xc0) === 0x80
  ) {
    continuation += 1;
    cursor -= 1;
  }
  if (cursor < 0) return sample;
  const lead = sample[cursor] ?? 0;
  let expected = 1;
  if ((lead & 0x80) === 0) expected = 1;
  else if ((lead & 0xe0) === 0xc0) expected = 2;
  else if ((lead & 0xf0) === 0xe0) expected = 3;
  else if ((lead & 0xf8) === 0xf0) expected = 4;
  else return sample;
  if (1 + continuation < expected) {
    return sample.subarray(0, cursor);
  }
  return sample;
}

const HTML_START =
  /^(?:<!doctype\s+html\b|<(?:html|head|body|div|span|p|script|style|meta|title|link|table|main|header|footer|section|article)[\s>])/i;
const SVG_START =
  /^(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i;
const XML_START = /^<\?xml[\s?>]/i;
const TAG_START = /^<[a-zA-Z_][\w:.-]*(?:\s|\/?>)/;

function looksLikeCsv(text: string): boolean {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, 5);
  if (lines.length < 2) return false;
  const commaCounts = lines.map((line) => (line.match(/,/g) ?? []).length);
  const first = commaCounts[0] ?? 0;
  return first > 0 && commaCounts.every((count) => count === first);
}

/**
 * Sniffs a bounded leading sample as strict UTF-8 and classifies common text
 * families. Returns null for invalid UTF-8, binary bytes or empty input.
 */
export function sniffText(bytes: Uint8Array): FormatGuess | null {
  if (bytes.length === 0) return null;

  const truncated = bytes.length > TEXT_SAMPLE_BYTES;
  let sample = bytes.subarray(0, TEXT_SAMPLE_BYTES);
  if (truncated) sample = trimIncompleteUtf8Tail(sample);

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(sample);
  } catch {
    return null;
  }

  if (/[\u0000-\u0008\u000e-\u001f]/.test(decoded)) return null;

  const trimmed = decoded.replace(/^\uFEFF/, '').trimStart();
  if (trimmed === '') return { ...PLAIN_TEXT };

  const first = trimmed[0];
  if (first === '{' || first === '[') {
    if (truncated) return { ...JSON_LIKE_TEXT };
    const kind = classifyJsonText(trimmed);
    if (kind === 'HAR') return { ...HAR_JSON };
    if (kind === 'Source Map') return { ...SOURCE_MAP_JSON };
    if (kind === 'JSON') return { ...JSON_TEXT };
  }

  const head = trimmed.slice(0, 1024);
  if (SVG_START.test(head)) return { ...SVG_TEXT };
  if (HTML_START.test(head)) return { ...HTML_TEXT };
  if (XML_START.test(head) || TAG_START.test(head)) return { ...XML_TEXT };
  if (looksLikeCsv(trimmed)) return { ...CSV_TEXT };
  return { ...PLAIN_TEXT };
}

/** Formats a bounded leading hex preview as lowercase space-separated pairs. */
export function hexPreview(
  bytes: Uint8Array,
  limit: number = MAX_HEX_PREVIEW_BYTES,
): string {
  const safeLimit = Math.max(
    0,
    Math.min(bytes.length, Number.isFinite(limit) ? Math.trunc(limit) : 0),
  );
  const pairs: string[] = [];
  for (let index = 0; index < safeLimit; index += 1) {
    pairs.push((bytes[index] ?? 0).toString(16).padStart(2, '0'));
  }
  return pairs.join(' ');
}

function isTextLikeMime(mime: string): boolean {
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/yaml' ||
    mime === 'application/toml' ||
    mime === 'image/svg+xml'
  );
}

function conflictNote(
  extensionGuess: FormatGuess | null,
  detectedGuess: FormatGuess | null,
): string | null {
  if (!extensionGuess || !detectedGuess) return null;
  if (extensionGuess.mime === detectedGuess.mime) return null;

  const genericPlainText =
    detectedGuess.source === 'text' && detectedGuess.label === 'Plain text';
  if (genericPlainText && isTextLikeMime(extensionGuess.mime)) {
    return null;
  }

  return `Extension suggests ${extensionGuess.label}, but the file content looks like ${detectedGuess.label}.`;
}

function normalizeLastModified(value: number): {
  lastModified: number | null;
  lastModifiedIso: string | null;
  lastModifiedDisplay: string;
} {
  if (!Number.isFinite(value)) {
    return { lastModified: null, lastModifiedIso: null, lastModifiedDisplay: '—' };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { lastModified: null, lastModifiedIso: null, lastModifiedDisplay: '—' };
  }
  const display = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
  return {
    lastModified: value,
    lastModifiedIso: date.toISOString(),
    lastModifiedDisplay: display,
  };
}

/**
 * Aggregates extension, magic-byte, text/JSON, dimension and preview metadata
 * for one file. All work is purely local and never interprets content as code.
 */
export function inspectFile(
  fileName: string,
  bytes: Uint8Array,
  lastModified: number,
): Inspection {
  const extension = extensionOf(fileName);
  const extensionGuess = guessFromExtension(fileName);
  const magicGuess = sniffMagic(bytes);
  const textGuess = magicGuess === null ? sniffText(bytes) : null;
  const detectedGuess = magicGuess ?? textGuess;
  const note = conflictNote(extensionGuess, detectedGuess);
  const disagree = note !== null;

  let dimensions: ImageDimensions | null = null;
  if (detectedGuess && detectedGuess.mime.startsWith('image/')) {
    const parsed = parseImageDimensions(bytes);
    if (parsed) dimensions = { width: parsed.width, height: parsed.height };
  }

  const timestamp = normalizeLastModified(lastModified);
  const hexPreviewByteCount = Math.min(bytes.length, MAX_HEX_PREVIEW_BYTES);

  return {
    name: fileName,
    extension,
    size: bytes.length,
    ...timestamp,
    extensionGuess,
    magicGuess,
    textGuess,
    detectedGuess,
    dimensions,
    hexPreview: hexPreview(bytes, MAX_HEX_PREVIEW_BYTES),
    hexPreviewByteCount,
    previewTruncated: bytes.length > MAX_HEX_PREVIEW_BYTES,
    disagree,
    note,
  };
}
