import { describe, expect, it } from 'vitest';
import {
  compressionJob,
  conversionJob,
  formatForFile,
  outputFilename,
  resolveOutputFormat,
  resizerJob,
  sourceMayHaveAlpha,
  type CompressionOptions,
  type ConversionOptions,
  type ResizerOptions,
} from './imageBatch';

const baseOptions: CompressionOptions = { format: 'keep', quality: 82 };

describe('formatForFile', () => {
  it('maps PNG, JPEG and WebP MIME types', () => {
    expect(formatForFile({ name: 'a.bin', type: 'image/png' })).toBe('png');
    expect(formatForFile({ name: 'a.bin', type: 'image/jpeg' })).toBe('jpeg');
    expect(formatForFile({ name: 'a.bin', type: 'image/jpg' })).toBe('jpeg');
    expect(formatForFile({ name: 'a.bin', type: 'image/webp' })).toBe('webp');
  });

  it('falls back to extensions when no MIME type is present', () => {
    expect(formatForFile({ name: 'icon.PNG', type: '' })).toBe('png');
    expect(formatForFile({ name: 'photo.JPG', type: '' })).toBe('jpeg');
    expect(formatForFile({ name: 'photo.jpeg', type: '' })).toBe('jpeg');
    expect(formatForFile({ name: 'shot.webp', type: '' })).toBe('webp');
  });

  it('rejects other formats and trusts an explicit unsupported MIME type', () => {
    expect(formatForFile({ name: 'anim.gif', type: 'image/gif' })).toBeNull();
    expect(formatForFile({ name: 'vector.svg', type: 'image/svg+xml' })).toBeNull();
    expect(formatForFile({ name: 'renamed.png', type: 'image/gif' })).toBeNull();
    expect(formatForFile({ name: 'no-extension', type: '' })).toBeNull();
  });
});

describe('resolveOutputFormat', () => {
  it('keeps supported source formats', () => {
    expect(resolveOutputFormat('png', 'keep')).toEqual({ ok: true, format: 'png' });
    expect(resolveOutputFormat('jpeg', 'keep')).toEqual({ ok: true, format: 'jpeg' });
    expect(resolveOutputFormat('webp', 'keep')).toEqual({ ok: true, format: 'webp' });
  });

  it('rejects keeping unsupported or unknown source formats', () => {
    for (const source of ['gif', 'svg', 'unknown'] as const) {
      const result = resolveOutputFormat(source, 'keep');
      expect(result.ok).toBe(false);
    }
  });

  it('honours an explicit target format regardless of source', () => {
    expect(resolveOutputFormat('gif', 'png')).toEqual({ ok: true, format: 'png' });
    expect(resolveOutputFormat('unknown', 'jpeg')).toEqual({ ok: true, format: 'jpeg' });
    expect(resolveOutputFormat('svg', 'webp')).toEqual({ ok: true, format: 'webp' });
  });

  it('rejects unknown requested formats at runtime', () => {
    const result = resolveOutputFormat('png', 'avif' as never);
    expect(result.ok).toBe(false);
  });
});

