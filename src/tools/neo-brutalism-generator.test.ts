import { describe, expect, test } from 'vitest';
import tool, { generateNeoBrutalism } from './neo-brutalism-generator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  generateNeoBrutalism(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('generateNeoBrutalism', () => {
  test('default snippet', () => {
    expect(
      ok('', {
        bgColor: '#ffd02f',
        borderWidth: 3,
        shadowSize: 6,
        radius: 0,
      }),
    ).toBe(
      [
        'background: #FFD02F;',
        'border: 3px solid #000;',
        'border-radius: 0px;',
        'box-shadow: 6px 6px 0 #000;',
      ].join('\n'),
    );
  });

  test('custom values are used throughout', () => {
    expect(
      ok('', {
        bgColor: '#00ff00',
        borderWidth: 5,
        shadowSize: 8,
        radius: 12,
      }),
    ).toBe(
      [
        'background: #00FF00;',
        'border: 5px solid #000;',
        'border-radius: 12px;',
        'box-shadow: 8px 8px 0 #000;',
      ].join('\n'),
    );
  });

  test('rgb() background is normalized to uppercase hex', () => {
    expect(ok('', { bgColor: 'rgb(255, 208, 47)' })).toContain(
      'background: #FFD02F;',
    );
  });

  test('background alias option is accepted', () => {
    expect(ok('', { background: '#ff0000' })).toContain(
      'background: #FF0000;',
    );
  });

  test('errors on an unrecognized background color', () => {
    const result = run('', { bgColor: 'banana' });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toContain('banana');
  });

  test('negative sizes are clamped to zero', () => {
    const output = ok('', {
      bgColor: '#ffd02f',
      borderWidth: -2,
      shadowSize: -4,
      radius: -1,
    });
    expect(output).toContain('border: 0px solid #000;');
    expect(output).toContain('border-radius: 0px;');
    expect(output).toContain('box-shadow: 0px 0px 0 #000;');
  });

  test('ignores input and falls back to defaults when options are missing', () => {
    expect(ok('anything', {})).toBe(
      ok('', {
        bgColor: '#ffd02f',
        borderWidth: 3,
        shadowSize: 6,
        radius: 0,
      }),
    );
  });
});

describe('neo-brutalism-generator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('neo-brutalism-generator');
    expect(tool.name).toBe('Neo-Brutalism Generator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.options).toContainEqual({
      key: 'bgColor',
      label: 'Background color',
      kind: 'text',
      default: '#ffd02f',
    });
    expect(tool.options).toContainEqual({
      key: 'borderWidth',
      label: 'Border width (px)',
      kind: 'number',
      default: 3,
    });
    expect(tool.options).toContainEqual({
      key: 'shadowSize',
      label: 'Shadow size (px)',
      kind: 'number',
      default: 6,
    });
    expect(tool.options).toContainEqual({
      key: 'radius',
      label: 'Border radius (px)',
      kind: 'number',
      default: 0,
    });
  });
});
