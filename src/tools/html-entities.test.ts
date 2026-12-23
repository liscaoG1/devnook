import { describe, expect, test } from 'vitest';
import { convertHtml } from './html-entities';
import type { ToolOptions } from './types';

const opts = (direction: 'encode' | 'decode'): ToolOptions => ({ direction });

describe('convertHtml', () => {
  test('encodes markup-significant characters and ampersands', () => {
    const result = convertHtml('<a href="x">&', opts('encode'));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;',
    );
  });

  test('decodes named, decimal, and hex entities', () => {
    const result = convertHtml('&copy;&#169;&#xA9;', opts('decode'));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('©©©');
  });

  test('leaves unknown entities untouched', () => {
    const result = convertHtml('&notanentity;', opts('decode'));
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.output).toBe('&notanentity;');
  });
});
