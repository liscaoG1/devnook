import { describe, expect, test } from 'vitest';
import { TOOLS } from '../app/registry';
import {
  TOOL_LANGUAGES,
  formatLanguageLabel,
  inferPaneLanguages,
} from './editorLanguage';
import {
  buildLineNumberText,
  countDisplayLines,
  visibleLineWindow,
} from './lineNumbers';

describe('inferPaneLanguages', () => {
  test('every TOOL_LANGUAGES key maps to a real registry tool id', () => {
    const validIds = new Set(TOOLS.map((entry) => entry.id));
    const deadKeys = Object.keys(TOOL_LANGUAGES).filter(
      (id) => !validIds.has(id),
    );
    expect(deadKeys).toEqual([]);
  });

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
    expect(buildLineNumberText(3, 50, 100)).toBe('100\n101\n102');
  });

  test('computes virtualized visible line windows accurately', () => {
    expect(visibleLineWindow(0, 200, 20, 10_000, 2)).toEqual({
      startLine: 1,
      endLine: 13,
      offsetY: 0,
    });
    expect(visibleLineWindow(2000, 200, 20, 10_000, 2)).toEqual({
      startLine: 99,
      endLine: 113,
      offsetY: -40,
    });
    expect(visibleLineWindow(999_999, 200, 20, 50, 2)).toEqual({
      startLine: 50,
      endLine: 50,
      offsetY: 980 - 999_999,
    });
  });
});
