import { checkPixels, type GuardResult } from '../guards';

export type ImageOutputFormat = 'png' | 'jpeg' | 'webp';
export type ImageOperation = 'keep' | 'resize' | 'max';

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ParsedImageDimensions extends ImageDimensions {
  kind: 'png' | 'jpeg' | 'gif' | 'webp' | 'svg';
}

export const DEFAULT_QUALITY = 0.82;

export function mimeForFormat(format: ImageOutputFormat): string {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export function extensionForFormat(format: ImageOutputFormat): string {
  if (format === 'jpeg') return '.jpg';
  if (format === 'webp') return '.webp';
  return '.png';
}

/** Clamps quality to 0–1; non-finite values fall back to 0.82. */
export function normalizeQuality(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY;
  return Math.min(1, Math.max(0, value));
}

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let value = '';
  for (let index = start; index < end; index += 1) value += String.fromCharCode(bytes[index]);
  return value;
}

function readUint16LE(bytes: Uint8Array, offset: number): number | null {
  if (offset + 2 > bytes.length) return null;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number | null {
  if (offset + 3 > bytes.length) return null;
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function dimensions(
  width: number,
  height: number,
  kind: ParsedImageDimensions['kind'],
): ParsedImageDimensions | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height, kind };
}

function parsePng(bytes: Uint8Array): ParsedImageDimensions | null {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (signature.some((byte, index) => bytes[index] !== byte)) return null;
  if (readAscii(bytes, 12, 16) !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return dimensions(view.getUint32(16), view.getUint32(20), 'png');
}

function isStartOfFrame(marker: number): boolean {
  return (
    marker === 0xc0 ||
    marker === 0xc1 ||
    marker === 0xc2 ||
    marker === 0xc3 ||
    marker === 0xc5 ||
    marker === 0xc6 ||
    marker === 0xc7 ||
    marker === 0xc9 ||
    marker === 0xca ||
    marker === 0xcb ||
    marker === 0xcd ||
    marker === 0xce ||
    marker === 0xcf
  );
}

function parseJpeg(bytes: Uint8Array): ParsedImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;

  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 4 > bytes.length) break;

    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) break;
    if (isStartOfFrame(marker)) {
      if (offset + 9 > bytes.length) return null;
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return dimensions(width, height, 'jpeg');
    }
    offset += 2 + length;
  }
  return null;
}

function parseGif(bytes: Uint8Array): ParsedImageDimensions | null {
  if (bytes.length < 10) return null;
  const header = readAscii(bytes, 0, 6);
  if (header !== 'GIF87a' && header !== 'GIF89a') return null;
  const width = readUint16LE(bytes, 6);
  const height = readUint16LE(bytes, 8);
  if (width === null || height === null) return null;
  return dimensions(width, height, 'gif');
}

function parseWebp(bytes: Uint8Array): ParsedImageDimensions | null {
  if (bytes.length < 20) return null;
  if (readAscii(bytes, 0, 4) !== 'RIFF' || readAscii(bytes, 8, 12) !== 'WEBP') return null;
  const chunk = readAscii(bytes, 12, 16);

  if (chunk === 'VP8X') {
    if (bytes.length < 30) return null;
    const width = (readUint24LE(bytes, 24) ?? 0) + 1;
    const height = (readUint24LE(bytes, 27) ?? 0) + 1;
    return dimensions(width, height, 'webp');
  }

  if (chunk === 'VP8 ') {
    if (bytes.length < 30) return null;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = readUint16LE(bytes, 26);
    const height = readUint16LE(bytes, 28);
    if (width === null || height === null) return null;
    return dimensions(width & 0x3fff, height & 0x3fff, 'webp');
  }

  if (chunk === 'VP8L') {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const packed =
      bytes[21] | (bytes[22] << 8) | (bytes[23] << 16) | (bytes[24] << 24);
    const width = (packed & 0x3fff) + 1;
    const height = ((packed >>> 14) & 0x3fff) + 1;
    return dimensions(width, height, 'webp');
  }

  return null;
}

function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(value);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseViewBox(value: string | undefined): ImageDimensions | null {
  if (!value) return null;
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null;
  if (parts[2] <= 0 || parts[3] <= 0) return null;
  return { width: parts[2], height: parts[3] };
}

function parseSvg(bytes: Uint8Array): ParsedImageDimensions | null {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 64 * 1024));
  } catch {
    return null;
  }
  const svgMatch = /<svg\b([^>]*)>/i.exec(text);
  if (!svgMatch) return null;

  const attributes = new Map<string, string>();
  const attributePattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attributePattern.exec(svgMatch[1])) !== null) {
    attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? '');
  }

  const viewBox = parseViewBox(attributes.get('viewbox'));
  const width = parseLength(attributes.get('width'));
  const height = parseLength(attributes.get('height'));

  if (width !== null && height !== null) return dimensions(width, height, 'svg');
  if (width !== null && viewBox) {
    return dimensions(width, (width * viewBox.height) / viewBox.width, 'svg');
  }
  if (height !== null && viewBox) {
    return dimensions((height * viewBox.width) / viewBox.height, height, 'svg');
  }
  if (viewBox) return dimensions(viewBox.width, viewBox.height, 'svg');
  return null;
}

