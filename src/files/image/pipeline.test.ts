import { describe, expect, it } from 'vitest';
import {
  checkDecodedPixels,
  extensionForFormat,
  fitWithin,
  mimeForFormat,
  normalizeQuality,
  parseImageDimensions,
  resizeBy,
} from './pipeline';

function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x11,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
  ]);
}

function gif(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(13);
  bytes.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
  const view = new DataView(bytes.buffer);
  view.setUint16(6, width, true);
  view.setUint16(8, height, true);
  return bytes;
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.slice(start, end));
}

function webpVp8x(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46]);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set([0x56, 0x50, 0x38, 0x58], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 10, true);
  view.setUint32(24, width - 1, true);
  // Width and height are 24-bit little-endian values.
  view.setUint8(26, Math.floor((width - 1) / 0x10000));
  view.setUint8(27, (height - 1) & 0xff);
  view.setUint8(28, Math.floor((height - 1) / 0x100) & 0xff);
  view.setUint8(29, Math.floor((height - 1) / 0x10000));
  return bytes;
}

function webpVp8(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46]);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set([0x56, 0x50, 0x38, 0x20], 12);
  bytes.set([0x9d, 0x01, 0x2a], 23);
  const view = new DataView(bytes.buffer);
  view.setUint16(26, width, true);
  view.setUint16(28, height, true);
  return bytes;
}

function webpVp8l(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46]);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set([0x56, 0x50, 0x38, 0x4c], 12);
  bytes[20] = 0x2f;
  const packed = (width - 1) | ((height - 1) << 14);
  new DataView(bytes.buffer).setUint32(21, packed, true);
  return bytes;
}

const encoder = new TextEncoder();

