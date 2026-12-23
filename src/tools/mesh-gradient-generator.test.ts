import { describe, expect, test } from 'vitest';
import tool, { generateMeshGradient } from './mesh-gradient-generator';
import type { ToolOptions } from './types';

const run = (input: string, options: ToolOptions) =>
  generateMeshGradient(input, options);
const ok = (input: string, options: ToolOptions): string => {
  const result = run(input, options);
  expect(result.status).toBe('ok');
  return result.status === 'ok' ? result.output : '';
};
const positions = (output: string): [number, number][] =>
  [...output.matchAll(/at (\d+)% (\d+)%/g)].map(
    (m) => [Number(m[1]), Number(m[2])] as [number, number],
  );

const COLORS = '#FF8FC7\n#7873F5\n#4ADEDE';

describe('generateMeshGradient', () => {
  test('outputs a background with one layered radial-gradient per color', () => {
    const output = ok(COLORS, { seed: 42 });
    expect(output.startsWith('background: ')).toBe(true);
    expect(output.endsWith(';')).toBe(true);
    expect(output.match(/radial-gradient\(/g)).toHaveLength(3);
    for (const hex of ['#FF8FC7', '#7873F5', '#4ADEDE'])
      expect(output).toContain(hex);
  });

  test('all gradient positions fall within 30-70%', () => {
    const output = ok(COLORS, { seed: 7 });
    const pos = positions(output);
    expect(pos).toHaveLength(3);
    for (const [x, y] of pos) {
      expect(x).toBeGreaterThanOrEqual(30);
      expect(x).toBeLessThanOrEqual(70);
      expect(y).toBeGreaterThanOrEqual(30);
      expect(y).toBeLessThanOrEqual(70);
    }
  });

  test('is deterministic for a given seed and defaults to seed 42', () => {
    expect(ok(COLORS, { seed: 42 })).toBe(ok(COLORS, { seed: 42 }));
    expect(ok(COLORS, {})).toBe(ok(COLORS, { seed: 42 }));
  });

  test('different seeds produce different positions', () => {
    expect(ok(COLORS, { seed: 1 })).not.toBe(ok(COLORS, { seed: 2 }));
  });

  test('rgb() colors are normalized to uppercase hex', () => {
    const output = ok('rgb(255, 0, 0)\n#0000ff', { seed: 3 });
    expect(output).toContain('#FF0000');
    expect(output).toContain('#0000FF');
  });

  test('more than eight colors are capped at eight layers', () => {
    const nine = Array.from(
      { length: 9 },
      (_, i) => `#00000${i}`,
    ).join('\n');
    const output = ok(nine, { seed: 42 });
    expect(output.match(/radial-gradient\(/g)).toHaveLength(8);
    expect(output).not.toContain('#000008');
  });

  test('errors on empty input', () => {
    const result = run('   ', { seed: 42 });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toBe('Input is empty');
  });

  test('errors with fewer than two colors', () => {
    const result = run('#FF0000', { seed: 42 });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toContain('At least two');
  });

  test('errors on an invalid color line', () => {
    const result = run('#FF0000\nbanana', { seed: 42 });
    expect(result.status).toBe('error');
    if (result.status === 'error')
      expect(result.error.message).toContain('banana');
  });
});

describe('mesh-gradient-generator tool module', () => {
  test('metadata and options', () => {
    expect(tool.id).toBe('mesh-gradient-generator');
    expect(tool.name).toBe('Mesh Gradient Generator');
    expect(tool.category).toBe('Design');
    expect(tool.keywords.length).toBeGreaterThan(0);
    expect(tool.options).toContainEqual({
      key: 'seed',
      label: 'Seed',
      kind: 'number',
      default: 42,
    });
  });
});
