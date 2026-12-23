import { describe, expect, it } from 'vitest';
import { buildDataUri, bytesToBase64, resolveImageMime } from './dataUri';

describe('bytesToBase64', () => {
  it('encodes known byte vectors', () => {
    expect(bytesToBase64(new Uint8Array())).toBe('');
    expect(bytesToBase64(new Uint8Array([0x89, 0x50]))).toBe('iVA=');
    expect(bytesToBase64(new TextEncoder().encode('hello'))).toBe('aGVsbG8=');
    expect(bytesToBase64(new Uint8Array([0, 1, 2, 250, 251, 252]))).toBe('AAEC+vv8');
  });

  it('encodes a 200 KB deterministic payload without stack overflow', () => {
    const bytes = new Uint8Array(200 * 1024);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = (index * 31 + 7) & 0xff;
    }

    const encoded = bytesToBase64(bytes);
    expect(encoded.length).toBe(Math.ceil(bytes.length / 3) * 4);
    // First bytes 7, 38, 69 encode deterministically to this prefix.
    expect(encoded.startsWith('ByZF')).toBe(true);
    expect(encoded.endsWith('=')).toBe(true);
  });

  it('rejects non-Uint8Array input', () => {
    expect(() => bytesToBase64(null as never)).toThrow(TypeError);
    expect(() => bytesToBase64([1, 2, 3] as never)).toThrow(TypeError);
  });
});

describe('buildDataUri', () => {
  it('builds image data URIs', () => {
    expect(buildDataUri('image/png', new Uint8Array([0x89, 0x50]))).toBe(
      'data:image/png;base64,iVA=',
    );
    expect(buildDataUri('image/svg+xml', new TextEncoder().encode('<svg/>'))).toBe(
      'data:image/svg+xml;base64,PHN2Zy8+',
    );
  });

  it('rejects empty or unsafe MIME types', () => {
    expect(() => buildDataUri('', new Uint8Array([1]))).toThrow(TypeError);
    expect(() => buildDataUri('image/png; evil', new Uint8Array([1]))).toThrow(TypeError);
    expect(() => buildDataUri(null as never, new Uint8Array([1]))).toThrow(TypeError);
  });
});

describe('resolveImageMime', () => {
  it('maps explicit MIME types', () => {
    expect(resolveImageMime({ name: 'a.bin', type: 'image/png' })).toBe('image/png');
    expect(resolveImageMime({ name: 'a.bin', type: 'image/jpeg' })).toBe('image/jpeg');
    expect(resolveImageMime({ name: 'a.bin', type: 'image/jpg' })).toBe('image/jpeg');
    expect(resolveImageMime({ name: 'a.bin', type: 'image/webp' })).toBe('image/webp');
    expect(resolveImageMime({ name: 'a.bin', type: 'image/gif' })).toBe('image/gif');
    expect(resolveImageMime({ name: 'a.bin', type: 'image/svg+xml' })).toBe('image/svg+xml');
  });

  it('falls back to safe extensions when MIME is missing or generic', () => {
    expect(resolveImageMime({ name: 'ICON.PNG', type: '' })).toBe('image/png');
    expect(resolveImageMime({ name: 'photo.JPG', type: 'application/octet-stream' })).toBe(
      'image/jpeg',
    );
    expect(resolveImageMime({ name: 'anim.gif', type: '' })).toBe('image/gif');
    expect(resolveImageMime({ name: 'vector.svg', type: '' })).toBe('image/svg+xml');
    expect(resolveImageMime({ name: 'vector.SVG', type: 'text/plain' })).toBe(
      'image/svg+xml',
    );
  });

  it('rejects unsupported types and trusts an explicit unsupported image MIME', () => {
    expect(resolveImageMime({ name: 'renamed.png', type: 'image/avif' })).toBeNull();
    expect(resolveImageMime({ name: 'notes.txt', type: 'text/plain' })).toBeNull();
    expect(resolveImageMime({ name: 'archive.zip', type: 'application/zip' })).toBeNull();
    expect(resolveImageMime({ name: 'no-extension', type: '' })).toBeNull();
  });
});
