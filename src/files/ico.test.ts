import { describe, expect, it } from 'vitest';
import { buildIco, readIcoHeader } from './ico';

function pngPayload(label: string): Uint8Array {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const body = [...label].map((char) => char.charCodeAt(0));
  return new Uint8Array([...signature, ...body]);
}

describe('buildIco', () => {
  it('writes a header, directory entries and PNG payloads at cumulative offsets', () => {
    const frames = [
      { width: 16, height: 16, png: pngPayload('a') },
      { width: 32, height: 32, png: pngPayload('bb') },
      { width: 48, height: 48, png: pngPayload('ccc') },
    ];
    const ico = buildIco(frames);
    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);

    expect([...ico.subarray(0, 6)]).toEqual([0, 0, 1, 0, 3, 0]);
    expect(ico.length).toBe(6 + 3 * 16 + frames.reduce((sum, frame) => sum + frame.png.length, 0));

    let expectedOffset = 6 + 3 * 16;
    frames.forEach((frame, index) => {
      const entry = 6 + index * 16;
      expect(ico[entry]).toBe(frame.width);
      expect(ico[entry + 1]).toBe(frame.height);
      expect(ico[entry + 2]).toBe(0);
      expect(ico[entry + 3]).toBe(0);
      expect(view.getUint16(entry + 4, true)).toBe(1);
      expect(view.getUint16(entry + 6, true)).toBe(32);
      expect(view.getUint32(entry + 8, true)).toBe(frame.png.length);
      expect(view.getUint32(entry + 12, true)).toBe(expectedOffset);
      expect(ico.subarray(expectedOffset, expectedOffset + 8)).toEqual(frame.png.subarray(0, 8));
      expectedOffset += frame.png.length;
    });
  });

  it('round-trips through readIcoHeader', () => {
    const frames = [
      { width: 16, height: 16, png: pngPayload('x') },
      { width: 256, height: 256, png: pngPayload('yy') },
    ];
    const header = readIcoHeader(buildIco(frames));

    expect(header.count).toBe(2);
    expect(header.entries.map((entry) => [entry.width, entry.height, entry.isPng])).toEqual([
      [16, 16, true],
      [256, 256, true],
    ]);
    expect(header.entries[0].size).toBe(frames[0].png.length);
    expect(header.entries[1].offset).toBe(6 + 2 * 16 + frames[0].png.length);
  });

  it('rejects empty frames, invalid dimensions and non-PNG payloads', () => {
    expect(() => buildIco([])).toThrow(/at least one/);
    expect(() => buildIco([{ width: 0, height: 16, png: pngPayload('a') }])).toThrow(/width/);
    expect(() => buildIco([{ width: 16, height: -1, png: pngPayload('a') }])).toThrow(/height/);
    expect(() => buildIco([{ width: 257, height: 16, png: pngPayload('a') }])).toThrow(/256/);
    expect(() => buildIco([{ width: 16, height: 16, png: new Uint8Array() }])).toThrow(/PNG/);
    expect(
      () => buildIco([{ width: 16, height: 16, png: new TextEncoder().encode('not a png') }]),
    ).toThrow(/PNG/);
  });
});

describe('readIcoHeader', () => {
  it('rejects truncated and malformed headers', () => {
    expect(() => readIcoHeader(new Uint8Array([0, 0, 1]))).toThrow(/truncated/);
    const ico = buildIco([{ width: 16, height: 16, png: pngPayload('a') }]);
    expect(() => readIcoHeader(ico.subarray(0, 10))).toThrow(/truncated/);
    const badType = Uint8Array.from(ico);
    badType[2] = 2;
    expect(() => readIcoHeader(badType)).toThrow(/type/);
  });
});
