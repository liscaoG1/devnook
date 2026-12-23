export interface IcoFrame {
  width: number;
  height: number;
  png: Uint8Array;
}

export interface IcoEntry {
  width: number;
  height: number;
  size: number;
  offset: number;
  isPng: boolean;
}

export interface IcoHeader {
  count: number;
  entries: IcoEntry[];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const ICONDIR_SIZE = 6;
const ICONDIRENTRY_SIZE = 16;

function hasPngSignature(bytes: Uint8Array, offset = 0): boolean {
  if (offset + PNG_SIGNATURE.length > bytes.length) return false;
  return PNG_SIGNATURE.every((byte, index) => bytes[offset + index] === byte);
}

function encodeDimension(value: number): number {
  return value === 256 ? 0 : value;
}

function decodeDimension(value: number): number {
  return value === 0 ? 256 : value;
}

function validateFrame(frame: IcoFrame, index: number): void {
  if (!frame || typeof frame !== 'object') {
    throw new Error(`ICO frame ${index + 1} is invalid.`);
  }
  if (!Number.isInteger(frame.width) || frame.width <= 0 || frame.width > 256) {
    throw new Error(`ICO frame ${index + 1} width must be between 1 and 256 pixels.`);
  }
  if (!Number.isInteger(frame.height) || frame.height <= 0 || frame.height > 256) {
    throw new Error(`ICO frame ${index + 1} height must be between 1 and 256 pixels.`);
  }
  if (!(frame.png instanceof Uint8Array) || !hasPngSignature(frame.png)) {
    throw new Error(`ICO frame ${index + 1} is not a PNG image.`);
  }
}

/** Builds an ICO file from PNG frames using the standard ICONDIR layout. */
export function buildIco(frames: readonly IcoFrame[]): Uint8Array {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error('An ICO needs at least one frame.');
  }
  if (frames.length > 0xffff) {
    throw new Error('An ICO can contain at most 65535 frames.');
  }
  frames.forEach(validateFrame);

  const headerSize = ICONDIR_SIZE + frames.length * ICONDIRENTRY_SIZE;
  const totalSize = frames.reduce((sum, frame) => sum + frame.png.length, headerSize);
  const ico = new Uint8Array(totalSize);
  const view = new DataView(ico.buffer);

  view.setUint16(2, 1, true);
  view.setUint16(4, frames.length, true);

  let offset = headerSize;
  frames.forEach((frame, index) => {
    const entry = ICONDIR_SIZE + index * ICONDIRENTRY_SIZE;
    ico[entry] = encodeDimension(frame.width);
    ico[entry + 1] = encodeDimension(frame.height);
    view.setUint16(entry + 4, 1, true);
    view.setUint16(entry + 6, 32, true);
    view.setUint32(entry + 8, frame.png.length, true);
    view.setUint32(entry + 12, offset, true);
    ico.set(frame.png, offset);
    offset += frame.png.length;
  });

  return ico;
}

/** Reads and validates an ICO directory header. */
export function readIcoHeader(bytes: Uint8Array): IcoHeader {
  if (!(bytes instanceof Uint8Array) || bytes.length < ICONDIR_SIZE) {
    throw new Error('The ICO header is truncated.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true);
  const count = view.getUint16(4, true);

  if (reserved !== 0) throw new Error('The ICO header is invalid.');
  if (type !== 1) throw new Error('The ICO type must be 1 (icon).');
  if (bytes.length < ICONDIR_SIZE + count * ICONDIRENTRY_SIZE) {
    throw new Error('The ICO header is truncated.');
  }

  const entries: IcoEntry[] = [];
  for (let index = 0; index < count; index += 1) {
    const entry = ICONDIR_SIZE + index * ICONDIRENTRY_SIZE;
    const size = view.getUint32(entry + 8, true);
    const offset = view.getUint32(entry + 12, true);
    if (offset > bytes.length || size > bytes.length - offset) {
      throw new Error('An ICO entry points outside the file.');
    }
    entries.push({
      width: decodeDimension(bytes[entry]),
      height: decodeDimension(bytes[entry + 1]),
      size,
      offset,
      isPng: hasPngSignature(bytes, offset),
    });
  }

  return { count, entries };
}
