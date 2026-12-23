import { describe, expect, test } from 'vitest';
import tool, { generateCssNoise } from './css-noise-generator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  generateCssNoise(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};

describe('generateCssNoise', () => {
  test('outputs a background-image with an encoded feTurbulence data URI', () => {
    const output = ok('', { opacity: 50 });
    expect(output.startsWith('background-image: url("data:image/svg+xml,')).toBe(
      true,
    );
    expect(output.endsWith('");')).toBe(true);
    expect(output).toContain('feTurbulence');
    expect(output).toContain('fractalNoise');
    expect(output).toContain('%23n');
    expect(output).toContain('0.5');
    // Special characters are percent-encoded, not left raw in the URI.
    expect(output).not.toContain('<svg');
    expect(output).not.toContain('url(#n)');
    expect(output).not.toContain('#n');
  });

  test('is a deterministic static snippet and ignores input', () => {
    expect(ok('', { opacity: 50 })).toBe(ok('some text', { opacity: 50 }));
    expect(ok('', {})).toBe(ok('', { opacity: 50 }));
    expect(ok('', { opacity: 50 })).toBe(ok('', { opacity: 50 }));
  });

  test('opacity percent is embedded in the SVG', () => {
    expect(ok('', { opacity: 25 })).toContain('0.25');
    expect(ok('', { opacity: 100 })).toContain('opacity%3D%221%22');
    expect(ok('', { opacity: 0 })).toContain('opacity%3D%220%22');
  });

  test('opacity is clamped to 0-100', () => {
    expect(ok('', { opacity: 150 })).toBe(ok('', { opacity: 100 }));
    expect(ok('', { opacity: -10 })).toBe(ok('', { opacity: 0 }));
  });

  test('empty input is fine because generators ignore input', () => {
    expect(run('', { opacity: 50 }).status).toBe('ok');
  });
});

describe('css-noise-generator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('css-noise-generator');
    expect(tool.name).toBe('CSS Noise Generator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.options).toContainEqual({
      key: 'opacity',
      label: 'Opacity (%)',
      kind: 'number',
      default: 50,
    });
  });
});