/** Lightweight header parsing for PNG, JPEG, GIF, WebP and SVG dimensions. */
export function parseImageDimensions(bytes: Uint8Array): ParsedImageDimensions | null {
  if (bytes.length === 0) return null;

  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
    return parsePng(bytes);
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return parseJpeg(bytes);
  if (bytes.length >= 6) {
    const header = readAscii(bytes, 0, 6);
    if (header === 'GIF87a' || header === 'GIF89a') return parseGif(bytes);
    if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 12) === 'WEBP') {
      return parseWebp(bytes);
    }
  }
  const textStart = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 64));
  if (/<svg\b/i.test(textStart)) return parseSvg(bytes);
  return null;
}

/** Fits dimensions inside a box, preserving aspect, with an optional no-enlarge cap. */
export function fitWithin(
  width: number,
  height: number,
  maxWidth?: number,
  maxHeight?: number,
  noEnlarge = false,
): ImageDimensions {
  const sourceWidth = Math.max(1, width);
  const sourceHeight = Math.max(1, height);
  const validWidth =
    Number.isFinite(maxWidth) && maxWidth !== undefined && maxWidth > 0 ? maxWidth : null;
  const validHeight =
    Number.isFinite(maxHeight) && maxHeight !== undefined && maxHeight > 0 ? maxHeight : null;

  if (validWidth === null && validHeight === null) {
    return { width: sourceWidth, height: sourceHeight };
  }

  let scale = Number.POSITIVE_INFINITY;
  if (validWidth !== null) scale = Math.min(scale, validWidth / sourceWidth);
  if (validHeight !== null) scale = Math.min(scale, validHeight / sourceHeight);
  if (noEnlarge) scale = Math.min(scale, 1);
  if (!Number.isFinite(scale) || scale <= 0) {
    return { width: sourceWidth, height: sourceHeight };
  }

  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

export type ResizeMode =
  | { kind: 'dimensions'; width?: number; height?: number; lockAspect: boolean }
  | { kind: 'percent'; percent: number }
  | { kind: 'scale'; scale: number };

export type ResizePlan =
  | { ok: true; width: number; height: number }
  | { ok: false; error: { message: string } };

function invalid(message: string): ResizePlan {
  return { ok: false, error: { message } };
}

function validPositive(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

function clampOutput(width: number, height: number): ImageDimensions {
  return {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  };
}

/** Plans a resize operation. Invalid input returns a specific error. */
export function resizeBy(
  width: number,
  height: number,
  mode: ResizeMode,
  noEnlarge: boolean,
): ResizePlan {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return invalid('The source image has invalid dimensions.');
  }

  if (mode.kind === 'dimensions') {
    const targetWidth = mode.width;
    const targetHeight = mode.height;
    if (!validPositive(targetWidth) && !validPositive(targetHeight)) {
      return invalid('Enter a width or height greater than zero.');
    }
    if (targetWidth !== undefined && !validPositive(targetWidth)) {
      return invalid('Width must be a positive number.');
    }
    if (targetHeight !== undefined && !validPositive(targetHeight)) {
      return invalid('Height must be a positive number.');
    }

    let plan: ImageDimensions;
    if (validPositive(targetWidth) && validPositive(targetHeight)) {
      plan = mode.lockAspect
        ? fitWithin(width, height, targetWidth, targetHeight, noEnlarge)
        : clampOutput(targetWidth, targetHeight);
    } else if (validPositive(targetWidth)) {
      const scale = targetWidth / width;
      plan = clampOutput(targetWidth, height * scale);
    } else if (validPositive(targetHeight)) {
      const scale = targetHeight / height;
      plan = clampOutput(width * scale, targetHeight);
    } else {
      return invalid('Enter a width or height greater than zero.');
    }

    if (noEnlarge) {
      plan = {
        width: Math.min(plan.width, Math.round(width)),
        height: Math.min(plan.height, Math.round(height)),
      };
    }
    return { ok: true, ...plan };
  }

  const requestedScale = mode.kind === 'percent' ? mode.percent / 100 : mode.scale;
  if (!Number.isFinite(requestedScale) || requestedScale <= 0) {
    return invalid(
      mode.kind === 'percent'
        ? 'Percentage must be a positive number.'
        : 'Scale must be a positive number.',
    );
  }
  const scale = noEnlarge ? Math.min(requestedScale, 1) : requestedScale;
  return { ok: true, ...clampOutput(width * scale, height * scale) };
}

/** Applies the shared decoded-pixel guard. */
export function checkDecodedPixels(width: number, height: number): GuardResult {
  return checkPixels(width, height);
}
