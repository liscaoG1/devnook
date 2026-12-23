import { describe, expect, it } from 'vitest';
import {
  MAX_INPUT_CHARS,
  MAX_UPLOAD_BYTES,
  checkUploadSize,
  countStats,
  decodeUploadText,
  formatError,
  guardInputSize,
} from './shell';

describe('countStats', () => {
  it('counts the empty string as 0 chars and 0 lines', () => {
    expect(countStats('')).toEqual({ chars: 0, lines: 0 });
  });

  it('counts chars and lines for multi-line input', () => {
    expect(countStats('a\nb')).toEqual({ chars: 3, lines: 2 });
    expect(countStats('a\nb\nc')).toEqual({ chars: 5, lines: 3 });
  });

  it('counts a single line without a newline as 1 line', () => {
    expect(countStats('hello')).toEqual({ chars: 5, lines: 1 });
  });
});

describe('formatError', () => {
  it('prefixes line and column when both are present', () => {
    expect(formatError({ message: 'bad token', line: 12, column: 9 })).toBe(
      'line 12, col 9: bad token',
    );
  });

  it('prefixes only the line when there is no column', () => {
    expect(formatError({ message: 'bad token', line: 3 })).toBe(
      'line 3: bad token',
    );
  });

  it('returns just the message when no line is present', () => {
    expect(formatError({ message: 'bad token' })).toBe('bad token');
  });
});

describe('guardInputSize', () => {
  it('sets the limit to 1,000,000 characters', () => {
    expect(MAX_INPUT_CHARS).toBe(1_000_000);
  });

  it('accepts input of exactly the limit', () => {
    expect(guardInputSize('a'.repeat(MAX_INPUT_CHARS))).toEqual({ ok: true });
  });

  it('accepts small input', () => {
    expect(guardInputSize('hello')).toEqual({ ok: true });
    expect(guardInputSize('')).toEqual({ ok: true });
  });

  it('rejects input one character over the limit, naming count and limit', () => {
    const result = guardInputSize('a'.repeat(MAX_INPUT_CHARS + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain('1000000');
      expect(result.error.message).toContain('1000001');
    }
  });
});

describe('upload helpers', () => {
  it('accepts files up to the byte limit and rejects larger ones', () => {
    expect(checkUploadSize(MAX_UPLOAD_BYTES)).toEqual({ ok: true });
    const result = checkUploadSize(MAX_UPLOAD_BYTES + 1);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toContain(String(MAX_UPLOAD_BYTES + 1));
    }
  });

  it('decodes valid UTF-8 text and strips a leading BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0xc3, 0xa9]);
    expect(decodeUploadText(bytes)).toEqual({ ok: true, text: 'aé' });
  });

  it('rejects bytes that are not valid UTF-8 with a clear message', () => {
    const result = decodeUploadText(new Uint8Array([0xff, 0xfe, 0x61]));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toMatch(/not valid UTF-8 text/i);
    }
  });
});
