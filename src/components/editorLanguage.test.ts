import { describe, expect, test } from 'vitest';
import {
  formatLanguageLabel,
  inferPaneLanguages,
} from './editorLanguage';
import { buildLineNumberText, countDisplayLines } from './lineNumbers';

describe('inferPaneLanguages', () => {
  test('maps known tools with distinct input/output languages', () => {
    expect(inferPaneLanguages('json-to-typescript', '.ts')).toEqual({
      input: 'json',
      output: 'javascript',
    });
    expect(inferPaneLanguages('markdown-to-html', '.html')).toEqual({
      input: 'markdown',
      output: 'html',
    });
  });

  test('falls back to outputExtension when unmapped', () => {
    expect(inferPaneLanguages('custom-sql-tool', '.sql')).toEqual({
      input: 'sql',
      output: 'sql',
    });
    expect(inferPaneLanguages('plain-tool', '.txt')).toEqual({
      input: null,
      output: null,
    });
  });

  test('formats human-readable labels', () => {
    expect(formatLanguageLabel('javascript')).toBe('JS/TS');
    expect(formatLanguageLabel('json')).toBe('JSON');
  });
});

describe('lineNumbers helpers', () => {
  test('counts lines accurately including trailing newline', () => {
    expect(countDisplayLines('')).toBe(1);
    expect(countDisplayLines('hello')).toBe(1);
    expect(countDisplayLines('a\nb\nc')).toBe(3);
    expect(countDisplayLines('a\n')).toBe(2);
  });

  test('builds capped sequential gutter text', () => {
    expect(buildLineNumberText(3)).toBe('1\n2\n3');
    expect(buildLineNumberText(100, 3)).toBe('1\n2\n3');
  });
});
