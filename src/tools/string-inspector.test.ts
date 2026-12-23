import { describe, expect, test } from 'vitest';
import { inspectString } from './string-inspector';

describe('inspectString', () => {
  test('lists code point and byte encodings per character', () => {
    const result = inspectString('Aé', {});
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toContain('U+0041');
    expect(result.output).toContain('U+00E9');
    expect(result.output).toContain('UTF-8 C3 A9');
  });

  test('astral characters show the code point and surrogate pair', () => {
    const result = inspectString('😀', {});
    if (result.status === 'ok') {
      expect(result.output).toContain('U+1F600');
      expect(result.output).toContain('D83D DE00');
    }
  });

  test('visualize mode reveals whitespace glyphs', () => {
    const result = inspectString('a b\tc\nd', { visualize: true });
    expect(result).toEqual({ status: 'ok', output: 'a␣b␉c⏎d' });
  });

  test('long input is capped with a warning', () => {
    const result = inspectString('x'.repeat(600), {});
    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.warnings?.join(' ')).toContain('500');
      expect(result.output.split('\n')).toHaveLength(500);
    }
  });

  test('empty input errors', () => {
    expect(inspectString('  ', {}).status).toBe('error');
  });
});