describe('compressionJob', () => {
  it('preserves dimensions and keeps the source format by default', () => {
    const result = compressionJob(
      { name: 'photo.png', kind: 'png', width: 1200, height: 800 },
      baseOptions,
    );

    expect(result).toEqual({
      ok: true,
      plan: {
        format: 'png',
        width: 1200,
        height: 800,
        quality: 0.82,
      },
    });
  });

  it('converts format and clamps quality to the 0–1 range', () => {
    const converted = compressionJob(
      { name: 'photo.png', kind: 'png', width: 100, height: 100 },
      { format: 'webp', quality: 55 },
    );
    expect(converted).toEqual({
      ok: true,
      plan: { format: 'webp', width: 100, height: 100, quality: 0.55 },
    });

    for (const [quality, expected] of [
      [150, 1],
      [-20, 0],
      [Number.NaN, 0.82],
    ] as const) {
      const result = compressionJob(
        { name: 'photo.png', kind: 'png', width: 10, height: 10 },
        { format: 'jpeg', quality },
      );
      expect(result.ok && result.plan.quality).toBe(expected);
    }
  });

  it('fits within maximum dimensions without enlarging', () => {
    const fit = compressionJob(
      { name: 'wide.png', kind: 'png', width: 1000, height: 500 },
      { ...baseOptions, maxWidth: 300, maxHeight: 300 },
    );
    expect(fit).toEqual({
      ok: true,
      plan: { format: 'png', width: 300, height: 150, quality: 0.82 },
    });

    const capped = compressionJob(
      { name: 'small.png', kind: 'png', width: 100, height: 80 },
      { ...baseOptions, maxWidth: 500, maxHeight: 500 },
    );
    expect(capped).toEqual({
      ok: true,
      plan: { format: 'png', width: 100, height: 80, quality: 0.82 },
    });
  });

  it('accepts a single maximum dimension', () => {
    const byWidth = compressionJob(
      { name: 'wide.png', kind: 'png', width: 1000, height: 500 },
      { ...baseOptions, maxWidth: 250 },
    );
    expect(byWidth.ok && byWidth.plan).toMatchObject({ width: 250, height: 125 });

    const byHeight = compressionJob(
      { name: 'wide.png', kind: 'png', width: 1000, height: 500 },
      { ...baseOptions, maxHeight: 100 },
    );
    expect(byHeight.ok && byHeight.plan).toMatchObject({ width: 200, height: 100 });
  });

  it('only passes a trimmed background when producing JPEG', () => {
    const jpeg = compressionJob(
      { name: 'photo.png', kind: 'png', width: 10, height: 10 },
      { ...baseOptions, format: 'jpeg', background: ' #123456 ' },
    );
    expect(jpeg.ok && jpeg.plan.background).toBe('#123456');

    const png = compressionJob(
      { name: 'photo.png', kind: 'png', width: 10, height: 10 },
      { ...baseOptions, format: 'png', background: '#123456' },
    );
    expect(png.ok && png.plan.background).toBeUndefined();
  });

  it('rejects invalid maximum dimensions, source dimensions and unsupported keeps', () => {
    const entry = { name: 'photo.png', kind: 'png' as const, width: 100, height: 100 };
    for (const maxWidth of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(compressionJob(entry, { ...baseOptions, maxWidth }).ok).toBe(false);
    }
    expect(compressionJob(entry, { ...baseOptions, maxHeight: 0 }).ok).toBe(false);
    expect(
      compressionJob({ ...entry, width: 0 }, baseOptions).ok,
    ).toBe(false);
    expect(
      compressionJob({ ...entry, kind: 'gif' }, baseOptions).ok,
    ).toBe(false);
  });
});

describe('outputFilename', () => {
  it('changes the extension to match the output format', () => {
    expect(outputFilename('photo.png', 'jpeg', new Set())).toBe('photo.jpg');
    expect(outputFilename('photo.jpeg', 'webp', new Set())).toBe('photo.webp');
    expect(outputFilename('archive.tar.png', 'jpeg', new Set())).toBe('archive.tar.jpg');
  });

  it('sanitises traversal and separates duplicate names', () => {
    const used = new Set<string>();
    expect(outputFilename('../../secret.png', 'webp', used)).toBe('secret.webp');
    expect(outputFilename('photo.png', 'jpeg', used)).toBe('photo.jpg');
    expect(outputFilename('photo.png', 'jpeg', used)).toBe('photo-2.jpg');
    expect(outputFilename('photo.png', 'jpeg', used)).toBe('photo-3.jpg');
  });

  it('de-duplicates case-insensitively', () => {
    const used = new Set<string>();
    expect(outputFilename('Photo.png', 'png', used)).toBe('Photo.png');
    expect(outputFilename('photo.png', 'png', used)).toBe('photo-2.png');
  });
});

function pngHeader(colorType: number, paletteTransparency = false): Uint8Array {
  const bytes = new Uint8Array(paletteTransparency ? 45 : 33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0, 0, 0, 13], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 17);
  view.setUint32(20, 11);
  bytes[24] = 8;
  bytes[25] = colorType;
  if (paletteTransparency) {
    bytes.set([0, 0, 0, 0], 33);
    bytes.set([0x74, 0x52, 0x4e, 0x53], 37);
  }
  return bytes;
}

function webpHeader(chunk: string, flagsOrPacked = 0): Uint8Array {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8);
  bytes.set([...chunk].map((char) => char.charCodeAt(0)), 12);
  if (chunk === 'VP8X') {
    bytes.set([10, 0, 0, 0], 16);
    bytes[20] = flagsOrPacked;
    bytes.set([16, 0, 0], 24);
    bytes.set([10, 0, 0], 27);
  } else if (chunk === 'VP8L') {
    bytes.set([5, 0, 0, 0], 16);
    bytes[20] = 0x2f;
    new DataView(bytes.buffer).setUint32(21, flagsOrPacked, true);
  }
  return bytes;
}

