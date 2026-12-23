export interface NormalizedExifField {
  label: string;
  value: string;
  sensitive?: boolean;
}

export interface NormalizedGps {
  latitude: number;
  longitude: number;
  text: string;
}

export interface NormalizedExif {
  fields: NormalizedExifField[];
  gps?: NormalizedGps;
}

const MAX_VALUE_LENGTH = 200;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

const ORIENTATION_LABELS: Record<number, string> = {
  1: '1 (normal)',
  2: '2 (flip horizontal)',
  3: '3 (rotate 180°)',
  4: '4 (flip vertical)',
  5: '5 (transpose)',
  6: '6 (rotate 90° CW)',
  7: '7 (transverse)',
  8: '8 (rotate 90° CCW)',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function truncate(value: string): string {
  if (value.length <= MAX_VALUE_LENGTH) return value;
  return `${value.slice(0, MAX_VALUE_LENGTH)}…`;
}

function safeText(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const cleaned = value.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
    return cleaned === '' ? undefined : truncate(cleaned);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
  }
  if (typeof value === 'boolean') return String(value);
  return undefined;
}

function textFromKeys(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = safeText(record[key]);
    if (value !== undefined) return value;
  }
  return undefined;
}

function numericFromKeys(
  record: Record<string, unknown>,
  keys: readonly string[],
): number | undefined {
  for (const key of keys) {
    const raw = record[key];
    const value = typeof raw === 'string' ? Number(raw.trim()) : raw;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

function dateFromKeys(record: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const raw = record[key];
    if (raw instanceof Date) {
      if (Number.isFinite(raw.getTime())) {
        return `${raw.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
      }
      continue;
    }
    const text = safeText(raw);
    if (text) {
      return text.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
    }
  }
  return undefined;
}

function orientationValue(record: Record<string, unknown>): string | undefined {
  const raw = record.Orientation;
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    return ORIENTATION_LABELS[raw];
  }
  return safeText(raw);
}

function gpsFromRecord(record: Record<string, unknown>): NormalizedGps | undefined {
  let latitude = numericFromKeys(record, [
    'GPSLatitude',
    'latitude',
    'Latitude',
    'lat',
  ]);
  let longitude = numericFromKeys(record, [
    'GPSLongitude',
    'longitude',
    'Longitude',
    'lng',
    'lon',
  ]);

  const nested = record.gps;
  if ((latitude === undefined || longitude === undefined) && Array.isArray(nested)) {
    latitude ??= typeof nested[0] === 'number' ? nested[0] : undefined;
    longitude ??= typeof nested[1] === 'number' ? nested[1] : undefined;
  } else if ((latitude === undefined || longitude === undefined) && isRecord(nested)) {
    latitude ??= numericFromKeys(nested, ['latitude', 'Latitude', 'lat', 'GPSLatitude']);
    longitude ??= numericFromKeys(nested, ['longitude', 'Longitude', 'lng', 'lon', 'GPSLongitude']);
  }

  const position = record.GPSPosition;
  if ((latitude === undefined || longitude === undefined) && Array.isArray(position)) {
    latitude ??= typeof position[0] === 'number' ? position[0] : undefined;
    longitude ??= typeof position[1] === 'number' ? position[1] : undefined;
  }

  if (
    latitude === undefined ||
    longitude === undefined ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return undefined;
  }

  return {
    latitude,
    longitude,
    text: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
  };
}

/**
 * Normalizes arbitrary EXIF parser output into plain display strings. Unknown,
 * malformed and unsupported values are ignored rather than throwing.
 */
export function normalizeExif(parsed: unknown): NormalizedExif {
  if (!isRecord(parsed)) return { fields: [] };

  const fields: NormalizedExifField[] = [];
  const add = (label: string, value: string | undefined, sensitive = false): void => {
    if (value === undefined) return;
    fields.push(sensitive ? { label, value, sensitive: true } : { label, value });
  };

  const width = numericFromKeys(parsed, [
    'ExifImageWidth',
    'ExifImagePixelXDimension',
    'ImageWidth',
    'PixelXDimension',
    'width',
    'Width',
  ]);
  const height = numericFromKeys(parsed, [
    'ExifImageHeight',
    'ExifImagePixelYDimension',
    'ImageHeight',
    'PixelYDimension',
    'height',
    'Height',
  ]);
  if (width !== undefined && height !== undefined && width > 0 && height > 0) {
    add('Dimensions', `${Math.round(width)} × ${Math.round(height)}`);
  }

  const make = textFromKeys(parsed, ['Make', 'CameraMake', 'Manufacturer']);
  const model = textFromKeys(parsed, ['Model', 'CameraModel']);
  add('Camera', [make, model].filter(Boolean).join(' ') || undefined);

  const lensMake = textFromKeys(parsed, ['LensMake']);
  const lensModel = textFromKeys(parsed, ['LensModel', 'Lens', 'LensInfo']);
  add('Lens', [lensMake, lensModel].filter(Boolean).join(' ') || undefined);

  add('Orientation', orientationValue(parsed));
  add(
    'Created',
    dateFromKeys(parsed, [
      'DateTimeOriginal',
      'CreateDate',
      'DateTimeDigitized',
      'DateTime',
    ]),
  );
  add('Modified', dateFromKeys(parsed, ['ModifyDate', 'DateTimeModified']));
  add('Software', textFromKeys(parsed, ['Software']));
  add('Copyright', textFromKeys(parsed, ['Copyright']));
  add('Artist', textFromKeys(parsed, ['Artist', 'Creator']));
  add(
    'Description',
    textFromKeys(parsed, ['ImageDescription', 'Description', 'XPDescription']),
  );

  const gps = gpsFromRecord(parsed);
  if (gps) add('GPS', gps.text, true);

  return gps ? { fields, gps } : { fields };
}

/** Returns whether raw parser output or normalized output contains metadata. */
export function hasAnyMetadata(input: unknown): boolean {
  if (isRecord(input) && Array.isArray(input.fields)) {
    return input.fields.length > 0 || input.gps !== undefined;
  }
  const normalized = normalizeExif(input);
  return normalized.fields.length > 0 || normalized.gps !== undefined;
}
