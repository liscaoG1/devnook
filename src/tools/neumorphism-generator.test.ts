import { describe, expect, test } from 'vitest';
import tool, { generateNeumorphism } from './neumorphism-generator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  generateNeumorphism(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('generateNeumorphism', () => {
  test('default snippet darkens the background by 18% for the dark shadow', () => {
    expect(ok('', { bgColor: '#e0e0e5', distance: 6, blur: 12 })).toBe(
      [
        'background: #E0E0E5;',
        'box-shadow: -6px -6px 12px rgba(255,255,255,0.9), 6px 6px 12px #B8B8BC;',
      ].join('\n'),
    );
  });

  test('custom values are used for distance, blur, and shadows', () => {
    expect(ok('', { bgColor: '#ffffff', distance: 10, blur: 20 })).toBe(
      [
        'background: #FFFFFF;',
        'box-shadow: -10px -10px 20px rgba(255,255,255,0.9), 10px 10px 20px #D1D1D1;',
      ].join('\n'),
    );
  });

  test('rgb() background is normalized to uppercase hex', () => {
    const output = ok('', {
      bgColor: 'rgb(224, 224, 229)',
      distance: 6,
      blur: 12,
    });
    expect(output).toContain('background: #E0E0E5;');
    expect(output).toContain('#B8B8BC');
  });

  test('background alias option is accepted', () => {
    expect(ok('', { background: '#ffffff', distance: 6, blur: 12 })).toContain(
      'background: #FFFFFF;',
    );
  });

  test('zero distance does not produce -0px offsets', () => {
    const output = ok('', { bgColor: '#e0e0e5', distance: 0, blur: 12 });
    expect(output).toContain('box-shadow: 0px 0px 12px');
    expect(output).not.toContain('-0px');
  });

  test('negative distance and blur are clamped to zero', () => {
    const output = ok('', { bgColor: '#e0e0e5', distance: -5, blur: -2 });
    expect(output).toContain('box-shadow: 0px 0px 0px');
  });

  test('errors on an unrecognized background color', () => {
    const result = run('', { bgColor: 'banana', distance: 6, blur: 12 });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toContain('banana');
  });

  test('ignores input and falls back to defaults when options are missing', () => {
    expect(ok('anything', {})).toBe(
      ok('', { bgColor: '#e0e0e5', distance: 6, blur: 12 }),
    );
  });
});

describe('neumorphism-generator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('neumorphism-generator');
    expect(tool.name).toBe('Neumorphism Generator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.options).toContainEqual({
      key: 'bgColor',
      label: 'Background color',
      kind: 'text',
      default: '#e0e0e5',
    });
    expect(tool.options).toContainEqual({
      key: 'distance',
      label: 'Distance (px)',
      kind: 'number',
      default: 6,
    });
    expect(tool.options).toContainEqual({
      key: 'blur',
      label: 'Blur (px)',
      kind: 'number',
      default: 12,
    });
  });
});
