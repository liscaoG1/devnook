import { describe, expect, it } from 'vitest';
import { hasAnyMetadata, normalizeExif } from './exif';

describe('normalizeExif', () => {
  it('maps common EXIF fields to display-safe strings', () => {
    const result = normalizeExif({
      ExifImageWidth: 4032,
      ExifImageHeight: 3024,
      Make: 'Canon',
      Model: 'EOS R5',
      LensMake: 'Canon',
      LensModel: 'RF24-70mm F2.8',
      Orientation: 6,
      DateTimeOriginal: new Date('2024-01-02T03:04:05.000Z'),
      CreateDate: '2024:01:02 03:04:05',
      ModifyDate: '2024:01:03 04:05:06',
      Software: 'Adobe Lightroom',
      Copyright: '© Example',
      Artist: 'Ada Lovelace',
      ImageDescription: 'A test photograph',
      GPSLatitude: 12.3456789,
      GPSLongitude: -98.7654321,
    });

    expect(result.fields).toEqual(
      expect.arrayContaining([
        { label: 'Dimensions', value: '4032 × 3024' },
        { label: 'Camera', value: 'Canon EOS R5' },
        { label: 'Lens', value: 'Canon RF24-70mm F2.8' },
        { label: 'Orientation', value: '6 (rotate 90° CW)' },
        { label: 'Created', value: '2024-01-02 03:04:05 UTC' },
        { label: 'Modified', value: '2024-01-03 04:05:06' },
        { label: 'Software', value: 'Adobe Lightroom' },
        { label: 'Copyright', value: '© Example' },
        { label: 'Artist', value: 'Ada Lovelace' },
        { label: 'Description', value: 'A test photograph' },
        {
          label: 'GPS',
          value: '12.345679, -98.765432',
          sensitive: true,
        },
      ]),
    );
    expect(result.gps).toEqual({
      latitude: 12.3456789,
      longitude: -98.7654321,
      text: '12.345679, -98.765432',
    });
  });

  it('accepts alternate key names and a GPS position pair', () => {
    const result = normalizeExif({
      PixelXDimension: 800,
      PixelYDimension: 600,
      CameraMake: 'Nikon',
      CameraModel: 'Z6',
      Lens: '50mm f/1.8',
      GPSPosition: [51.5, -0.12],
    });

    expect(result.fields).toContainEqual({ label: 'Dimensions', value: '800 × 600' });
    expect(result.fields).toContainEqual({ label: 'Camera', value: 'Nikon Z6' });
    expect(result.fields).toContainEqual({ label: 'Lens', value: '50mm f/1.8' });
    expect(result.gps?.text).toBe('51.500000, -0.120000');
    expect(result.fields).toContainEqual({
      label: 'GPS',
      value: '51.500000, -0.120000',
      sensitive: true,
    });
  });

  it('returns empty metadata for missing, null and malformed values', () => {
    for (const parsed of [null, undefined, 42, 'nope', [], {}]) {
      expect(normalizeExif(parsed)).toEqual({ fields: [] });
      expect(hasAnyMetadata(parsed)).toBe(false);
    }

    const malformed = normalizeExif({
      Make: { nested: true },
      Model: ['should-not-join-objects'],
      Orientation: 99,
      DateTimeOriginal: Number.NaN,
      Software: '  ',
      GPSLatitude: 'north',
      GPSLongitude: 500,
      ExifImageWidth: -1,
      ExifImageHeight: 100,
    });
    expect(malformed).toEqual({ fields: [] });
    expect(hasAnyMetadata(malformed)).toBe(false);
  });

  it('keeps string orientation and partial camera information', () => {
    const result = normalizeExif({
      Make: ' Leica ',
      Orientation: 'Horizontal (normal)',
      ModifyDate: new Date('2025-06-07T08:09:10.000Z'),
    });

    expect(result.fields).toEqual([
      { label: 'Camera', value: 'Leica' },
      { label: 'Orientation', value: 'Horizontal (normal)' },
      { label: 'Modified', value: '2025-06-07 08:09:10 UTC' },
    ]);
    expect(hasAnyMetadata(result)).toBe(true);
  });

  it('sanitises control characters and caps very long values', () => {
    const result = normalizeExif({
      ImageDescription: `hello\u0000world\x01${'x'.repeat(300)}`,
    });

    const description = result.fields.find((field) => field.label === 'Description');
    expect(description?.value).not.toContain('\u0000');
    expect(description?.value).not.toContain('\x01');
    expect(description?.value.length).toBeLessThanOrEqual(201);
  });

  it('rejects out-of-range GPS coordinates', () => {
    expect(normalizeExif({ GPSLatitude: 91, GPSLongitude: 0 }).gps).toBeUndefined();
    expect(normalizeExif({ latitude: 0, longitude: 181 }).gps).toBeUndefined();
  });
});
