import { describe, expect, test } from 'vitest';
import tool, { generateCssPattern } from './css-pattern-generator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  generateCssPattern(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

const DEFAULTS: ToolOptions = {
  pattern: 'dots',
  color: '#00000033',
  background: '#ffffff',
  size: 24,
};

describe('generateCssPattern', () => {
  test('default dots snippet', () => {
    expect(ok('', DEFAULTS)).toBe(
      [
        'background-color: #ffffff;',
        'background-image: radial-gradient(circle, #00000033 1px, transparent 1px);',
        'background-size: 24px 24px;',
      ].join('\n'),
    );
  });

  test.each([
    ['dots', 'radial-gradient(circle,'],
    ['grid', 'linear-gradient(#00000033 1px, transparent 1px)'],
    ['grid', 'linear-gradient(90deg,'],
    ['stripes', 'repeating-linear-gradient(0deg,'],
    ['checker', 'conic-gradient('],
    ['diagonal', 'repeating-linear-gradient(45deg,'],
  ])('pattern %s uses %s', (pattern, fragment) => {
    const output = ok('', { ...DEFAULTS, pattern });
    expect(output).toContain(fragment);
    expect(output).toContain('background-color: #ffffff;');
    expect(output).toContain('background-size: 24px 24px;');
  });

  test('custom size is reflected in background-size', () => {
    expect(ok('', { ...DEFAULTS, size: 40 })).toContain(
      'background-size: 40px 40px;',
    );
  });

  test('custom rgba() color and background pass through', () => {
    const output = ok('', {
      ...DEFAULTS,
      color: 'rgba(255, 0, 0, 0.5)',
      background: 'rgb(10, 20, 30)',
    });
    expect(output).toContain('background-color: rgb(10, 20, 30);');
    expect(output).toContain('rgba(255, 0, 0, 0.5)');
  });

  test('named color words pass through even though parseColor rejects them', () => {
    expect(ok('', { ...DEFAULTS, color: 'red' })).toContain(' red 1px');
    expect(ok('', { ...DEFAULTS, color: 'skyblue' })).toContain('skyblue');
  });

  test('short hex background passes through as given', () => {
    expect(ok('', { ...DEFAULTS, background: '#FFF' })).toContain(
      'background-color: #FFF;',
    );
  });

  test('errors on a color that is not a CSS color token', () => {
    for (const color of ['not a color!', '12red', 'url(evil)']) {
      const result = run('', { ...DEFAULTS, color });
      expect(result.status).toBe('error');
      if (result.status === 'error')
        expect(result.error.message).toContain(color);
    }
  });

  test('errors on an invalid background token', () => {
    const result = run('', { ...DEFAULTS, background: 'not a color!' });
    expect(result.status).toBe('error');
  });

  test('ignores input entirely', () => {
    expect(ok('anything at all', DEFAULTS)).toBe(ok('', DEFAULTS));
  });

  test('unknown pattern falls back to dots', () => {
    expect(ok('', { ...DEFAULTS, pattern: 'bogus' })).toBe(ok('', DEFAULTS));
  });

  test('missing options fall back to the documented defaults', () => {
    expect(ok('', {})).toBe(ok('', DEFAULTS));
  });
});

describe('css-pattern-generator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('css-pattern-generator');
    expect(tool.name).toBe('CSS Pattern Generator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    const pattern = tool.options.find((o) => o.key === 'pattern');
    expect(pattern?.kind).toBe('select');
    if (pattern?.kind === 'select') {
      expect(pattern.default).toBe('dots');
      expect(pattern.choices.map((c) => c.value)).toEqual([
        'dots',
        'grid',
        'stripes',
        'checker',
        'diagonal',
      ]);
    }
    expect(tool.options).toContainEqual({
      key: 'color',
      label: 'Pattern color',
      kind: 'text',
      default: '#00000033',
    });
    expect(tool.options).toContainEqual({
      key: 'background',
      label: 'Background color',
      kind: 'text',
      default: '#ffffff',
    });
    expect(tool.options).toContainEqual({
      key: 'size',
      label: 'Size (px)',
      kind: 'number',
      default: 24,
    });
  });
});