describe('parseImageDimensions', () => {
  it('reads PNG headers', () => {
    expect(parseImageDimensions(png(640, 480))).toEqual({
      width: 640,
      height: 480,
      kind: 'png',
    });
  });

  it('reads JPEG SOF headers', () => {
    expect(parseImageDimensions(jpeg(1024, 768))).toEqual({
      width: 1024,
      height: 768,
      kind: 'jpeg',
    });
  });

  it('reads GIF headers', () => {
    expect(parseImageDimensions(gif(32, 16))).toEqual({ width: 32, height: 16, kind: 'gif' });
  });

  it('reads WebP VP8X, VP8 and VP8L headers', () => {
    expect(parseImageDimensions(webpVp8x(800, 600))).toEqual({
      width: 800,
      height: 600,
      kind: 'webp',
    });
    expect(parseImageDimensions(webpVp8(320, 240))).toEqual({
      width: 320,
      height: 240,
      kind: 'webp',
    });
    expect(parseImageDimensions(webpVp8l(48, 48))).toEqual({
      width: 48,
      height: 48,
      kind: 'webp',
    });
  });

  it('reads SVG width, height and viewBox fallbacks', () => {
    expect(
      parseImageDimensions(
        encoder.encode('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16"></svg>'),
      ),
    ).toEqual({ width: 24, height: 16, kind: 'svg' });

    expect(
      parseImageDimensions(
        encoder.encode('<svg viewBox="0 0 300 150"><rect width="10" height="10"/></svg>'),
      ),
    ).toEqual({ width: 300, height: 150, kind: 'svg' });

    expect(
      parseImageDimensions(
        encoder.encode('<svg width="64" viewBox="0 0 32 16"></svg>'),
      ),
    ).toEqual({ width: 64, height: 32, kind: 'svg' });
  });

  it('returns null for unknown, truncated and zero-dimension data', () => {
    expect(parseImageDimensions(new Uint8Array())).toBeNull();
    expect(parseImageDimensions(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(parseImageDimensions(png(0, 0))).toBeNull();
    expect(parseImageDimensions(jpeg(0, 100))).toBeNull();
    expect(parseImageDimensions(encoder.encode('<svg></svg>'))).toBeNull();
    expect(ascii(png(1, 1), 0, 4)).toBe('\x89PNG');
  });
});

describe('format helpers', () => {
  it('maps output formats to MIME types and extensions', () => {
    expect(mimeForFormat('png')).toBe('image/png');
    expect(mimeForFormat('jpeg')).toBe('image/jpeg');
    expect(mimeForFormat('webp')).toBe('image/webp');
    expect(extensionForFormat('png')).toBe('.png');
    expect(extensionForFormat('jpeg')).toBe('.jpg');
    expect(extensionForFormat('webp')).toBe('.webp');
  });

  it('clamps quality and defaults non-finite values', () => {
    expect(normalizeQuality(0.5)).toBe(0.5);
    expect(normalizeQuality(2)).toBe(1);
    expect(normalizeQuality(-1)).toBe(0);
    expect(normalizeQuality(Number.NaN)).toBe(0.82);
    expect(normalizeQuality(Number.POSITIVE_INFINITY)).toBe(0.82);
  });
});

describe('fitWithin', () => {
  it('returns the original size when no maxima are given', () => {
    expect(fitWithin(1000, 500)).toEqual({ width: 1000, height: 500 });
    expect(fitWithin(1000, 500, 0, -4)).toEqual({ width: 1000, height: 500 });
  });

  it('fits within a width, height or box while preserving aspect', () => {
    expect(fitWithin(1000, 500, 300)).toEqual({ width: 300, height: 150 });
    expect(fitWithin(1000, 500, undefined, 250)).toEqual({ width: 500, height: 250 });
    expect(fitWithin(1000, 500, 300, 300)).toEqual({ width: 300, height: 150 });
    expect(fitWithin(1000, 500, 400, 150)).toEqual({ width: 300, height: 150 });
  });

  it('can enlarge unless noEnlarge is set', () => {
    expect(fitWithin(1000, 500, 2000, 2000, false)).toEqual({ width: 2000, height: 1000 });
    expect(fitWithin(1000, 500, 2000, 2000, true)).toEqual({ width: 1000, height: 500 });
  });

  it('rounds and never returns a zero dimension', () => {
    expect(fitWithin(3, 1, 1)).toEqual({ width: 1, height: 1 });
    expect(fitWithin(1000, 3, 10)).toEqual({ width: 10, height: 1 });
  });
});

describe('resizeBy', () => {
  it('resizes by explicit dimensions with and without aspect lock', () => {
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', width: 120, height: 120, lockAspect: true }, false),
    ).toEqual({ ok: true, width: 120, height: 60 });
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', width: 120, height: 120, lockAspect: false }, false),
    ).toEqual({ ok: true, width: 120, height: 120 });
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', width: 300, lockAspect: true }, false),
    ).toEqual({ ok: true, width: 300, height: 150 });
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', height: 250, lockAspect: true }, false),
    ).toEqual({ ok: true, width: 500, height: 250 });
  });

  it('resizes by percentage and scale', () => {
    expect(resizeBy(1000, 500, { kind: 'percent', percent: 50 }, false)).toEqual({
      ok: true,
      width: 500,
      height: 250,
    });
    expect(resizeBy(1000, 500, { kind: 'scale', scale: 2 }, false)).toEqual({
      ok: true,
      width: 2000,
      height: 1000,
    });
    expect(resizeBy(1000, 500, { kind: 'scale', scale: 1.5 }, false)).toEqual({
      ok: true,
      width: 1500,
      height: 750,
    });
  });

  it('applies no-enlargement to every mode', () => {
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', width: 2000, height: 1000, lockAspect: true }, true),
    ).toEqual({ ok: true, width: 1000, height: 500 });
    expect(
      resizeBy(1000, 500, { kind: 'dimensions', width: 2000, height: 1000, lockAspect: false }, true),
    ).toEqual({ ok: true, width: 1000, height: 500 });
    expect(resizeBy(1000, 500, { kind: 'percent', percent: 150 }, true)).toEqual({
      ok: true,
      width: 1000,
      height: 500,
    });
    expect(resizeBy(1000, 500, { kind: 'scale', scale: 3 }, true)).toEqual({
      ok: true,
      width: 1000,
      height: 500,
    });
  });

  it('clamps the output to at least one pixel', () => {
    expect(resizeBy(10, 10, { kind: 'percent', percent: 1 }, false)).toEqual({
      ok: true,
      width: 1,
      height: 1,
    });
  });

  it('rejects invalid modes and dimensions without throwing', () => {
    const invalid = [
      resizeBy(1000, 500, { kind: 'dimensions', lockAspect: true }, false),
      resizeBy(1000, 500, { kind: 'dimensions', width: 0, lockAspect: true }, false),
      resizeBy(1000, 500, { kind: 'dimensions', width: Number.NaN, lockAspect: true }, false),
      resizeBy(1000, 500, { kind: 'percent', percent: 0 }, false),
      resizeBy(1000, 500, { kind: 'percent', percent: -5 }, false),
      resizeBy(1000, 500, { kind: 'percent', percent: Number.NaN }, false),
      resizeBy(1000, 500, { kind: 'scale', scale: 0 }, false),
      resizeBy(1000, 500, { kind: 'scale', scale: -1 }, false),
      resizeBy(0, 500, { kind: 'percent', percent: 50 }, false),
    ];

    for (const result of invalid) {
      expect(result.ok).toBe(false);
    }
  });
});

describe('checkDecodedPixels', () => {
  it('reuses the shared 50 megapixel guard', () => {
    expect(checkDecodedPixels(5_000, 10_000)).toEqual({ ok: true });
    expect(checkDecodedPixels(5_001, 10_000).ok).toBe(false);
    expect(checkDecodedPixels(0, 10).ok).toBe(false);
  });
});