describe('sourceMayHaveAlpha', () => {
  it('detects PNG alpha colour types and palette transparency', () => {
    expect(sourceMayHaveAlpha(pngHeader(6))).toBe(true);
    expect(sourceMayHaveAlpha(pngHeader(4))).toBe(true);
    expect(sourceMayHaveAlpha(pngHeader(3, true))).toBe(true);
    expect(sourceMayHaveAlpha(pngHeader(3))).toBe(false);
    expect(sourceMayHaveAlpha(pngHeader(2))).toBe(false);
    expect(sourceMayHaveAlpha(pngHeader(0))).toBe(false);
  });

  it('detects WebP extended and lossless alpha flags', () => {
    expect(sourceMayHaveAlpha(webpHeader('VP8X', 0x10))).toBe(true);
    expect(sourceMayHaveAlpha(webpHeader('VP8X', 0x02))).toBe(false);
    expect(sourceMayHaveAlpha(webpHeader('VP8L', 1 << 28))).toBe(true);
    expect(sourceMayHaveAlpha(webpHeader('VP8L', 0))).toBe(false);
    expect(sourceMayHaveAlpha(webpHeader('VP8 '))).toBe(false);
  });

  it('treats JPEG and malformed headers as opaque', () => {
    expect(sourceMayHaveAlpha(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(false);
    expect(sourceMayHaveAlpha(new Uint8Array())).toBe(false);
    expect(sourceMayHaveAlpha(pngHeader(6).subarray(0, 20))).toBe(false);
  });
});

describe('conversionJob', () => {
  const options: ConversionOptions = {
    format: 'jpeg',
    quality: 82,
    background: '#ffffff',
  };

  it('preserves dimensions while changing format, MIME-driving extension and quality', () => {
    expect(
      conversionJob(
        {
          name: 'photo.png',
          kind: 'png',
          width: 640,
          height: 480,
          mayHaveAlpha: true,
        },
        { ...options, format: 'webp', quality: 55 },
      ),
    ).toEqual({
      ok: true,
      plan: { format: 'webp', width: 640, height: 480, quality: 0.55 },
    });
  });

  it('clamps quality and defaults non-finite quality', () => {
    const entry = {
      name: 'photo.jpg',
      kind: 'jpeg' as const,
      width: 10,
      height: 10,
      mayHaveAlpha: false,
    };
    expect(conversionJob(entry, { ...options, quality: 150 })).toMatchObject({
      ok: true,
      plan: { quality: 1 },
    });
    expect(conversionJob(entry, { ...options, quality: -5 })).toMatchObject({
      ok: true,
      plan: { quality: 0 },
    });
    expect(
      conversionJob(entry, { ...options, quality: Number.NaN }),
    ).toMatchObject({ ok: true, plan: { quality: 0.82 } });
  });

  it('only applies a background when flattening transparent sources to JPEG', () => {
    const transparent = {
      name: 'icon.png',
      kind: 'png' as const,
      width: 32,
      height: 32,
      mayHaveAlpha: true,
    };
    const opaque = { ...transparent, name: 'photo.png', mayHaveAlpha: false };

    expect(conversionJob(transparent, options)).toMatchObject({
      ok: true,
      plan: { format: 'jpeg', background: '#ffffff' },
    });

    const opaqueJpeg = conversionJob(opaque, options);
    expect(opaqueJpeg.ok && opaqueJpeg.plan.background).toBeUndefined();

    const transparentPng = conversionJob(transparent, { ...options, format: 'png' });
    expect(transparentPng).toMatchObject({ ok: true, plan: { format: 'png' } });
    expect(transparentPng.ok && transparentPng.plan.background).toBeUndefined();

    const transparentWebp = conversionJob(transparent, {
      ...options,
      format: 'webp',
    });
    expect(transparentWebp.ok && transparentWebp.plan.background).toBeUndefined();
  });

  it('rejects invalid source dimensions and unknown target formats', () => {
    const entry = {
      name: 'photo.png',
      kind: 'png' as const,
      width: 0,
      height: 10,
      mayHaveAlpha: false,
    };
    expect(conversionJob(entry, options).ok).toBe(false);
    expect(
      conversionJob({ ...entry, width: 10 }, { ...options, format: 'avif' as never }).ok,
    ).toBe(false);
  });
});

describe('resizerJob', () => {
  const entry = {
    name: 'photo.png',
    kind: 'png' as const,
    width: 1000,
    height: 500,
    mayHaveAlpha: true,
  };
  const baseOptions: ResizerOptions = {
    mode: { kind: 'dimensions', width: 300, height: 300, lockAspect: true },
    noEnlarge: false,
    format: 'keep',
    quality: 82,
    background: '#ffffff',
  };

  it('resizes by dimensions with aspect lock, unlocked dimensions and a single side', () => {
    expect(resizerJob(entry, baseOptions)).toEqual({
      ok: true,
      plan: { format: 'png', width: 300, height: 150, quality: 0.82 },
    });
    expect(
      resizerJob(entry, {
        ...baseOptions,
        mode: { kind: 'dimensions', width: 120, height: 120, lockAspect: false },
      }),
    ).toMatchObject({ ok: true, plan: { width: 120, height: 120 } });
    expect(
      resizerJob(entry, {
        ...baseOptions,
        mode: { kind: 'dimensions', width: 250, lockAspect: true },
      }),
    ).toMatchObject({ ok: true, plan: { width: 250, height: 125 } });
    expect(
      resizerJob(entry, {
        ...baseOptions,
        mode: { kind: 'dimensions', height: 100, lockAspect: false },
      }),
    ).toMatchObject({ ok: true, plan: { width: 200, height: 100 } });
  });

  it('resizes by percentage and density scale', () => {
    expect(
      resizerJob(entry, { ...baseOptions, mode: { kind: 'percent', percent: 50 } }),
    ).toMatchObject({ ok: true, plan: { width: 500, height: 250 } });
    expect(
      resizerJob(entry, { ...baseOptions, mode: { kind: 'scale', scale: 2 } }),
    ).toMatchObject({ ok: true, plan: { width: 2000, height: 1000 } });
    expect(
      resizerJob(entry, { ...baseOptions, mode: { kind: 'scale', scale: 3 } }),
    ).toMatchObject({ ok: true, plan: { width: 3000, height: 1500 } });
  });

  it('applies no-enlargement to dimensions, percentage and scale modes', () => {
    expect(
      resizerJob(entry, {
        ...baseOptions,
        noEnlarge: true,
        mode: { kind: 'dimensions', width: 2000, height: 1200, lockAspect: false },
      }),
    ).toMatchObject({ ok: true, plan: { width: 1000, height: 500 } });
    expect(
      resizerJob(entry, {
        ...baseOptions,
        noEnlarge: true,
        mode: { kind: 'percent', percent: 150 },
      }),
    ).toMatchObject({ ok: true, plan: { width: 1000, height: 500 } });
    expect(
      resizerJob(entry, {
        ...baseOptions,
        noEnlarge: true,
        mode: { kind: 'scale', scale: 3 },
      }),
    ).toMatchObject({ ok: true, plan: { width: 1000, height: 500 } });
  });

  it('resolves output format, clamps quality and only backgrounds JPEG output', () => {
    const jpeg = resizerJob(entry, {
      ...baseOptions,
      format: 'jpeg',
      quality: 150,
      background: ' #123456 ',
    });
    expect(jpeg).toMatchObject({
      ok: true,
      plan: { format: 'jpeg', width: 300, height: 150, quality: 1, background: '#123456' },
    });

    const png = resizerJob(entry, { ...baseOptions, format: 'png', background: '#123456' });
    expect(png.ok && png.plan.background).toBeUndefined();
  });

  it('rejects invalid modes, dimensions and unsupported kept formats', () => {
    const invalidOptions: ResizerOptions[] = [
      { ...baseOptions, mode: { kind: 'dimensions', lockAspect: true } },
      {
        ...baseOptions,
        mode: { kind: 'dimensions', width: 0, lockAspect: true },
      },
      {
        ...baseOptions,
        mode: { kind: 'dimensions', width: Number.NaN, lockAspect: true },
      },
      { ...baseOptions, mode: { kind: 'percent', percent: 0 } },
      { ...baseOptions, mode: { kind: 'percent', percent: Number.NaN } },
      { ...baseOptions, mode: { kind: 'scale', scale: -1 } },
    ];
    for (const options of invalidOptions) {
      expect(resizerJob(entry, options).ok).toBe(false);
    }
    expect(resizerJob({ ...entry, width: 0 }, baseOptions).ok).toBe(false);
    expect(resizerJob({ ...entry, kind: 'gif' }, baseOptions).ok).toBe(false);
  });
});
