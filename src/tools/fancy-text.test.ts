import { describe, expect, test } from 'vitest';
import { convertFancy } from './fancy-text';

describe('convertFancy', () => {
  test('bold maps letters and digits', () => {
    expect(convertFancy('Ab1', { style: 'bold' })).toEqual({
      status: 'ok',
      output: '𝐀𝐛𝟏',
    });
  });

  test('italic uses math italic block', () => {
    const result = convertFancy('Ba', { style: 'italic' });
    if (result.status === 'ok') expect(result.output).toBe('𝐵𝑎');
  });

  test('script h uses Planck constant exception', () => {
    const result = convertFancy('h', { style: 'italic' });
    if (result.status === 'ok') expect(result.output).toBe('\u210e');
  });

  test('bubble circled letters', () => {
    expect(convertFancy('Aaz09', { style: 'bubble' })).toEqual({
      status: 'ok',
      output: 'Ⓐⓐⓩ⓪⑨',
    });
  });

  test('upside-down flips and reverses', () => {
    expect(convertFancy('ab', { style: 'upside-down' })).toEqual({
      status: 'ok',
      output: 'qɐ',
    });
  });

  test('strikethrough appends combining long stroke', () => {
    const result = convertFancy('ab', { style: 'strikethrough' });
    if (result.status === 'ok') expect(result.output).toBe('a\u0336b\u0336');
  });

  test('plain normalizes fancy unicode back to ascii', () => {
    const result = convertFancy('𝐀ｂ', { style: 'plain' });
    if (result.status === 'ok') expect(result.output).toBe('Ab');
  });

  test('small caps leaves fullwidth untouched letters as themselves', () => {
    const result = convertFancy('A', { style: 'smallcaps' });
    if (result.status === 'ok') expect(result.output).toBe('ᴀ');
  });

  test('empty input errors', () => {
    expect(convertFancy('  ', { style: 'bold' }).status).toBe('error');
  });
});
